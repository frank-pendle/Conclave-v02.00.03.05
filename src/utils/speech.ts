// Neural Gemini 3.8 TTS + Multi-band Web Audio AnalyserNode vocal kinematics + Google Meet chimes
import { SpeechKinematics } from '../types';
import {
  getDistinctVoiceProfile,
  getAssignedVoiceForAgent,
} from './voiceRegistry';

let currentAudio: HTMLAudioElement | null = null;
let currentResolve: (() => void) | null = null;
let currentAbortController: AbortController | null = null;
let isSpeakingActive = false;
let currentSpokenText = '';
let recentAgentUtterances: string[] = [];

// Shared Web Audio context for real-time multi-band speech kinematics & subtle Google Meet chimes
let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export const ZERO_KINEMATICS: SpeechKinematics = {
  rms: 0,
  lowMid: 0,
  highFreq: 0,
  cadencePhase: 0,
};

export type SpeechEnginePreference = 'auto' | 'cloud' | 'browser';
let speechEnginePreference: SpeechEnginePreference = (() => {
  if (typeof window !== 'undefined') {
    const saved = localStorage.getItem('conclave_speech_engine_v2') as SpeechEnginePreference | null;
    if (saved === 'cloud' || saved === 'browser') return saved;
  }
  return 'cloud';
})();

export function setSpeechEnginePreference(pref: SpeechEnginePreference): void {
  speechEnginePreference = pref;
  if (typeof window !== 'undefined') {
    localStorage.setItem('conclave_speech_engine_v2', pref);
  }
}

export function getSpeechEnginePreference(): SpeechEnginePreference {
  return speechEnginePreference;
}

let cachedVoices: SpeechSynthesisVoice[] = [];
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const loadVoices = () => {
    try {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) {
        cachedVoices = list;
      }
    } catch {}
  };
  loadVoices();
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

type SpeechStateListener = (isSpeaking: boolean, text: string) => void;
const speechListeners = new Set<SpeechStateListener>();

export function subscribeSpeechState(listener: SpeechStateListener): () => void {
  speechListeners.add(listener);
  try {
    listener(isSpeakingActive, currentSpokenText);
  } catch {}
  return () => {
    speechListeners.delete(listener);
  };
}

function notifySpeechState(active: boolean, text: string = '') {
  isSpeakingActive = active;
  currentSpokenText = stripTtsAnnotationsForDisplay(text);
  if (active && currentSpokenText.trim()) {
    recentAgentUtterances.push(currentSpokenText.trim());
    if (recentAgentUtterances.length > 8) {
      recentAgentUtterances.shift();
    }
  }
  speechListeners.forEach((fn) => {
    try {
      fn(active, currentSpokenText);
    } catch (e) {
      console.warn('Speech state listener error:', e);
    }
  });
}

export function isAnySpeechPlaying(): boolean {
  if (isSpeakingActive) return true;
  if (currentAudio && !currentAudio.paused && !currentAudio.ended) return true;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
    return true;
  }
  return false;
}

export function getCurrentSpokenText(): string {
  return currentSpokenText;
}

export function getRecentAgentUtterances(): string[] {
  return [...recentAgentUtterances];
}

export function clearRecentAgentUtterances(): void {
  recentAgentUtterances = [];
  currentSpokenText = '';
}

export function stripTtsAnnotationsForDisplay(rawText: string): string {
  if (!rawText) return '';
  return rawText
    .replace(/\|([a-zA-Z-]+)\|/g, (_m, word) => {
      const lower = word.toLowerCase();
      if (lower === 'mhm') return 'Mm-hmm, ';
      if (lower === 'yeah') return 'Yeah, ';
      return `${word} `;
    })
    .replace(/<(?:breath|laugh|gasp|sigh)>/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?])/g, '$1')
    .trim();
}

export function cleanTextForSpeech(rawText: string, preserveExpressiveTags = true): string {
  if (!rawText) return '';

  let text = rawText
    .replace(/```[\s\S]*?```/g, 'Code sample shared in chat.')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~`]/g, '')
    .replace(/https?:\/\/\S+/g, 'shared link')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\[Created file:.*?\]\*/g, '')
    .replace(/\[Meeting Note\].*?:/g, '')
    .replace(/\be\.g\.\b/gi, 'for example')
    .replace(/\bi\.e\.\b/gi, 'that is')
    .replace(/\bvs\.?\b/gi, 'versus')
    .replace(/\bYoY\b/g, 'year over year')
    .replace(/\bQoQ\b/g, 'quarter over quarter')
    .replace(/\bARR\b/g, 'A-R-R')
    .replace(/\bROI\b/g, 'R-O-I')
    .replace(/\s+/g, ' ')
    .trim();

  if (!preserveExpressiveTags) {
    text = stripTtsAnnotationsForDisplay(text);
  }

  if (text && !/[.!?]$/.test(text)) {
    text += '.';
  }

  return text;
}

let activeUtterances = new Set<SpeechSynthesisUtterance>();
let speechHeartbeat: any = null;

export function stopAllSpeech(): void {
  notifySpeechState(false, '');
  if (speechHeartbeat) {
    clearInterval(speechHeartbeat);
    speechHeartbeat = null;
  }
  activeUtterances.clear();
  if (currentAbortController) {
    currentAbortController.abort();
    currentAbortController = null;
  }
  if (currentAudio) {
    try {
      currentAudio.pause();
      currentAudio.src = '';
    } catch {}
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
  if (currentResolve) {
    const r = currentResolve;
    currentResolve = null;
    r();
  }
}

export interface PlayAgentSpeechOptions {
  agentId?: string;
  agentName?: string;
  agentRole?: string;
  voiceName?: string;
  voiceStyle?: string;
  onStart?: () => void;
  onAudioLevel?: (level: number) => void;
  onSpeechKinematics?: (kinematics: SpeechKinematics) => void;
  engine?: SpeechEnginePreference;
  pitch?: number;
  rate?: number;
}

function splitIntoSpokenChunks(text: string): string[] {
  if (text.length <= 220) return [text];

  const sentenceRegex = /([^.!?]+[.!?]+(?:\s+|$))/g;
  const matches = text.match(sentenceRegex);

  if (!matches || matches.length <= 1) {
    return [text];
  }

  const chunks: string[] = [];
  let currentChunk = '';

  for (const sentence of matches) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;

    if (!currentChunk) {
      currentChunk = trimmed;
      if (chunks.length === 0 || currentChunk.length >= 140) {
        chunks.push(currentChunk);
        currentChunk = '';
      }
    } else if (currentChunk.length + trimmed.length <= 260) {
      currentChunk += ' ' + trimmed;
    } else {
      chunks.push(currentChunk);
      currentChunk = trimmed;
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return chunks.length > 0 ? chunks : [text];
}

async function fetchAudioBlob(
  text: string,
  voice: string,
  stylePrompt?: string,
  signal?: AbortSignal
): Promise<{ blob: Blob; mimeType: string } | null> {
  const sanitizedText = text.slice(0, 4000);
  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: sanitizedText,
      voice,
      stylePrompt,
      preferExpressive: true,
    }),
    signal,
  });

  if (!response.ok) return null;
  const { audio: base64Audio, mimeType } = await response.json();
  if (!base64Audio) return null;

  const binary = atob(base64Audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const resolvedMime = mimeType || 'audio/wav';
  return { blob: new Blob([bytes], { type: resolvedMime }), mimeType: resolvedMime };
}

/**
 * Plays a WAV/audio Blob while measuring real-time multi-band Web Audio kinematics
 * (RMS volume + low-mid chest/jaw vocal resonance + high-frequency consonant articulation)
 * so webcam avatars move with lifelike human cadence.
 */
function playBlobWithRealAnalyser(
  audioBlob: Blob,
  signal: AbortSignal,
  onStartOnce: () => void,
  onAudioLevel?: (level: number) => void,
  onSpeechKinematics?: (kinematics: SpeechKinematics) => void
): Promise<void> {
  return new Promise<void>((chunkResolve, chunkReject) => {
    if (signal.aborted) {
      chunkResolve();
      return;
    }

    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);
    audio.playbackRate = 1.04;
    (audio as any).preservesPitch = true;
    currentAudio = audio;

    let rafId: number | null = null;
    let fallbackTimer: any = null;
    let sourceNode: MediaElementAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;
    const startTs = performance.now();

    const cleanupAudio = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (fallbackTimer) {
        clearInterval(fallbackTimer);
        fallbackTimer = null;
      }
      try {
        sourceNode?.disconnect();
        analyser?.disconnect();
      } catch {}
      URL.revokeObjectURL(audioUrl);
      if (currentAudio === audio) {
        currentAudio = null;
      }
    };

    const ctx = getSharedAudioContext();
    if (ctx && (onAudioLevel || onSpeechKinematics)) {
      try {
        sourceNode = ctx.createMediaElementSource(audio);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.62;
        sourceNode.connect(analyser);
        analyser.connect(ctx.destination);
      } catch {
        analyser = null;
      }
    }

    audio.onplay = () => {
      onStartOnce();
      if (analyser && (onAudioLevel || onSpeechKinematics)) {
        const timeData = new Uint8Array(analyser.fftSize);
        const freqData = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          if (currentAudio !== audio || audio.paused || audio.ended) return;

          analyser!.getByteTimeDomainData(timeData);
          let sumSquares = 0;
          for (let i = 0; i < timeData.length; i++) {
            const centered = (timeData[i] - 128) / 128;
            sumSquares += centered * centered;
          }
          const rms = Math.min(1, Math.sqrt(sumSquares / timeData.length) * 3.8);

          analyser!.getByteFrequencyData(freqData);
          // Low-mid vocal chest & vowel resonance (~170Hz - 1.2kHz at 44.1/48kHz, bins 1..12)
          let lowSum = 0;
          const lowEnd = Math.min(13, freqData.length);
          for (let i = 1; i < lowEnd; i++) {
            lowSum += freqData[i];
          }
          const lowMid = Math.min(1, lowSum / Math.max(1, (lowEnd - 1) * 185));

          // High-mid consonant & sibilant articulation (~1.3kHz - 4.8kHz, bins 13..42)
          let highSum = 0;
          const highEnd = Math.min(43, freqData.length);
          for (let i = 13; i < highEnd; i++) {
            highSum += freqData[i];
          }
          const highFreq = Math.min(1, highSum / Math.max(1, (highEnd - 13) * 145));

          const cadencePhase = (performance.now() - startTs) / 1000;

          onAudioLevel?.(rms);
          onSpeechKinematics?.({
            rms,
            lowMid,
            highFreq,
            cadencePhase,
          });

          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      } else if (onAudioLevel || onSpeechKinematics) {
        fallbackTimer = setInterval(() => {
          if (currentAudio === audio) {
            const t = (performance.now() - startTs) / 1000;
            const lvl = 0.32 + Math.abs(Math.sin(t * 6.5)) * 0.42;
            onAudioLevel?.(lvl);
            onSpeechKinematics?.({
              rms: lvl,
              lowMid: 0.28 + Math.abs(Math.sin(t * 4.8)) * 0.45,
              highFreq: 0.18 + Math.abs(Math.cos(t * 9.2)) * 0.35,
              cadencePhase: t,
            });
          }
        }, 65);
      }
    };

    audio.onended = () => {
      cleanupAudio();
      chunkResolve();
    };

    audio.onerror = () => {
      cleanupAudio();
      chunkResolve();
    };

    audio.play().catch((err) => {
      cleanupAudio();
      chunkReject(err);
    });
  });
}

export async function playAgentSpeech(
  text: string,
  optionsOrVoice: string | PlayAgentSpeechOptions = 'Kore',
  onAudioLevelArg?: (level: number) => void
): Promise<void> {
  const options: PlayAgentSpeechOptions =
    typeof optionsOrVoice === 'string'
      ? { voiceName: optionsOrVoice, onAudioLevel: onAudioLevelArg }
      : optionsOrVoice;

  const voiceName = options.voiceName || 'Kore';
  const voiceStyle = options.voiceStyle;
  const onStart = options.onStart;
  const onAudioLevel = options.onAudioLevel;
  const onSpeechKinematics = options.onSpeechKinematics;
  const engine = options.engine || speechEnginePreference;

  const expressiveSpeechText = cleanTextForSpeech(text, true);
  const plainSpeechText = cleanTextForSpeech(text, false);

  if (!plainSpeechText) {
    onStart?.();
    return;
  }

  stopAllSpeech();

  const abortController = new AbortController();
  currentAbortController = abortController;

  const resetKinematics = () => {
    onAudioLevel?.(0);
    onSpeechKinematics?.(ZERO_KINEMATICS);
  };

  return new Promise<void>(async (resolve) => {
    currentResolve = resolve;

    if (engine === 'browser') {
      fallbackBrowserSpeech(plainSpeechText, options, resolve, onAudioLevel, onStart, onSpeechKinematics);
      return;
    }

    let hasStartedSpeaking = false;
    const triggerStartOnce = () => {
      if (!hasStartedSpeaking) {
        hasStartedSpeaking = true;
        notifySpeechState(true, plainSpeechText);
        try {
          onStart?.();
        } catch {}
      }
    };

    const cloudTimeout = setTimeout(() => {
      if (!hasStartedSpeaking && !abortController.signal.aborted) {
        abortController.abort();
        fallbackBrowserSpeech(
          plainSpeechText,
          options,
          resolve,
          onAudioLevel,
          triggerStartOnce,
          onSpeechKinematics
        );
      }
    }, 5200);

    if (expressiveSpeechText.length <= 420) {
      try {
        const fullAudio = await fetchAudioBlob(
          expressiveSpeechText,
          voiceName,
          voiceStyle,
          abortController.signal
        );
        clearTimeout(cloudTimeout);
        if (abortController.signal.aborted) return;
        if (fullAudio) {
          await playBlobWithRealAnalyser(
            fullAudio.blob,
            abortController.signal,
            triggerStartOnce,
            onAudioLevel,
            onSpeechKinematics
          );
          resetKinematics();
          currentResolve = null;
          notifySpeechState(false, '');
          resolve();
          return;
        }
      } catch {
        clearTimeout(cloudTimeout);
        if (abortController.signal.aborted) return;
      }
      fallbackBrowserSpeech(
        plainSpeechText,
        options,
        resolve,
        onAudioLevel,
        triggerStartOnce,
        onSpeechKinematics
      );
      return;
    }

    const chunks = splitIntoSpokenChunks(expressiveSpeechText);

    try {
      const firstChunkPromise = fetchAudioBlob(
        chunks[0],
        voiceName,
        voiceStyle,
        abortController.signal
      );
      const subsequentPromises = chunks.slice(1).map((c) =>
        fetchAudioBlob(c, voiceName, voiceStyle, abortController.signal)
      );

      const firstResult = await firstChunkPromise;
      clearTimeout(cloudTimeout);

      if (abortController.signal.aborted) return;

      if (!firstResult) {
        fallbackBrowserSpeech(
          plainSpeechText,
          options,
          resolve,
          onAudioLevel,
          triggerStartOnce,
          onSpeechKinematics
        );
        return;
      }

      await playBlobWithRealAnalyser(
        firstResult.blob,
        abortController.signal,
        triggerStartOnce,
        onAudioLevel,
        onSpeechKinematics
      );

      for (let i = 0; i < subsequentPromises.length; i++) {
        if (abortController.signal.aborted) break;
        const nextResult = await subsequentPromises[i];
        if (nextResult) {
          await playBlobWithRealAnalyser(
            nextResult.blob,
            abortController.signal,
            triggerStartOnce,
            onAudioLevel,
            onSpeechKinematics
          );
        } else {
          const remainingPlain = stripTtsAnnotationsForDisplay(chunks.slice(i + 1).join(' '));
          if (remainingPlain.trim()) {
            await new Promise<void>((subResolve) => {
              fallbackBrowserSpeech(
                remainingPlain,
                options,
                subResolve,
                onAudioLevel,
                undefined,
                onSpeechKinematics
              );
            });
          }
          break;
        }
      }

      resetKinematics();
      currentResolve = null;
      notifySpeechState(false, '');
      resolve();
    } catch {
      clearTimeout(cloudTimeout);
      if (abortController.signal.aborted) return;
      fallbackBrowserSpeech(
        plainSpeechText,
        options,
        resolve,
        onAudioLevel,
        triggerStartOnce,
        onSpeechKinematics
      );
    }
  });
}

function fallbackBrowserSpeech(
  text: string,
  options: PlayAgentSpeechOptions,
  onComplete: () => void,
  onAudioLevel?: (level: number) => void,
  onStart?: () => void,
  onSpeechKinematics?: (kinematics: SpeechKinematics) => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    notifySpeechState(false, '');
    onStart?.();
    onComplete();
    return;
  }

  if (window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }

  const profile = getDistinctVoiceProfile(
    options.agentId,
    options.agentName,
    options.agentRole,
    options.voiceName
  );

  const voices = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    cachedVoices = voices;
  }

  const matched = getAssignedVoiceForAgent(
    options.agentId || profile.agentId || options.voiceName || 'speaker',
    profile,
    voices
  );

  const utterance = new SpeechSynthesisUtterance(text);
  activeUtterances.add(utterance);

  if (!speechHeartbeat) {
    speechHeartbeat = setInterval(() => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      }
    }, 10000);
  }

  if (matched.voice) {
    utterance.voice = matched.voice;
  }
  utterance.pitch = options.pitch ?? matched.pitch;
  utterance.rate = options.rate ?? Math.min(1.12, matched.rate);

  let levelInterval: any = null;
  const startTs = performance.now();

  const cleanup = () => {
    activeUtterances.delete(utterance);
    if (activeUtterances.size === 0 && speechHeartbeat) {
      clearInterval(speechHeartbeat);
      speechHeartbeat = null;
    }
    if (levelInterval) {
      clearInterval(levelInterval);
      levelInterval = null;
    }
    onAudioLevel?.(0);
    onSpeechKinematics?.(ZERO_KINEMATICS);
    currentResolve = null;
    notifySpeechState(false, '');
  };

  utterance.onstart = () => {
    notifySpeechState(true, text);
    try {
      onStart?.();
    } catch {}
    levelInterval = setInterval(() => {
      const t = (performance.now() - startTs) / 1000;
      const lvl = 0.28 + Math.abs(Math.sin(t * 6.8)) * 0.44;
      onAudioLevel?.(lvl);
      onSpeechKinematics?.({
        rms: lvl,
        lowMid: 0.25 + Math.abs(Math.sin(t * 5.1)) * 0.46,
        highFreq: 0.16 + Math.abs(Math.cos(t * 8.9)) * 0.34,
        cadencePhase: t,
      });
    }, 70);
  };

  utterance.onend = () => {
    cleanup();
    onComplete();
  };

  utterance.onerror = () => {
    cleanup();
    onComplete();
  };

  window.speechSynthesis.speak(utterance);
}

/**
 * Subtle Google Meet participant join chime (warm ascending two-note tone)
 */
export function playJoinChime(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const playNote = (freq: number, start: number, dur: number, peak = 0.065) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };
    const now = ctx.currentTime;
    playNote(392.0, now, 0.16, 0.055);        // G4
    playNote(587.33, now + 0.11, 0.28, 0.065); // D5
  } catch {}
}

/**
 * Subtle Google Meet participant step-out chime (gentle descending two-note tone)
 */
export function playLeaveChime(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const playNote = (freq: number, start: number, dur: number, peak = 0.05) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur);
    };
    const now = ctx.currentTime;
    playNote(523.25, now, 0.14, 0.048);       // C5
    playNote(392.0, now + 0.1, 0.24, 0.042);  // G4
  } catch {}
}

export function playHandRaiseChime(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const playTone = (freq: number, startTime: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.08, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = ctx.currentTime;
    playTone(587.33, now, 0.14); // D5
    playTone(880.0, now + 0.1, 0.24); // A5
  } catch {}
}

export function playReactionPop(): void {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {}
}

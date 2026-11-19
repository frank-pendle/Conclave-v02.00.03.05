// Speech playback utilities with Gemini TTS and natural Web Speech API fallback
import { getDistinctVoiceProfile, selectBestBrowserVoice, getAssignedVoiceForAgent, DistinctVoiceProfile } from './voiceRegistry';

let currentAudio: HTMLAudioElement | null = null;
let currentResolve: (() => void) | null = null;
let currentAbortController: AbortController | null = null;
let isSpeakingActive = false;
let currentSpokenText = '';
let recentAgentUtterances: string[] = [];

// Speech Engine Preference: 'browser' (Instant Web Speech API < 50ms), or 'cloud' (Neural Gemini)
export type SpeechEnginePreference = 'auto' | 'cloud' | 'browser';
let speechEnginePreference: SpeechEnginePreference = (typeof window !== 'undefined' && (localStorage.getItem('conclave_speech_engine') as SpeechEnginePreference)) || 'browser';

export function setSpeechEnginePreference(pref: SpeechEnginePreference): void {
  speechEnginePreference = pref;
  if (typeof window !== 'undefined') {
    localStorage.setItem('conclave_speech_engine', pref);
  }
}

export function getSpeechEnginePreference(): SpeechEnginePreference {
  return speechEnginePreference;
}

// Preload and cache browser voices to ensure natural voices are available immediately
let cachedVoices: SpeechSynthesisVoice[] = [];
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const loadVoices = () => {
    try {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) {
        cachedVoices = list;
      }
    } catch (e) {}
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
  } catch (e) {}
  return () => {
    speechListeners.delete(listener);
  };
}

function notifySpeechState(active: boolean, text: string = '') {
  isSpeakingActive = active;
  currentSpokenText = text;
  if (active && text.trim()) {
    recentAgentUtterances.push(text.trim());
    if (recentAgentUtterances.length > 8) {
      recentAgentUtterances.shift();
    }
  }
  speechListeners.forEach((fn) => {
    try {
      fn(active, text);
    } catch (e) {
      console.warn('Speech state listener error:', e);
    }
  });
}

export function isAnySpeechPlaying(): boolean {
  if (isSpeakingActive) return true;
  if (currentAudio && !currentAudio.paused && !currentAudio.ended) return true;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) return true;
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

/**
 * Clean and transform written boardroom prose into fluid, natural spoken English:
 * - Expands business abbreviations into natural spoken phrases
 * - Removes robotic markdown markers, citations, and list bullets
 * - Inserts natural conversational breath pauses (commas)
 */
export function cleanTextForSpeech(rawText: string): string {
  if (!rawText) return '';

  let text = rawText
    // Remove code blocks
    .replace(/```[\s\S]*?```/g, 'Code sample omitted.')
    // Remove markdown headers (# Title)
    .replace(/^#{1,6}\s+/gm, '')
    // Remove bold/italic asterisks and tildes
    .replace(/[*_~`]/g, '')
    // Remove URLs
    .replace(/https?:\/\/\S+/g, 'link')
    // Remove markdown links [text](url) -> text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // Remove created file notifications or system tags
    .replace(/\*\[Created file:.*?\]\*/g, '')
    .replace(/\[Meeting Note\].*?:/g, '')
    // Convert numbered lists into natural spoken transition phrases
    .replace(/^\s*1\.\s+/gm, 'First, ')
    .replace(/^\s*2\.\s+/gm, 'Second, ')
    .replace(/^\s*3\.\s+/gm, 'Third, ')
    .replace(/^\s*4\.\s+/gm, 'Fourth, ')
    .replace(/^\s*5\.\s+/gm, 'Fifth, ')
    // Convert bullet points into natural spoken commas
    .replace(/^\s*[-•*]\s+/gm, ', ')
    // Expand common business abbreviations for natural conversational cadence
    .replace(/\be\.g\.\b/gi, 'for example')
    .replace(/\bi\.e\.\b/gi, 'that is')
    .replace(/\betc\.\b/gi, 'and so on')
    .replace(/\bvs\.?\b/gi, 'versus')
    .replace(/\bQ1\b/g, 'quarter one')
    .replace(/\bQ2\b/g, 'quarter two')
    .replace(/\bQ3\b/g, 'quarter three')
    .replace(/\bQ4\b/g, 'quarter four')
    .replace(/\bYoY\b/g, 'year over year')
    .replace(/\bMoM\b/g, 'month over month')
    .replace(/\bROI\b/g, 'R-O-I')
    .replace(/\bKPIs?\b/g, 'metrics')
    .replace(/\bARR\b/g, 'annual recurring revenue')
    .replace(/\bMRR\b/g, 'monthly recurring revenue')
    .replace(/\bB2B\b/g, 'B to B')
    .replace(/\bB2C\b/g, 'B to C')
    .replace(/\bAI\b/g, 'A-I')
    .replace(/\bAPI\b/g, 'A-P-I')
    // Replace semicolons and colons with commas for natural human pauses
    .replace(/[:;]/g, ', ')
    // Replace parenthesis with commas
    .replace(/[()]/g, ', ')
    // Collapse extra punctuation and whitespace
    .replace(/,\s*,+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();

  // Ensure sentence ends with terminal punctuation for clean phonetic completion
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
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  if (currentResolve) {
    currentResolve();
    currentResolve = null;
  }
}

export interface PlayAgentSpeechOptions {
  agentId?: string;
  agentName?: string;
  agentRole?: string;
  voiceName?: string;
  apiKey?: string;
  onStart?: () => void;
  onAudioLevel?: (level: number) => void;
  engine?: SpeechEnginePreference;
  pitch?: number;
  rate?: number;
}

/**
 * Split text into conversational chunks for immediate first-sentence TTS dispatch.
 * Allows the first sentence to begin playing within ~300-500ms while subsequent sentences
 * are fetched and prepared in the background.
 */
function splitIntoSpokenChunks(text: string): string[] {
  if (text.length <= 140) return [text];

  // Regex splitting by sentence terminators (. ! ?) followed by whitespace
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
      // First sentence is kept short (under ~160 chars) so first audio chunk plays almost instantly
      if (chunks.length === 0 || currentChunk.length >= 120) {
        chunks.push(currentChunk);
        currentChunk = '';
      }
    } else if (currentChunk.length + trimmed.length <= 250) {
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
  apiKey?: string,
  signal?: AbortSignal
): Promise<{ blob: Blob; mimeType: string } | null> {
  // Support complete text up to 4000 characters without premature truncation
  const sanitizedText = text.slice(0, 4000);
  const response = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: sanitizedText, voice, apiKey }),
    signal
  });

  if (!response.ok) return null;
  const { audio: base64Audio, mimeType } = await response.json();
  if (!base64Audio) return null;

  const binary = atob(base64Audio);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: mimeType || 'audio/wav' }), mimeType: mimeType || 'audio/wav' };
}

export async function playAgentSpeech(
  text: string,
  optionsOrVoice: string | PlayAgentSpeechOptions = 'Kore',
  apiKeyArg?: string,
  onAudioLevelArg?: (level: number) => void
): Promise<void> {
  const options: PlayAgentSpeechOptions = typeof optionsOrVoice === 'string'
    ? { voiceName: optionsOrVoice, apiKey: apiKeyArg, onAudioLevel: onAudioLevelArg }
    : optionsOrVoice;

  const voiceName = options.voiceName || 'Kore';
  const apiKey = options.apiKey;
  const onStart = options.onStart;
  const onAudioLevel = options.onAudioLevel;
  const engine = options.engine || speechEnginePreference;

  const speechText = cleanTextForSpeech(text);
  if (!speechText) {
    onStart?.();
    return;
  }

  stopAllSpeech();

  const abortController = new AbortController();
  currentAbortController = abortController;

  return new Promise<void>(async (resolve) => {
    currentResolve = resolve;

    // Fast-path: Instant browser voices (< 80ms delay, zero network waiting)
    if (engine === 'browser') {
      fallbackBrowserSpeech(speechText, options, resolve, onAudioLevel, onStart);
      return;
    }

    let hasStartedSpeaking = false;
    const triggerStartOnce = () => {
      if (!hasStartedSpeaking) {
        hasStartedSpeaking = true;
        notifySpeechState(true, speechText);
        if (onStart) {
          try {
            onStart();
          } catch (e) {
            console.warn('Error in onStart callback:', e);
          }
        }
      }
    };

    // Timeout safety fallback: if cloud TTS doesn't begin within 4.5s, fallback cleanly
    const cloudTimeout = setTimeout(() => {
      if (!hasStartedSpeaking && !abortController.signal.aborted) {
        console.warn('Cloud TTS taking longer than 4.5s; switching to instant voice engine');
        abortController.abort();
        fallbackBrowserSpeech(speechText, options, resolve, onAudioLevel, triggerStartOnce);
      }
    }, 4500);

    // Play audio chunks sequentially with seamless handoff
    const playChunkAudio = (audioBlob: Blob): Promise<void> => {
      return new Promise<void>((chunkResolve, chunkReject) => {
        if (abortController.signal.aborted) {
          chunkResolve();
          return;
        }

        const audioUrl = URL.createObjectURL(audioBlob);
        const audio = new Audio(audioUrl);
        audio.playbackRate = 1.2;
        // @ts-ignore
        audio.preservesPitch = true;
        currentAudio = audio;

        let levelInterval: any = null;

        audio.onplay = () => {
          triggerStartOnce();
          levelInterval = setInterval(() => {
            if (onAudioLevel && currentAudio === audio) {
              onAudioLevel(0.45 + Math.random() * 0.55);
            }
          }, 70);
        };

        audio.onended = () => {
          if (levelInterval) clearInterval(levelInterval);
          URL.revokeObjectURL(audioUrl);
          if (currentAudio === audio) {
            currentAudio = null;
          }
          chunkResolve();
        };

        audio.onerror = () => {
          if (levelInterval) clearInterval(levelInterval);
          URL.revokeObjectURL(audioUrl);
          if (currentAudio === audio) {
            currentAudio = null;
          }
          // Resolve cleanly rather than crash to avoid truncating remaining sentences
          chunkResolve();
        };

        audio.play().catch((err) => {
          if (levelInterval) clearInterval(levelInterval);
          URL.revokeObjectURL(audioUrl);
          chunkReject(err);
        });
      });
    };

    // Fast-path: For responses under 450 chars (under 50 words), synthesize the complete statement in one audio block to avoid any chunk fragmentation
    if (speechText.length <= 450) {
      try {
        const fullAudio = await fetchAudioBlob(speechText, voiceName, apiKey, abortController.signal);
        clearTimeout(cloudTimeout);
        if (abortController.signal.aborted) return;
        if (fullAudio) {
          await playChunkAudio(fullAudio.blob);
          if (onAudioLevel) onAudioLevel(0);
          currentResolve = null;
          notifySpeechState(false, '');
          resolve();
          return;
        }
      } catch (err) {
        clearTimeout(cloudTimeout);
        if (abortController.signal.aborted) return;
      }
      // If single-pass cloud TTS fails, smoothly speak via browser speech synthesis
      fallbackBrowserSpeech(speechText, options, resolve, onAudioLevel, triggerStartOnce);
      return;
    }

    const chunks = splitIntoSpokenChunks(speechText);

    try {
      // 1. Immediately request the first chunk for minimal time-to-first-audio (< 400ms)
      const firstChunkPromise = fetchAudioBlob(chunks[0], voiceName, apiKey, abortController.signal);

      // 2. Concurrently begin prefetching remaining chunks in background
      const subsequentAudioPromises: Promise<{ blob: Blob; mimeType: string } | null>[] = [];
      for (let i = 1; i < chunks.length; i++) {
        subsequentAudioPromises.push(
          fetchAudioBlob(chunks[i], voiceName, apiKey, abortController.signal)
        );
      }

      const firstResult = await firstChunkPromise;
      clearTimeout(cloudTimeout);

      if (abortController.signal.aborted) return;

      if (!firstResult) {
        // First chunk failed, fallback immediately to browser voice
        fallbackBrowserSpeech(speechText, options, resolve, onAudioLevel, triggerStartOnce);
        return;
      }

      // Play the first chunk immediately
      await playChunkAudio(firstResult.blob);

      // Play subsequent chunks as they resolve
      for (let i = 0; i < subsequentAudioPromises.length; i++) {
        if (abortController.signal.aborted) break;
        const nextResult = await subsequentAudioPromises[i];
        if (nextResult) {
          await playChunkAudio(nextResult.blob);
        } else {
          // If subsequent chunk failed in cloud TTS, speak remaining text via instant browser speech so answers are never truncated
          const remainingText = chunks.slice(i + 1).join(' ');
          if (remainingText.trim()) {
            await new Promise<void>((subResolve) => {
              fallbackBrowserSpeech(remainingText, options, subResolve, onAudioLevel);
            });
          }
          break;
        }
      }

      if (onAudioLevel) onAudioLevel(0);
      currentResolve = null;
      notifySpeechState(false, '');
      resolve();
      return;
    } catch (err) {
      clearTimeout(cloudTimeout);
      if (abortController.signal.aborted) return;
      console.warn('Gemini chunked TTS encountered an issue, falling back to natural browser speech:', err);
      fallbackBrowserSpeech(speechText, options, resolve, onAudioLevel, triggerStartOnce);
    }
  });
}

/**
 * Fallback browser speech synthesis using the highest quality natural human voices
 * Guarantees distinct voices, pitches, and rates for each attendee.
 */
function fallbackBrowserSpeech(
  text: string,
  options: PlayAgentSpeechOptions,
  onComplete: () => void,
  onAudioLevel?: (level: number) => void,
  onStart?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    notifySpeechState(false, '');
    onStart?.();
    onComplete();
    return;
  }

  // Resume synthesis if browser paused it
  if (window.speechSynthesis.paused) {
    window.speechSynthesis.resume();
  }

  // 1. Resolve distinct voice profile for this specific agent
  const profile = getDistinctVoiceProfile(
    options.agentId,
    options.agentName,
    options.agentRole,
    options.voiceName
  );

  // 2. Query available browser voices
  let voices = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
  if (voices.length > 0) {
    cachedVoices = voices;
  }

  // 3. Match distinct browser voice with individual pitch and speed
  const matched = getAssignedVoiceForAgent(
    options.agentId || profile.agentId || options.voiceName || 'speaker',
    profile,
    voices
  );

  const utterance = new SpeechSynthesisUtterance(text);
  activeUtterances.add(utterance);

  // Chrome keep-alive heartbeat: prevent Chrome from prematurely pausing speech after ~14s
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
  utterance.rate = options.rate ?? matched.rate;

  let levelInterval: any = null;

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
    if (onAudioLevel) onAudioLevel(0);
    currentResolve = null;
    notifySpeechState(false, '');
  };

  utterance.onstart = () => {
    notifySpeechState(true, text);
    if (onStart) {
      try {
        onStart();
      } catch (e) {}
    }
    levelInterval = setInterval(() => {
      if (onAudioLevel) {
        onAudioLevel(0.35 + Math.random() * 0.5);
      }
    }, 80);
  };

  utterance.onend = () => {
    cleanup();
    onComplete();
  };

  utterance.onerror = (e) => {
    console.warn('Speech synthesis utterance error:', e);
    cleanup();
    onComplete();
  };

  window.speechSynthesis.speak(utterance);
}

export function playHandRaiseChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    
    // Crisp, polite meeting hand-raise two-tone chime (F5 -> A5)
    const playTone = (freq: number, startTime: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.15, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(startTime);
      osc.stop(startTime + duration);
    };

    const now = ctx.currentTime;
    playTone(698.46, now, 0.18);
    playTone(880.00, now + 0.12, 0.30);
  } catch {
    // Ignore audio context autoplay limitations
  }
}

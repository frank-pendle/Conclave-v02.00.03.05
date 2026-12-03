// Speech recognition and audio stream capture for natural Conclave Google Meet listening
import { isAnySpeechPlaying, subscribeSpeechState } from './speech';

type SpeechCallback = (transcript: string, isFinal: boolean) => void;
type UserBeganSpeakingCallback = () => void;
type SilenceTimeoutCallback = (finalText: string, isQuestion: boolean) => void;
type SilenceCountdownCallback = (remainingSeconds: number, totalSeconds: number, isQuestion: boolean) => void;

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: (event: any) => void;
  onerror: (event: any) => void;
  onend: () => void;
  onstart: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

/**
 * Detects whether the user's spoken utterance is an inquiry or question directed at attendees
 */
export function isQuestionUtterance(rawText: string): boolean {
  if (!rawText) return false;
  const text = rawText.trim();
  if (!text) return false;

  // Direct question mark
  if (text.endsWith('?')) return true;

  const lower = text.toLowerCase();

  // Common question words at start of sentence or after punctuation
  const questionStarters = [
    /^(what|how|why|who|when|where|which|whose|whom)\b/i,
    /^(can|could|would|should|will|shall|do|does|did|is|are|was|were|have|has|had)\b/i,
    /^(tell me|give me your thoughts|what do you think|any thoughts|what are your thoughts|what's your take|your thoughts|your take)\b/i
  ];
  for (const regex of questionStarters) {
    if (regex.test(lower)) return true;
  }

  // Interrogative / consultative question phrases anywhere in speech
  const questionPhrases = [
    /\b(what do you think|what are your thoughts|any thoughts|what is your take|what's your take|your perspective|do you agree|should we|can we|can someone|can anyone|could you elaborate|any concerns|thoughts\?|opinions\?)\b/i,
    /\b(how do you|why would|what would|who can|where should|how much|what if)\b/i,
    /\b(does that make sense|do you see|are we aligned|is everyone on board)\b/i
  ];
  for (const regex of questionPhrases) {
    if (regex.test(lower)) return true;
  }

  return false;
}

/**
 * Detects whether an agent's speech includes a direct question to the human Host
 * (while ignoring questions explicitly addressed to another AI colleague on the call).
 */
export function isAgentQuestionDirectedAtHost(
  rawText: string,
  hostName: string = 'You',
  colleagueNames: string[] = []
): boolean {
  if (!rawText) return false;
  const text = rawText.trim();
  if (!text) return false;

  const lower = text.toLowerCase();
  const hostLower = hostName.toLowerCase().replace(/[^\w\s]/g, '').trim();
  const hasQuestionMark = text.includes('?');
  if (!hasQuestionMark && !isQuestionUtterance(text)) return false;

  const sentences = text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const questionSentences = sentences.filter((s) => s.includes('?'));
  const targetSentence = (
    questionSentences[questionSentences.length - 1] ||
    sentences[sentences.length - 1] ||
    text
  ).toLowerCase();

  // If the question explicitly addresses another AI colleague by first name (and NOT the host),
  // let that colleague answer directly in the autonomous flow!
  const mentionsHostInTarget =
    targetSentence.includes('host') ||
    (hostLower && hostLower !== 'you' && new RegExp(`\\b${hostLower}\\b`, 'i').test(targetSentence));

  if (!mentionsHostInTarget && colleagueNames.length > 0) {
    const addressedColleague = colleagueNames.some((cName) => {
      const first = cName.split(/[\s()]+/)[0]?.toLowerCase();
      return first && first.length >= 2 && new RegExp(`\\b${first}\\b`, 'i').test(targetSentence);
    });
    if (addressedColleague) {
      return false;
    }
  }

  if (mentionsHostInTarget) {
    return true;
  }

  // Check if host is named earlier in the turn alongside a direct second-person question
  const mentionsHostAnywhere =
    lower.includes('host') ||
    (hostLower && hostLower !== 'you' && new RegExp(`\\b${hostLower}\\b`, 'i').test(lower));

  if (
    mentionsHostAnywhere &&
    /\b(what do you think|your thoughts|do you agree|would you like|should we|how would you|your take|your call|how do you want)\b/i.test(
      targetSentence
    )
  ) {
    return true;
  }

  return false;
}

export class MeetingListener {
  private recognition: SpeechRecognitionInstance | null = null;
  private isListening = false;
  private silenceTimer: any = null;
  private countdownInterval: any = null;
  private currentTranscript = '';
  private onSpeech: SpeechCallback | null = null;
  private onUserBeganSpeaking: UserBeganSpeakingCallback | null = null;
  private onSilenceTimeout: SilenceTimeoutCallback | null = null;
  private onSilenceCountdown: SilenceCountdownCallback | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private microphoneStream: MediaStream | null = null;
  private animFrameId: number | null = null;
  private onAudioLevel: ((level: number) => void) | null = null;

  // Acoustic Echo Cancellation & Speaker Isolation Gating
  private isAgentSpeaking: boolean = false;
  private agentSpeechEndTime: number = 0;
  private recentAgentUtterances: string[] = [];
  private currentAgentSpeechText: string = '';
  private echoShieldEnabled: boolean = true;
  private unsubscribeSpeechState: (() => void) | null = null;

  constructor() {
    // Automatically subscribe to live speech state across all TTS engines
    this.unsubscribeSpeechState = subscribeSpeechState((active, text) => {
      this.setAgentSpeaking(active, text);
    });

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = 'en-US';

      rec.onresult = (event: any) => {
        let interim = '';
        let final = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const transcriptChunk = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            final += transcriptChunk;
          } else {
            interim += transcriptChunk;
          }
        }

        const fullText = (final || interim).trim();
        if (!fullText) return;

        // 1. Rock-solid Echo Shield: While agents speak or within 1200ms room reverb decay,
        // laptop speakers are playing into the mic. Mute/discard speaker loop completely!
        if (this.echoShieldEnabled) {
          const isSpeechActive = this.isAgentSpeaking || isAnySpeechPlaying();
          const inReverbTail = (Date.now() - this.agentSpeechEndTime) < 1200;
          if (isSpeechActive || inReverbTail) {
            // Speaker feedback suppressed
            return;
          }
        }

        // 2. Secondary acoustic echo filter against recent utterances
        if (this.isAcousticEcho(fullText)) {
          return;
        }

        // Legitimate user speech detected!
        this.currentTranscript = fullText;
        if (this.onSpeech) {
          this.onSpeech(fullText, !!final);
        }

        // Reset silence countdown timer on fresh speech
        this.resetSilenceTimer();
      };

      rec.onerror = (event: any) => {
        if (event.error !== 'no-speech') {
          console.warn('Speech recognition warning:', event.error);
        }
      };

      rec.onend = () => {
        // Automatically restart if user hasn't explicitly stopped listening (continuous meeting mode)
        if (this.isListening) {
          try {
            rec.start();
          } catch (e) {
            // ignore if already starting
          }
        }
      };

      this.recognition = rec;
    }
  }

  public setAgentSpeaking(speaking: boolean, speechText?: string): void {
    const wasSpeaking = this.isAgentSpeaking;
    this.isAgentSpeaking = speaking;
    if (speaking) {
      if (speechText && speechText.trim()) {
        this.currentAgentSpeechText = speechText.trim();
        this.addRecentAgentText(speechText);
      }
      this.clearTimers();
      this.currentTranscript = '';
      if (this.onAudioLevel) {
        this.onAudioLevel(0);
      }
    } else if (wasSpeaking) {
      this.agentSpeechEndTime = Date.now();
      this.currentAgentSpeechText = '';
    }
  }

  public clearAgentSpeaking(): void {
    this.isAgentSpeaking = false;
    this.agentSpeechEndTime = 0;
    this.currentAgentSpeechText = '';
    this.clearTimers();
    this.currentTranscript = '';
  }

  public setEchoShield(enabled: boolean): void {
    this.echoShieldEnabled = enabled;
  }

  public isEchoShieldActive(): boolean {
    return this.echoShieldEnabled;
  }

  public addRecentAgentText(text: string): void {
    const cleaned = text.trim();
    if (!cleaned) return;
    this.recentAgentUtterances.push(cleaned);
    if (this.recentAgentUtterances.length > 10) {
      this.recentAgentUtterances.shift();
    }
  }

  private normalizeWords(str: string): string[] {
    return str
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 2);
  }

  public isAcousticEcho(candidateText: string): boolean {
    if (!candidateText || candidateText.trim().length === 0) return false;
    const candWords = this.normalizeWords(candidateText);
    const candClean = candidateText.toLowerCase().replace(/[^\w\s]/g, ' ').trim();

    // Check if the microphone is capturing the speaker output currently playing
    if (this.isAgentSpeaking && this.currentAgentSpeechText) {
      const agentClean = this.currentAgentSpeechText.toLowerCase().replace(/[^\w\s]/g, ' ').trim();
      if (candClean.length > 4 && agentClean.includes(candClean)) {
        return true;
      }
      const agentWords = new Set(this.normalizeWords(this.currentAgentSpeechText));
      if (candWords.length >= 2) {
        const matched = candWords.filter(w => agentWords.has(w)).length;
        if (matched / candWords.length >= 0.5) {
          return true;
        }
      }
      // If words do NOT match what the agent is saying, the user is talking/interrupting!
      return false;
    }

    // Within reverb window (800ms) of agent speech ending
    const timeSinceAgentSpeech = Date.now() - this.agentSpeechEndTime;
    const inReverbWindow = timeSinceAgentSpeech < 800;

    // Compare against recent agent utterances
    for (const utterance of this.recentAgentUtterances) {
      const utterClean = utterance.toLowerCase().replace(/[^\w\s]/g, ' ').trim();
      if (candClean.length > 6 && (utterClean.includes(candClean) || candClean.includes(utterClean))) {
        return true;
      }
      if (candWords.length >= 2) {
        const utterWords = new Set(this.normalizeWords(utterance));
        const matched = candWords.filter(w => utterWords.has(w)).length;
        if (matched / candWords.length >= 0.5) {
          return true;
        }
      }
    }

    if (inReverbWindow && candWords.length >= 2) {
      for (const utterance of this.recentAgentUtterances) {
        const lowerUtter = utterance.toLowerCase();
        for (let i = 0; i < candWords.length - 1; i++) {
          const bigram = `${candWords[i]} ${candWords[i + 1]}`;
          if (lowerUtter.includes(bigram)) {
            return true;
          }
        }
      }
    }

    return false;
  }

  public isSupported(): boolean {
    return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  public async start(
    onSpeech: SpeechCallback,
    onSilenceTimeout: SilenceTimeoutCallback,
    onAudioLevel?: (level: number) => void,
    onUserBeganSpeaking?: UserBeganSpeakingCallback,
    onSilenceCountdown?: SilenceCountdownCallback
  ): Promise<boolean> {
    this.onSpeech = onSpeech;
    this.onSilenceTimeout = onSilenceTimeout;
    this.onAudioLevel = onAudioLevel || null;
    this.onUserBeganSpeaking = onUserBeganSpeaking || null;
    this.onSilenceCountdown = onSilenceCountdown || null;
    this.currentTranscript = '';
    this.isListening = true;

    // Start Audio analyser with hardware and software acoustic echo cancellation
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const audioConstraints: MediaStreamConstraints = {
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            // @ts-ignore
            googEchoCancellation: true,
            // @ts-ignore
            googAutoGainControl: true,
            // @ts-ignore
            googNoiseSuppression: true,
            // @ts-ignore
            googHighpassFilter: true,
          } as any
        };
        const stream = await navigator.mediaDevices.getUserMedia(audioConstraints);
        this.microphoneStream = stream;
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          this.audioContext = new AudioCtx();
          const source = this.audioContext.createMediaStreamSource(stream);
          this.analyser = this.audioContext.createAnalyser();
          this.analyser.fftSize = 64;
          source.connect(this.analyser);

          const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
          const checkLevel = () => {
            if (!this.isListening) return;
            if (this.analyser && this.onAudioLevel) {
              // If agent is speaking or in reverb cooldown, laptop speaker audio is loud in the room.
              // Mute microphone level meter so it doesn't falsely indicate user speech
              const isSpeechActive = this.isAgentSpeaking || isAnySpeechPlaying();
              const inReverbTail = (Date.now() - this.agentSpeechEndTime) < 1000;

              if (this.echoShieldEnabled && (isSpeechActive || inReverbTail)) {
                this.onAudioLevel(0);
              } else {
                this.analyser.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < dataArray.length; i++) {
                  sum += dataArray[i];
                }
                const avg = sum / dataArray.length;
                const normalized = Math.min(avg / 128, 1);
                this.onAudioLevel(normalized);
              }
            }
            this.animFrameId = requestAnimationFrame(checkLevel);
          };
          this.animFrameId = requestAnimationFrame(checkLevel);
        }
      }
    } catch (err) {
      console.warn('Microphone stream access error (speech recognition will still work):', err);
    }

    if (this.recognition) {
      try {
        this.recognition.start();
        return true;
      } catch (err) {
        console.warn('SpeechRecognition start error:', err);
        return false;
      }
    }
    return false;
  }

  public stop(): string {
    this.isListening = false;
    this.clearTimers();
    if (this.unsubscribeSpeechState) {
      this.unsubscribeSpeechState();
      this.unsubscribeSpeechState = null;
    }
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {}
    }
    if (this.microphoneStream) {
      this.microphoneStream.getTracks().forEach((track) => track.stop());
      this.microphoneStream = null;
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.onAudioLevel) {
      this.onAudioLevel(0);
    }

    const final = this.currentTranscript;
    this.currentTranscript = '';
    return final;
  }

  private clearTimers() {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
  }

  private isFastTurnaround: boolean = true;

  public setFastTurnaround(enabled: boolean) {
    this.isFastTurnaround = enabled;
  }

  /**
   * Immediately submit current transcript without waiting for silence timer
   */
  public flushNow() {
    this.clearTimers();
    const currentText = this.currentTranscript.trim();
    if (!currentText) return;
    const isQuestion = isQuestionUtterance(currentText);
    this.currentTranscript = '';
    if (this.onSilenceTimeout) {
      this.onSilenceTimeout(currentText, isQuestion);
    }
  }

  /**
   * Reset the turn-taking silence timer:
   * - If the user asked a question: ~700-800ms silence before agents answer back
   * - If the user is speaking/explaining: ~1200-1500ms silence before agents answer back
   */
  private resetSilenceTimer() {
    this.clearTimers();

    const currentText = this.currentTranscript.trim();
    if (currentText.length < 2) return;

    const isQuestion = isQuestionUtterance(currentText);
    const timeoutMs = this.isFastTurnaround
      ? (isQuestion ? 750 : 1350)
      : (isQuestion ? 1100 : 2000);
    const startTime = Date.now();

    // Notify initial state
    if (this.onSilenceCountdown) {
      this.onSilenceCountdown(timeoutMs / 1000, timeoutMs / 1000, isQuestion);
    }

    // Periodically notify countdown so UI can show floor status
    this.countdownInterval = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, (timeoutMs - elapsed) / 1000);
      if (this.onSilenceCountdown) {
        this.onSilenceCountdown(remaining, timeoutMs / 1000, isQuestion);
      }
      if (remaining <= 0) {
        if (this.countdownInterval) {
          clearInterval(this.countdownInterval);
          this.countdownInterval = null;
        }
      }
    }, 200);

    this.silenceTimer = setTimeout(() => {
      this.clearTimers();
      if (this.onSilenceCountdown) {
        this.onSilenceCountdown(0, timeoutMs / 1000, isQuestion);
      }

      if (this.currentTranscript.trim().length > 1) {
        const textToSend = this.currentTranscript.trim();
        this.currentTranscript = '';
        if (this.onSilenceTimeout) {
          this.onSilenceTimeout(textToSend, isQuestion);
        }
      }
    }, timeoutMs);
  }
}


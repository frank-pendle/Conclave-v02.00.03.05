import React from 'react';

export type AgentMood = {
  temperament: number; // 0 (Diplomatic) to 100 (Direct / Challenging)
  verbosity: number;   // 0 (Brief) to 100 (Detailed)
  riskTolerance: number; // 0 (Cautious) to 100 (Bold)
  reasoningStyle: number; // 0 (Data-Driven) to 100 (Intuitive / Narrative)
  customDirective?: string; // Live custom directive or personality instruction from host
};

export type Agent = {
  id: string;
  name: string;
  role: string;
  description: string;
  icon: React.ElementType;
  color: string;
  bgColor: string;
  voice: 'Kore' | 'Fenrir' | 'Charon' | 'Aoede' | 'Puck' | 'Zephyr' | string;
  voiceStyle?: string; // Gemini 3.8 TTS speechMetadata persona style prompt
  avatarUrl?: string;
  contextFiles?: {
    name: string;
    content: string;
    fileType?: string;
    size?: number;
    metadata?: {
      pages?: number;
      pageCount?: number;
      slides?: number;
      slideCount?: number;
      sheets?: string[];
      sheetCount?: number;
      wordCount?: number;
      summary?: string;
    };
  }[];
  mood?: AgentMood;
  isMuted?: boolean;
  isCustom?: boolean;
  isPinned?: boolean;
};

export type Message = {
  id: string;
  agentId: string | 'system' | 'user';
  agentName: string;
  text: string;
  timestamp: Date;
  groundingUrls?: { uri: string; title: string }[];
  roundId?: string;
  sequenceIndex?: number;
  respondingTo?: string;
  isStreaming?: boolean;
  attachedAssetId?: string;
  attachedAssetTitle?: string;
};

export type ChartDataPoint = {
  label: string;
  value: number;
  secondaryValue?: number;
  note?: string;
};

export type ChartAssetSpec = {
  title: string;
  subtitle?: string;
  chartType: 'bar' | 'comparison' | 'line';
  unit?: string;
  seriesLabel: string;
  secondarySeriesLabel?: string;
  dataPoints: ChartDataPoint[];
  takeaway?: string;
};

export type GeneratedFile = {
  id: string;
  name: string;
  content: string;
  createdAt: Date;
  createdBy: string;
  type?: 'uploaded' | 'generated' | 'whiteboard';
  assetKind?: 'document' | 'chart' | 'image' | 'whiteboard';
  fileType?: 'html' | 'md' | 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'csv' | 'txt' | 'json' | 'chart' | 'png' | string;
  size?: number;
  chartSpec?: ChartAssetSpec;
  imageUrl?: string;
  visualPrompt?: string;
  isGeneratingAsset?: boolean;
  assetError?: string;
  metadata?: {
    pages?: number;
    pageCount?: number;
    slides?: number;
    slideCount?: number;
    sheets?: string[];
    sheetCount?: number;
    wordCount?: number;
    summary?: string;
  };
};

export type ThoughtForecastBeat = {
  speakerName: string;
  speakerRole: string;
  plannedMove: string;
};

export type LiveCoordinatorForecast = {
  detectedCue: string;
  situationSummary: string;
  activeSpeakerId?: string;
  thinkingLabel?: string;
  deliberateIntent?: string;
  recommendedToolAction?: 'none' | 'update_whiteboard' | 'create_chart' | 'generate_visual' | 'create_document' | string;
  upcomingBeats: ThoughtForecastBeat[];
  updatedAt: number;
};

export type CollaborationMode = 'sequential' | 'parallel' | 'round-robin';

export type MeetingViewMode = 'gallery' | 'speaker' | 'presenting';

export type SidePanelTab = 'people' | 'transcript' | 'chat' | 'materials' | 'controls' | null;

export type ParticipantStatus = 'idle' | 'listening' | 'thinking' | 'speaking' | 'hand-raised';

export type ListenerCueType = 'nodding' | 'agreeing' | 'thinking' | 'countering' | null;

export type ListenerCue = {
  agentId: string;
  cue: ListenerCueType;
  label: string;
  emoji?: string;
  expiresAt: number;
};

export type FloatingReaction = {
  id: string;
  senderName: string;
  agentId?: string;
  emoji: string;
  xPercent: number;
  createdAt: number;
};

export type ConclaveSessionStage = 'lobby' | 'active';

export type MeetingPhase =
  | 'greetings'
  | 'alignment'
  | 'exploration'
  | 'convergence'
  | 'wrap-up'
  | 'adjourned';

export type SpeechKinematics = {
  rms: number;       // 0..1 overall syllable volume envelope
  lowMid: number;    // 0..1 fundamental vocal chest/jaw resonance (150-1200 Hz)
  highFreq: number;  // 0..1 consonant & sibilant articulation (1.3-4.5 kHz)
  cadencePhase: number; // continuous time phase for natural head & posture micro-sway
};

export type PresenceToast = {
  id: string;
  agentName: string;
  agentRole: string;
  type: 'joined' | 'left' | 'shared';
  detail?: string;
  createdAt: number;
};

export type RaisedHandInfo = {
  agentId: string;
  agentName: string;
  reason: string;
  timestamp: number;
};

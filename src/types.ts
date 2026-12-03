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
};

export type GeneratedFile = {
  id: string;
  name: string;
  content: string;
  createdAt: Date;
  createdBy: string;
  type?: 'uploaded' | 'generated' | 'whiteboard';
  fileType?: 'html' | 'md' | 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'csv' | 'txt' | 'json' | string;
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
};

export type CollaborationMode = 'sequential' | 'parallel' | 'round-robin';

export type MeetingViewMode = 'gallery' | 'speaker' | 'presenting';

export type SidePanelTab = 'people' | 'chat' | 'materials' | 'controls' | null;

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

export type MeetingPhase = 'kickoff' | 'exploration' | 'convergence' | 'adjourned';

export type RaisedHandInfo = {
  agentId: string;
  agentName: string;
  reason: string;
  timestamp: number;
};

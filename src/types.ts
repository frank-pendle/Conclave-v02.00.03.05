import React from 'react';

export type AgentMood = {
  temperament: number; // 0 (Diplomatic) to 100 (Aggressive)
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
  voice: 'Kore' | 'Fenrir' | 'Charon' | 'Aoede' | 'Puck' | string;
  avatarUrl?: string;
  contextFiles?: { 
    name: string; 
    content: string;
    fileType?: string;
    size?: number;
    metadata?: {
      pages?: number;
      slides?: number;
      sheets?: string[];
      wordCount?: number;
      summary?: string;
    };
  }[];
  mood?: AgentMood;
  isMuted?: boolean;
  isCustom?: boolean;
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
};

export type GeneratedFile = {
  id: string;
  name: string;
  content: string;
  createdAt: Date;
  createdBy: string;
  type?: 'uploaded' | 'generated';
  fileType?: 'html' | 'md' | 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'csv' | 'txt' | 'json' | string;
  size?: number;
  metadata?: {
    pages?: number;
    slides?: number;
    sheets?: string[];
    wordCount?: number;
    summary?: string;
  };
};

export type CollaborationMode = 'sequential' | 'parallel' | 'round-robin';

export type MeetingViewMode = 'gallery' | 'speaker' | 'table';

export type ParticipantStatus = 'idle' | 'listening' | 'thinking' | 'speaking' | 'hand-raised';

export type MeetingPhase = 'kickoff' | 'exploration' | 'convergence' | 'adjourned';

export type RaisedHandInfo = {
  agentId: string;
  agentName: string;
  reason: string;
  timestamp: number;
};

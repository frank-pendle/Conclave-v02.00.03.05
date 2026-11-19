import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  Play, 
  Square, 
  MessageSquare, 
  Trash2, 
  GripVertical, 
  Bot, 
  Plus, 
  X, 
  Edit2, 
  Upload, 
  FileText, 
  Download, 
  Search, 
  Brain, 
  Sparkles,
  Radio,
  Video,
  ChevronDown,
  ChevronUp,
  GitCommit,
  Hand,
  Sliders,
  Key,
  AlertTriangle,
  FileSpreadsheet,
  Presentation,
  FileCode,
  FileCheck,
  Eye,
  BookOpen,
  Layers,
  Loader2,
  Mic,
  MicOff,
  VolumeX,
  Zap
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import { 
  Agent, 
  AgentMood,
  Message, 
  GeneratedFile, 
  CollaborationMode, 
  MeetingViewMode, 
  ParticipantStatus,
  RaisedHandInfo,
  MeetingPhase
} from './types';
import { APP_VERSION, APP_BUILD_NAME } from './version';
import { INITIAL_AGENTS, DEFAULT_MOOD } from './data/initialAgents';
import { 
  playAgentSpeech, 
  stopAllSpeech, 
  playHandRaiseChime,
  subscribeSpeechState,
  isAnySpeechPlaying,
  getRecentAgentUtterances,
  clearRecentAgentUtterances,
  getSpeechEnginePreference,
  setSpeechEnginePreference,
  type SpeechEnginePreference
} from './utils/speech';
import { MeetingListener, isQuestionUtterance, isAgentQuestionDirectedAtHost } from './utils/recognition';
import { MeetingTile } from './components/MeetingTile';
import { UserVideoTile } from './components/UserVideoTile';
import { ZoomControlBar } from './components/ZoomControlBar';
import { ClosedCaptions } from './components/ClosedCaptions';
import { DebateMessageItem } from './components/DebateMessageItem';
import { computeDebateFlowMap, getAgentColorInfo } from './utils/debateFlow';
import { AgentMoodSliders } from './components/AgentMoodSliders';
import { AgentPersonalityModal } from './components/AgentPersonalityModal';
import { ApiKeyModal } from './components/ApiKeyModal';
import { FileViewerModal } from './components/FileViewerModal';
import { parseMultipleFiles, formatFileSize } from './utils/fileUploader';
import { getUniqueAvatarForAgent, ensureUniqueAvatars } from './utils/avatars';
import { Type, FunctionDeclaration, ThinkingLevel } from '@google/genai';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const createFileDeclaration: FunctionDeclaration = {
  name: 'createFile',
  description: 'ONLY use this tool if the user explicitly requests a file, report, document, or code to be saved. Do not use it for general discussion or sharing ideas.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: {
        type: Type.STRING,
        description: 'The name of the file, including extension (e.g., report.md, strategy.txt)',
      },
      content: {
        type: Type.STRING,
        description: 'The full content of the file to be saved.',
      },
    },
    required: ['name', 'content'],
  },
};

const callAI = async (model: string, contents: any, config: any, apiKey?: string) => {
  const response = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, contents, config, apiKey })
  });
  
  if (!response.ok) {
    const errorData = await response.json();
    const errorStr = (errorData.error || '').toLowerCase();
    const isQuota = 
      response.status === 429 || 
      errorData.isQuota ||
      errorStr.includes('429') || 
      errorStr.includes('resource_exhausted') || 
      errorStr.includes('quota') ||
      errorStr.includes('rate limit');

    // If pro model hits quota, transparently try flash fallback so meeting doesn't die immediately
    if (isQuota && model.includes('pro')) {
      console.warn(`Model ${model} reached quota limit. Retrying with gemini-3-flash-preview...`);
      const fallbackConfig = { ...config };
      delete fallbackConfig.thinkingConfig;
      const retryResponse = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gemini-3-flash-preview', contents, config: fallbackConfig, apiKey })
      });
      if (retryResponse.ok) {
        return await retryResponse.json();
      }
    }

    const error = new Error(errorData.error || 'AI request failed');
    (error as any).status = response.status;
    (error as any).isQuota = isQuota;
    throw error;
  }
  
  return await response.json();
};

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}

function generateHandRaiseReason(
  agent: Agent,
  lastSpeaker?: string,
  agenda?: string,
  sharedFilesCount: number = 0
): string {
  const role = (agent.role || '').toLowerCase();
  
  if (lastSpeaker && lastSpeaker !== 'You' && lastSpeaker !== 'System' && !lastSpeaker.includes(agent.name.split(' ')[0])) {
    const temp = agent.mood?.temperament ?? 50;
    if (temp >= 65) {
      return `Wants to challenge ${lastSpeaker.split(' ')[0]}'s assumption`;
    }
    if (temp <= 35) {
      return `Wants to build on ${lastSpeaker.split(' ')[0]}'s proposal`;
    }
  }

  if (sharedFilesCount > 0 && (agent.isCustom || !['sales-expert', 'tholons-agent', 'deloitte-si'].includes(agent.id))) {
    return `Has ${agent.role} insights on shared materials`;
  }

  if (role.includes('sales') || role.includes('revenue') || role.includes('cro')) {
    return 'Has revenue pipeline & customer pushback data';
  }
  if (role.includes('bpo') || role.includes('operation') || role.includes('delivery')) {
    return 'Wants to address SLA & operational ramp timelines';
  }
  if (role.includes('si') || role.includes('architect') || role.includes('compliance')) {
    return 'Wants to flag architecture & compliance dependencies';
  }
  if (role.includes('cto') || role.includes('tech') || role.includes('engineer')) {
    return 'Has latency & technical feasibility feedback';
  }
  if (role.includes('cfo') || role.includes('finance')) {
    return 'Wants to break down unit economics & margins';
  }
  if (role.includes('legal') || role.includes('counsel')) {
    return 'Wants to flag regulatory compliance exposure';
  }
  if (role.includes('strategy') || role.includes('ceo')) {
    return 'Wants to re-center on strategic business priorities';
  }
  if (role.includes('product') || role.includes('design')) {
    return 'Has user experience & adoption friction analysis';
  }
  if (role.includes('market') || role.includes('brand') || role.includes('growth')) {
    return 'Has brand positioning & market adoption feedback';
  }
  if (agent.role && agent.role.trim()) {
    return `Wants to provide ${agent.role} perspective`;
  }
  return 'Has a key perspective to contribute';
}

/**
 * Extracts meaningful searchable tokens for an agent (from their name, role, description, and files)
 * so both standard and non-standard/custom AI participants are accurately recognized when addressed or when relevant.
 */
function getAgentNameAndRoleTokens(agent: Agent): { nameTokens: string[]; roleTokens: string[]; domainTokens: string[] } {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'are', 'was', 'were',
    'has', 'have', 'had', 'will', 'would', 'could', 'should', 'can', 'may', 'might', 'focus',
    'focuses', 'focused', 'prioritizes', 'expert', 'lead', 'chief', 'head', 'partner', 'officer',
    'senior', 'global', 'director', 'manager', 'vp', 'agent', 'custom', 'dr', 'mr', 'mrs', 'ms', 'prof'
  ]);

  const rawNameTokens = agent.name
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !['dr', 'mr', 'mrs', 'ms', 'prof', 'vp'].includes(w));

  const rawRoleTokens = agent.role
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/[\s,/&-]+/)
    .filter(w => w.length >= 2 && !stopWords.has(w));

  const descWords = (agent.description || '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 4 && !stopWords.has(w));

  const fileWords = (agent.contextFiles || [])
    .flatMap(f => `${f.name} ${f.metadata?.summary || ''}`.toLowerCase().replace(/[^\w\s-]/g, ' ').split(/\s+/))
    .filter(w => w.length >= 4 && !stopWords.has(w));

  return {
    nameTokens: Array.from(new Set(rawNameTokens)),
    roleTokens: Array.from(new Set(rawRoleTokens)),
    domainTokens: Array.from(new Set([...rawRoleTokens, ...descWords, ...fileWords])),
  };
}

/**
 * Scores how relevant an active AI participant (standard or non-standard) is to the current conversation,
 * shared materials, and user/colleague inquiries.
 */
function scoreAgentRelevance(
  text: string,
  agent: Agent,
  sharedFiles: GeneratedFile[] = [],
  recentHistory: Message[] = []
): number {
  const { nameTokens, roleTokens, domainTokens } = getAgentNameAndRoleTokens(agent);
  const lowerText = (text || '').toLowerCase();
  const lastMsg = recentHistory[recentHistory.length - 1];
  const prevAgentMsg = [...recentHistory].reverse().find(m => m.agentId !== 'user' && m.agentId !== 'system');

  let score = 0;

  // 1. Direct name or role match in the latest prompt/message
  for (const nt of nameTokens) {
    if (new RegExp(`\\b${nt}\\b`, 'i').test(lowerText)) {
      score += 50;
    }
  }
  for (const rt of roleTokens) {
    if (new RegExp(`\\b${rt}\\b`, 'i').test(lowerText)) {
      score += 35;
    }
  }

  // 2. Domain expertise & description keyword match against the user prompt
  for (const dt of domainTokens) {
    if (dt.length >= 3 && new RegExp(`\\b${dt}`, 'i').test(lowerText)) {
      score += 12;
    }
  }

  // 3. Check if a colleague just addressed or asked a question to this agent in the previous turn
  if (prevAgentMsg && prevAgentMsg.agentId !== agent.id) {
    const prevLower = prevAgentMsg.text.toLowerCase();
    for (const nt of nameTokens) {
      if (new RegExp(`\\b${nt}\\b`, 'i').test(prevLower)) {
        score += 30;
      }
    }
    for (const rt of roleTokens) {
      if (new RegExp(`\\b${rt}\\b`, 'i').test(prevLower)) {
        score += 18;
      }
    }
  }

  // 4. Relevance to shared materials (Boardroom Knowledge Base files)
  if (sharedFiles.length > 0) {
    const sharedText = sharedFiles
      .map(f => `${f.name} ${f.metadata?.summary || ''} ${f.content.slice(0, 1500)}`)
      .join(' ')
      .toLowerCase();
    let fileMatches = 0;
    for (const dt of domainTokens) {
      if (dt.length >= 4 && sharedText.includes(dt)) {
        fileMatches++;
      }
    }
    score += Math.min(25, fileMatches * 5);
  }

  // 5. Ensure non-standard / newly added participants who haven't spoken yet get a boost so they actively participate
  const hasSpokenRecently = recentHistory.slice(-6).some(m => m.agentId === agent.id);
  if (!hasSpokenRecently) {
    score += 10;
  }

  return score;
}

/**
 * Detects if the host explicitly addressed/called on one or more agents
 * via name, role keywords, @mentions, or high domain relevance (for both standard and non-standard AI participants),
 * and orders remaining active agents by relevance.
 */
function detectCalledAgents(
  text: string,
  arenaAgents: Agent[],
  sharedFiles: GeneratedFile[] = [],
  recentHistory: Message[] = []
): { called: Agent[]; remaining: Agent[] } {
  const activeUnmuted = arenaAgents.filter(a => !a.isMuted);
  if (!text || activeUnmuted.length === 0) {
    return { called: [], remaining: [...activeUnmuted] };
  }
  const clean = text.toLowerCase();

  // 1. Explicit @ mentions (e.g. @sarah, @beppo, @simone, @linus, @mia, @elena, @legal, @custom)
  const atMentioned = activeUnmuted.filter(agent => {
    const { nameTokens, roleTokens } = getAgentNameAndRoleTokens(agent);
    const idSlug = agent.id.toLowerCase();
    if (clean.includes(`@${idSlug}`)) return true;
    if (nameTokens.some(t => clean.includes(`@${t}`))) return true;
    if (roleTokens.some(t => clean.includes(`@${t}`))) return true;
    return false;
  });

  if (atMentioned.length > 0) {
    const remaining = activeUnmuted
      .filter(a => !atMentioned.some(m => m.id === a.id))
      .sort((a, b) => scoreAgentRelevance(text, b, sharedFiles, recentHistory) - scoreAgentRelevance(text, a, sharedFiles, recentHistory));
    return { called: atMentioned, remaining };
  }

  // 2. Natural name or role address (works identically for standard and custom/non-standard AI participants)
  const nameOrRoleMatched = activeUnmuted.filter(agent => {
    const { nameTokens, roleTokens } = getAgentNameAndRoleTokens(agent);
    if (nameTokens.some(nt => new RegExp(`\\b${nt}\\b`, 'i').test(clean))) {
      return true;
    }
    if (roleTokens.some(rt => new RegExp(`\\b${rt}\\b`, 'i').test(clean))) {
      return true;
    }
    return false;
  });

  const groupKeywords = ['everyone', 'team', 'conclave', 'all of you', 'anybody', 'somebody', 'all', 'board'];
  const isGroupAddress = groupKeywords.some(k => new RegExp(`\\b${k}\\b`, 'i').test(clean));

  if (nameOrRoleMatched.length > 0 && !isGroupAddress) {
    const remaining = activeUnmuted
      .filter(a => !nameOrRoleMatched.some(m => m.id === a.id))
      .sort((a, b) => scoreAgentRelevance(text, b, sharedFiles, recentHistory) - scoreAgentRelevance(text, a, sharedFiles, recentHistory));
    return { called: nameOrRoleMatched, remaining };
  }

  // 3. Even when no single name is called out, sort all active unmuted participants by relevance to the topic/shared materials
  // so relevant non-standard or standard specialists lead the discussion naturally.
  const sortedByRelevance = [...activeUnmuted].sort(
    (a, b) => scoreAgentRelevance(text, b, sharedFiles, recentHistory) - scoreAgentRelevance(text, a, sharedFiles, recentHistory)
  );

  return { called: [], remaining: sortedByRelevance };
}

/**
 * Splits text into complete, grammatically whole sentences, strictly grouping
 * complete sentences into responses under maxWords (default: 50 words).
 * 
 * Rules:
 * 1. NEVER truncate or split a sentence mid-sentence. Every returned response is
 *    100% complete, fully articulated, and ends with proper punctuation (. ! ?).
 * 2. Protects numbers with decimals ($1.5M, 3.5%, 4.2) and common abbreviations
 *    (e.g., i.e., vs., etc., Dr., Mr., Ms., Inc., Corp., Q1, Q2, Q3, Q4)
 *    so their periods do not trigger premature sentence splits.
 * 3. Assembles sentences into responses keeping each response under ~50 words.
 * 4. If an agent has more to say (>50 words), splits into multiple clean, full-sentence
 *    responses (allowing either waiting for colleagues or sequential multi-response delivery).
 */
function splitIntoCompleteResponses(text: string, maxWords = 50): string[] {
  if (!text || !text.trim()) return ['I agree with this direction.'];

  let cleaned = text.trim();

  // Strip code blocks or brackets that shouldn't be read
  cleaned = cleaned.replace(/```[\s\S]*?```/g, '').trim();
  if (!cleaned) return ['I agree with this direction.'];

  // Protect periods in decimals (e.g. 1.5, $2.4B, 3.8%)
  cleaned = cleaned.replace(/(\d+)\.(\d+)/g, '$1__DOT__$2');

  // Protect periods in common business abbreviations
  const abbrRegex = /\b(e\.g|i\.e|vs|etc|mr|mrs|ms|dr|prof|inc|corp|ltd|co|dept|approx|no|q1|q2|q3|q4|u\.s|u\.k)\./gi;
  cleaned = cleaned.replace(abbrRegex, (match) => match.replace(/\./g, '__DOT__'));

  // Split into sentences on true sentence terminators followed by whitespace or line end
  const rawParts = cleaned.split(/([.!?]+(?:\s+|\n+|$))/);
  const rawSentences: string[] = [];
  
  for (let i = 0; i < rawParts.length; i += 2) {
    const textPart = rawParts[i] || '';
    const punctPart = rawParts[i + 1] || '';
    const combined = (textPart + punctPart).trim();
    if (combined) {
      // Restore protected dots
      const restored = combined.replace(/__DOT__/g, '.');
      rawSentences.push(restored);
    }
  }

  // Ensure each sentence is well-formed and ends with terminal punctuation
  const validSentences: string[] = [];
  for (const s of rawSentences) {
    let t = s.trim();
    if (!t) continue;
    if (!/[.!?]$/.test(t)) {
      t += '.';
    }
    validSentences.push(t);
  }

  if (validSentences.length === 0) {
    return [cleaned.replace(/__DOT__/g, '.')];
  }

  // Group sentences into responses under maxWords without ever chopping mid-sentence
  const responses: string[] = [];
  let currentGroup: string[] = [];
  let currentWordCount = 0;

  for (const sentence of validSentences) {
    const wordsInSentence = sentence.split(/\s+/).filter(Boolean).length;
    if (wordsInSentence === 0) continue;

    if (currentGroup.length === 0) {
      currentGroup.push(sentence);
      currentWordCount = wordsInSentence;
      // If a single sentence is already quite long (>= 42 words), let it be its own complete response
      if (currentWordCount >= 42) {
        responses.push(currentGroup.join(' '));
        currentGroup = [];
        currentWordCount = 0;
      }
    } else if (currentWordCount + wordsInSentence <= maxWords) {
      currentGroup.push(sentence);
      currentWordCount += wordsInSentence;
    } else {
      responses.push(currentGroup.join(' '));
      currentGroup = [sentence];
      currentWordCount = wordsInSentence;
    }
  }

  if (currentGroup.length > 0) {
    responses.push(currentGroup.join(' '));
  }

  return responses.length > 0 ? responses : [validSentences.join(' ')];
}

const CUSTOM_AGENTS_STORAGE_KEY = 'conclave_custom_agents';
const ROSTER_OVERRIDES_STORAGE_KEY = 'conclave_roster_overrides';
const ARENA_AGENT_IDS_STORAGE_KEY = 'conclave_arena_agent_ids';

function isCustomAgent(agent: Pick<Agent, 'id' | 'isCustom'>): boolean {
  return Boolean(agent.isCustom || agent.id.startsWith('custom-'));
}

function persistRosterAgentsToStorage(agents: Agent[]): void {
  const customOnly = agents
    .filter(a => isCustomAgent(a))
    .map(({ icon, ...rest }) => ({ ...rest, isCustom: true }));

  const standardOverrides = agents
    .filter(a => !isCustomAgent(a))
    .map(({ icon, contextFiles, ...rest }) => rest);

  try {
    localStorage.setItem(ROSTER_OVERRIDES_STORAGE_KEY, JSON.stringify(standardOverrides));
  } catch (e) {}

  try {
    localStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(customOnly));
    return;
  } catch (quotaErr) {
    // Fallback 1: Trim oversized contextFiles content so the created agent persona never fails to persist
    try {
      const trimmedCustom = customOnly.map(agent => ({
        ...agent,
        contextFiles: (agent.contextFiles || []).map(f => ({
          ...f,
          content: f.content ? f.content.slice(0, 20000) : '',
        })),
      }));
      localStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(trimmedCustom));
      return;
    } catch (e2) {
      // Fallback 2: Free transient message cache if needed and store compact contextFiles
      try {
        localStorage.removeItem('conclave_messages');
        const compactCustom = customOnly.map(agent => ({
          ...agent,
          contextFiles: (agent.contextFiles || []).map(f => ({
            ...f,
            content: f.content ? f.content.slice(0, 4000) : '',
          })),
        }));
        localStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(compactCustom));
      } catch (e3) {
        console.error('Failed to persist custom agents to localStorage:', e3);
      }
    }
  }
}

function persistArenaAgentIdsToStorage(arenaAgents: Agent[]): void {
  try {
    const ids = arenaAgents.map(a => a.id);
    localStorage.setItem(ARENA_AGENT_IDS_STORAGE_KEY, JSON.stringify(ids));
  } catch (e) {}
}

function loadInitialRosterAgents(): Agent[] {
  let base = ensureUniqueAvatars(INITIAL_AGENTS);

  try {
    const savedOverrides = localStorage.getItem(ROSTER_OVERRIDES_STORAGE_KEY);
    if (savedOverrides) {
      const parsedOverrides = JSON.parse(savedOverrides);
      if (Array.isArray(parsedOverrides)) {
        base = base.map(stdAgent => {
          const override = parsedOverrides.find((o: any) => o && o.id === stdAgent.id);
          if (!override) return stdAgent;
          return {
            ...stdAgent,
            ...override,
            icon: stdAgent.icon || Bot,
          };
        });
      }
    }
  } catch (e) {}

  try {
    const savedCustom = localStorage.getItem(CUSTOM_AGENTS_STORAGE_KEY);
    if (savedCustom) {
      const parsed = JSON.parse(savedCustom);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const rehydrated: Agent[] = parsed
          .filter((ca: any) => ca && ca.id && ca.name)
          .map((ca: any) => ({
            ...ca,
            icon: Bot,
            isCustom: true,
          }));
        const combined = [...base];
        for (const ca of rehydrated) {
          const existingIdx = combined.findIndex(a => a.id === ca.id);
          if (existingIdx >= 0) {
            combined[existingIdx] = ca;
          } else {
            combined.push(ca);
          }
        }
        return ensureUniqueAvatars(combined);
      }
    }
  } catch (e) {}

  return ensureUniqueAvatars(base);
}

export default function App() {
  const [availableAgents, setAvailableAgents] = useState<Agent[]>(() => loadInitialRosterAgents());

  const [arenaAgents, setArenaAgents] = useState<Agent[]>(() => {
    const allRoster = loadInitialRosterAgents();
    try {
      const savedArenaIds = localStorage.getItem(ARENA_AGENT_IDS_STORAGE_KEY);
      if (savedArenaIds) {
        const parsedIds = JSON.parse(savedArenaIds);
        if (Array.isArray(parsedIds)) {
          const matched = parsedIds
            .map((id: string) => allRoster.find(a => a.id === id))
            .filter((a): a is Agent => Boolean(a));
          if (matched.length > 0 || parsedIds.length === 0) {
            return matched;
          }
        }
      }
    } catch (e) {}
    const defaultStandard = allRoster.filter(a => !isCustomAgent(a)).slice(0, 3);
    const customCreated = allRoster.filter(a => isCustomAgent(a));
    return [...defaultStandard, ...customCreated];
  });
  
  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('conclave_messages');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp) }));
        }
      } catch (e) {}
    }
    const defaultRoundId = 'round-init';
    const baseTime = Date.now() - 1000 * 60 * 3;
    return [
      {
        id: 'init-agenda',
        agentId: 'user',
        agentName: 'You (Agenda Host)',
        text: 'Quarterly Strategy & Expansion: Review international scaling, enterprise velocity, and operational efficiency.',
        timestamp: new Date(baseTime),
      },
      {
        id: 'init-sarah',
        agentId: 'sales-expert',
        agentName: 'Sarah (Sales VP)',
        text: 'Looking at our Q3 expansion pipeline, enterprise velocity is up 34% in North America, but European conversion has stalled due to local data residency concerns. If we don’t resolve sovereign cloud infrastructure this quarter, we will miss our EU ARR targets.',
        timestamp: new Date(baseTime + 1000 * 20),
        roundId: defaultRoundId,
        sequenceIndex: 1,
        respondingTo: 'You (Agenda Host)',
      },
      {
        id: 'init-beppo',
        agentId: 'tholons-agent',
        agentName: 'Beppo (BPO & Ops)',
        text: 'Sarah is spot-on regarding the regional bottlenecks. From our operational audits across Manila and Krakow, staffing local compliance teams took twice as long because of fragmented supplier contracts. We need consolidated vendor pooling immediately.',
        timestamp: new Date(baseTime + 1000 * 45),
        roundId: defaultRoundId,
        sequenceIndex: 2,
        respondingTo: 'Sarah (Sales VP)',
      },
      {
        id: 'init-simone',
        agentId: 'deloitte-si',
        agentName: 'Simone (SI Partner)',
        text: 'Building on Beppo’s contractor audit and Sarah’s data compliance point: a federated systems integration framework solves this in 60 days. We can deploy pre-cleared GDPR data pipelines so sales isn’t blocked while operations standardizes tier-2 vendors.',
        timestamp: new Date(baseTime + 1000 * 70),
        roundId: defaultRoundId,
        sequenceIndex: 3,
        respondingTo: 'Beppo (BPO & Ops)',
      },
    ];
  });
  
  const [files, setFiles] = useState<GeneratedFile[]>(() => {
    const saved = localStorage.getItem('conclave_files');
    if (saved) {
      try {
        return JSON.parse(saved).map((f: any) => ({ ...f, createdAt: new Date(f.createdAt) }));
      } catch (e) {}
    }
    return [];
  });

  const [task, setTask] = useState('Quarterly Strategy & Expansion: Review international scaling and operational efficiency.');
  const [userInput, setUserInput] = useState('');
  const [collaborationMode, setCollaborationMode] = useState<CollaborationMode>('sequential');
  const [meetingViewMode, setMeetingViewMode] = useState<MeetingViewMode>('gallery');
  const [splitThoughtStrategy, setSplitThoughtStrategy] = useState<'wait-for-others' | 'multi-response'>('wait-for-others');
  
  // Meeting & Voice states
  const [isDiscussing, setIsDiscussing] = useState(false);
  const isDiscussingRef = useRef(false);
  const [speakingAgentId, setSpeakingAgentId] = useState<string | null>(null);
  const [thinkingAgentId, setThinkingAgentId] = useState<string | null>(null);
  const [waitingForHostAgentId, setWaitingForHostAgentId] = useState<string | null>(null);
  const [speechEngine, setSpeechEngine] = useState<'cloud' | 'browser'>(() => {
    const p = getSpeechEnginePreference();
    return p === 'cloud' ? 'cloud' : 'browser';
  });
  const [hasApiKey, setHasApiKey] = useState(true);
  const [manualApiKey, setManualApiKey] = useState(() => localStorage.getItem('arena_manual_api_key') || '');
  const [isApiKeyModalOpen, setIsApiKeyModalOpen] = useState(false);
  const [quotaExceededError, setQuotaExceededError] = useState<string | null>(null);

  const handleSaveApiKey = useCallback((newKey: string) => {
    setManualApiKey(newKey);
    if (newKey) {
      localStorage.setItem('arena_manual_api_key', newKey);
      setHasApiKey(true);
      setQuotaExceededError(null);
    } else {
      localStorage.removeItem('arena_manual_api_key');
    }
  }, []);

  // Zoom Meeting Audio & Video Controls
  const [isMuted, setIsMuted] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [raisedHands, setRaisedHands] = useState<RaisedHandInfo[]>([]);
  const raisedHandsRef = useRef<RaisedHandInfo[]>([]);
  raisedHandsRef.current = raisedHands;
  const [showCaptions, setShowCaptions] = useState(true);
  const [autoListen, setAutoListen] = useState(false);
  const [useTTS, setUseTTS] = useState(true);
  const [userAudioLevel, setUserAudioLevel] = useState(0);
  const [speakerAudioLevel, setSpeakerAudioLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [captionData, setCaptionData] = useState<{ speaker: string; text: string } | null>(null);
  const [isGeneratingMinutes, setIsGeneratingMinutes] = useState(false);

  // Push-to-Talk and Agent Personality Tuning state
  const [isPushToTalkActive, setIsPushToTalkActive] = useState(false);
  const isPushToTalkActiveRef = useRef(false);
  const [isPersonalityModalOpen, setIsPersonalityModalOpen] = useState(false);
  const [personalityModalAgentId, setPersonalityModalAgentId] = useState<string>('');

  const handleOpenPersonalityModal = useCallback((agentId?: string) => {
    const targetId = agentId || arenaAgents[0]?.id || availableAgents[0]?.id;
    if (targetId) {
      setPersonalityModalAgentId(targetId);
      setIsPersonalityModalOpen(true);
    }
  }, [arenaAgents, availableAgents]);

  // Features
  const [useSearch, setUseSearch] = useState(false);
  const [useThinking, setUseThinking] = useState(false);
  const [showChatDrawer, setShowChatDrawer] = useState(true);
  const [hoveredSequenceId, setHoveredSequenceId] = useState<string | null>(null);
  const [meetingPhase, setMeetingPhase] = useState<MeetingPhase>('kickoff');
  const [hostName, setHostName] = useState('Frank');
  const [floorStatus, setFloorStatus] = useState<{
    status: 'speaking' | 'holding';
    remaining?: number;
    total?: number;
    isQuestion?: boolean;
    text: string;
  } | null>(null);

  // Compute connected debate sequence thread lines and flow metadata
  const debateFlowMap = useMemo(() => computeDebateFlowMap(messages), [messages]);

  // Recognition engine ref
  const listenerRef = useRef<MeetingListener | null>(null);

  // Modals & inputs
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentRole, setNewAgentRole] = useState('');
  const [newAgentDesc, setNewAgentDesc] = useState('');
  const [newAgentVoice, setNewAgentVoice] = useState('Kore');
  const [newAgentFiles, setNewAgentFiles] = useState<{ 
    name: string; 
    content: string; 
    fileType?: string; 
    size?: number; 
    metadata?: any; 
  }[]>([]);
  const [newAgentMood, setNewAgentMood] = useState<AgentMood>(DEFAULT_MOOD);
  
  // File management states
  const [selectedFileForPreview, setSelectedFileForPreview] = useState<GeneratedFile | null>(null);
  const [isUploadingGlobalFiles, setIsUploadingGlobalFiles] = useState(false);
  const [isUploadingAgentFiles, setIsUploadingAgentFiles] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [isDraggingFileOverStage, setIsDraggingFileOverStage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const globalFileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const messagesRef = useRef<Message[]>(messages);
  messagesRef.current = messages;

  // Live synchronized refs so voice callbacks and async loops NEVER read stale closures
  const arenaAgentsRef = useRef<Agent[]>(arenaAgents);
  arenaAgentsRef.current = arenaAgents;

  const availableAgentsRef = useRef<Agent[]>(availableAgents);
  availableAgentsRef.current = availableAgents;

  const filesRef = useRef<GeneratedFile[]>(files);
  filesRef.current = files;

  const taskRef = useRef<string>(task);
  taskRef.current = task;

  const useTTSRef = useRef<boolean>(useTTS);
  useTTSRef.current = useTTS;

  const speechEngineRef = useRef<'cloud' | 'browser'>(speechEngine);
  speechEngineRef.current = speechEngine;

  const manualApiKeyRef = useRef<string>(manualApiKey);
  manualApiKeyRef.current = manualApiKey;

  const useSearchRef = useRef<boolean>(useSearch);
  useSearchRef.current = useSearch;

  const useThinkingRef = useRef<boolean>(useThinking);
  useThinkingRef.current = useThinking;

  const splitThoughtStrategyRef = useRef<'wait-for-others' | 'multi-response'>(splitThoughtStrategy);
  splitThoughtStrategyRef.current = splitThoughtStrategy;

  const hostNameRef = useRef<string>(hostName);
  hostNameRef.current = hostName;

  const startDiscussionRef = useRef<(startingMessages?: Message[], specificAgents?: Agent[]) => Promise<void>>(async () => {});

  // Helper checks for whether an agent is still on the active call and whether they are unmuted
  const isAgentInActiveCall = useCallback((agentId: string): boolean => {
    return arenaAgentsRef.current.some(a => a.id === agentId);
  }, []);

  const isAgentUnmutedInActiveCall = useCallback((agentId: string): boolean => {
    return arenaAgentsRef.current.some(a => a.id === agentId && !a.isMuted);
  }, []);

  // Derived AI mute metrics for the active call
  const mutedAiCount = useMemo(() => arenaAgents.filter(a => a.isMuted).length, [arenaAgents]);
  const areAllAiMuted = useMemo(() => arenaAgents.length > 0 && arenaAgents.every(a => a.isMuted), [arenaAgents]);

  // Persist custom agents and roster edits to localStorage
  useEffect(() => {
    persistRosterAgentsToStorage(availableAgents);
  }, [availableAgents]);

  // Persist active call agent IDs to localStorage
  useEffect(() => {
    persistArenaAgentIdsToStorage(arenaAgents);
  }, [arenaAgents]);

  // Initialize Speech Recognition Listener & connect anti-echo speech synchronization
  useEffect(() => {
    listenerRef.current = new MeetingListener();

    // Subscribe to agent speech playback to gate mic input and cancel acoustic feedback
    const unsubscribe = subscribeSpeechState((isSpeaking, spokenText) => {
      if (listenerRef.current) {
        listenerRef.current.setAgentSpeaking(isSpeaking, spokenText);
      }
      if (isSpeaking) {
        setUserAudioLevel(0);
        setIsUserSpeaking(false);
      }
    });

    return () => {
      unsubscribe();
      listenerRef.current?.stop();
      stopAllSpeech();
    };
  }, []);

  // Save persistence (wrapped in try/catch so large transcripts/files never crash or block custom agent storage)
  useEffect(() => {
    try {
      localStorage.setItem('conclave_messages', JSON.stringify(messages));
    } catch (e) {}
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem('conclave_files', JSON.stringify(files));
    } catch (e) {}
  }, [files]);

  // Check backend API Key status
  useEffect(() => {
    const checkKey = async () => {
      try {
        const response = await fetch('/api/config');
        const data = await response.json();
        const localKey = localStorage.getItem('arena_manual_api_key');
        setHasApiKey(data.hasKey || (!!localKey && localKey.length > 10));
      } catch (e) {
        console.error("Failed to check server config", e);
      }
    };
    checkKey();
  }, []);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, speakingAgentId, thinkingAgentId]);

  // Immediately cut off any ongoing agent speech and wipe the response backlog clean
  const interruptAndClearBacklog = useCallback(() => {
    // 1. Immediately cut all audio speech output
    stopAllSpeech();
    // 2. Abort ongoing multi-agent discussion loop immediately
    isDiscussingRef.current = false;
    setIsDiscussing(false);
    // 3. Clear speaking, thinking, hand-raising, and subtitle visual states
    setSpeakingAgentId(null);
    setThinkingAgentId(null);
    setRaisedHands([]);
    setCaptionData(null);
    setSpeakerAudioLevel(0);
    listenerRef.current?.setAgentSpeaking(false);
  }, []);

  // Handle incoming speech from User with strict acoustic echo suppression
  const handleUserFinalSpeech = useCallback((text: string, _isQuestion: boolean = false) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    
    // ANTI-ECHO GUARD: Discard if MeetingListener identified this as acoustic echo
    if (listenerRef.current?.isAcousticEcho(trimmed)) {
      console.log('[Anti-Echo] Filtered out speaker audio captured by microphone:', trimmed);
      return;
    }

    // Secondary Anti-Echo verification: Check against recent agent utterances and recent messages
    const trimmedClean = trimmed.toLowerCase().replace(/[^\w\s]/g, ' ').trim();
    const candidateWords = trimmedClean.split(/\s+/).filter(w => w.length > 2);

    const recentUtterances = getRecentAgentUtterances();
    const isRecentUtteranceEcho = recentUtterances.some(utt => {
      const uttClean = utt.toLowerCase().replace(/[^\w\s]/g, ' ').trim();
      if (trimmedClean.length > 4 && (uttClean.includes(trimmedClean) || trimmedClean.includes(uttClean))) {
        return true;
      }
      if (candidateWords.length >= 2) {
        const uttWords = new Set(uttClean.split(/\s+/).filter(w => w.length > 2));
        const matched = candidateWords.filter(w => uttWords.has(w)).length;
        if (matched / candidateWords.length >= 0.45) return true;
      }
      return false;
    });

    if (isRecentUtteranceEcho) {
      console.log('[Anti-Echo] Discarded echoed agent phrase from microphone:', trimmed);
      return;
    }

    const recentAgentMsgs = messagesRef.current.slice(-6);
    const isMessageEcho = recentAgentMsgs.some(msg => {
      if (msg.agentId === 'user' || msg.agentId === 'system') return false;
      const msgClean = msg.text.toLowerCase().replace(/[^\w\s]/g, ' ').trim();
      if (trimmedClean.length > 5 && (msgClean.includes(trimmedClean) || trimmedClean.includes(msgClean))) {
        return true;
      }
      if (candidateWords.length >= 2) {
        const msgWords = new Set(msgClean.split(/\s+/).filter(w => w.length > 2));
        const matched = candidateWords.filter(w => msgWords.has(w)).length;
        if (matched / candidateWords.length >= 0.45) return true;
      }
      return false;
    });

    if (isMessageEcho) {
      console.log('[Anti-Echo] Discarded echoed agent message from microphone:', trimmed);
      return;
    }

    // Legitimate user speech - interrupt any current AI speech and clear backlog
    interruptAndClearBacklog();
    setIsUserSpeaking(false);
    setLiveTranscript('');
    setFloorStatus(null);

    const newUserMsg: Message = {
      id: Date.now().toString(),
      agentId: 'user',
      agentName: `${hostNameRef.current} (Host)`,
      text: trimmed,
      timestamp: new Date()
    };

    const updated = [...messagesRef.current, newUserMsg];
    messagesRef.current = updated;
    setMessages(updated);
    // Trigger agent responses using live ref so newly added/non-standard agents and shared files are always included
    startDiscussionRef.current(updated);
  }, [interruptAndClearBacklog]);

  // Helper to start microphone listening with attentive floor management
  const startListening = async () => {
    if (listenerRef.current) {
      setIsUserSpeaking(false);
      await listenerRef.current.start(
        // onSpeech: update transcript live; do NOT prematurely auto-submit on partial browser isFinal
        (transcript, _isFinal) => {
          interruptAndClearBacklog();
          setLiveTranscript(transcript);
          setIsUserSpeaking(true);
          setCaptionData({ speaker: `${hostName} (Host)`, text: transcript });
        },
        // onSilenceTimeout: only called when either question (1.2s) or statement (5.0s) silence is reached
        (silenceText, isQuestion) => {
          handleUserFinalSpeech(silenceText, isQuestion);
        },
        // onAudioLevel
        (level) => {
          setUserAudioLevel(level);
          if (level > 0.08) {
            setIsUserSpeaking(true);
          }
        },
        // onUserBeganSpeaking: instant cutoff when speech starts
        () => {
          interruptAndClearBacklog();
          setIsUserSpeaking(true);
          setFloorStatus({
            status: 'speaking',
            text: `Host (${hostName}) speaking — agents listening attentively...`
          });
        },
        // onSilenceCountdown: floor countdown updates
        (remainingSec, totalSec, isQuestion) => {
          if (remainingSec > 0) {
            setFloorStatus({
              status: 'holding',
              remaining: remainingSec,
              total: totalSec,
              isQuestion,
              text: isQuestion
                ? `Question asked — team answering in ${remainingSec.toFixed(1)}s...`
                : `Listening attentively to ${hostName} (Holding floor: ${remainingSec.toFixed(1)}s remaining)...`
            });
          } else {
            setFloorStatus(null);
          }
        }
      );
    }
  };

  // Helper to stop microphone listening and flush remaining buffer
  const stopListening = () => {
    if (listenerRef.current) {
      const remaining = listenerRef.current.stop();
      if (remaining.trim()) {
        const isQ = isQuestionUtterance(remaining);
        handleUserFinalSpeech(remaining, isQ);
      }
    }
    setIsUserSpeaking(false);
    setUserAudioLevel(0);
    setLiveTranscript('');
    setFloorStatus(null);
    if (captionData?.speaker?.includes('Host') || captionData?.speaker === 'You') {
      setCaptionData(null);
    }
  };

  // Push-to-Talk (Hold Spacebar or hold PTT button)
  const startPushToTalk = useCallback(async () => {
    if (isPushToTalkActiveRef.current) return;
    isPushToTalkActiveRef.current = true;
    setIsPushToTalkActive(true);

    // Stop ongoing agent speech and clear backlog immediately so user speaks uninterrupted
    interruptAndClearBacklog();

    setIsMuted(false);
    await startListening();
  }, [interruptAndClearBacklog]);

  const stopPushToTalk = useCallback(() => {
    if (!isPushToTalkActiveRef.current) return;
    isPushToTalkActiveRef.current = false;
    setIsPushToTalkActive(false);
    setIsMuted(true);
    stopListening();
  }, [captionData]);

  // Start / Stop Microphone listening toggle
  const toggleMute = async () => {
    const newMuteState = !isMuted;
    setIsMuted(newMuteState);

    if (!newMuteState) {
      await startListening();
    } else {
      stopListening();
    }
  };

  // Toggle Auto-Listen hands-free mode
  const toggleAutoListen = () => {
    const next = !autoListen;
    setAutoListen(next);
    if (next && isMuted) {
      toggleMute();
    }
  };

  // Keyboard shortcut: Spacebar Push-to-Talk (Hold Spacebar to speak, release to send)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable)) {
        return;
      }

      if (e.code === 'Enter') {
        if (listenerRef.current && floorStatus) {
          e.preventDefault();
          listenerRef.current.flushNow();
          return;
        }
      }

      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        startPushToTalk();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable)) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        stopPushToTalk();
      }
    };

    const handleWindowBlur = () => {
      if (isPushToTalkActiveRef.current) {
        stopPushToTalk();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [startPushToTalk, stopPushToTalk]);

  const handleSelectKey = async () => {
    if (window.aistudio) {
      try {
        await window.aistudio.openSelectKey();
        window.location.reload();
      } catch (error) {
        console.error("Failed to open key selector", error);
      }
    }
  };

  // Process and add files to boardroom knowledge base
  const handleProcessAndAddFiles = async (fileList: File[]) => {
    if (fileList.length === 0) return;
    setIsUploadingGlobalFiles(true);
    setUploadProgressText(`Analyzing ${fileList.length} document${fileList.length > 1 ? 's' : ''}...`);

    try {
      const parsedFiles = await parseMultipleFiles(
        fileList, 
        'User', 
        (completed, total) => {
          setUploadProgressText(`Analyzing document ${completed} of ${total}...`);
        }
      );

      if (parsedFiles.length > 0) {
        const updatedFiles = [...parsedFiles, ...filesRef.current];
        filesRef.current = updatedFiles;
        setFiles(updatedFiles);

        // Announce in meeting dialogue so all agents (standard and non-standard) are actively informed
        const summaries = parsedFiles.map(f => {
          const detail = f.metadata?.summary || f.fileType?.toUpperCase() || 'Document';
          return `"${f.name}" (${detail})`;
        }).join(', ');

        const sysMsg: Message = {
          id: Date.now().toString() + Math.random().toString(),
          agentId: 'system',
          agentName: 'Knowledge System',
          text: `📁 New document${parsedFiles.length > 1 ? 's' : ''} uploaded to Boardroom Knowledge Base: ${summaries}. All active call participants (${arenaAgentsRef.current.map(a => a.name).join(', ') || 'none'}) now have immediate access to analyze and cite these contents.`,
          timestamp: new Date()
        };

        const updatedMsgs = [...messagesRef.current, sysMsg];
        messagesRef.current = updatedMsgs;
        setMessages(updatedMsgs);
      }
    } catch (error) {
      console.error("Failed to process uploaded files:", error);
    } finally {
      setIsUploadingGlobalFiles(false);
      setUploadProgressText('');
    }
  };

  const handleGlobalFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []) as File[];
    if (selectedFiles.length === 0) return;
    handleProcessAndAddFiles(selectedFiles);
    if (globalFileInputRef.current) {
      globalFileInputRef.current.value = '';
    }
  };

  const handleAnalyzeFileWithBoard = (file: GeneratedFile) => {
    const prompt = `Please review and critically analyze the uploaded document "${file.name}". Examine its key points, findings, or metrics, and provide your strategic perspective.`;
    setTask(prompt);
    taskRef.current = prompt;

    interruptAndClearBacklog();

    const userMsg: Message = {
      id: Date.now().toString(),
      agentId: 'user',
      agentName: `${hostNameRef.current} (Host)`,
      text: prompt,
      timestamp: new Date()
    };

    const updatedMessages = [...messagesRef.current, userMsg];
    messagesRef.current = updatedMessages;
    setMessages(updatedMessages);

    if (arenaAgentsRef.current.some(a => !a.isMuted)) {
      startDiscussionRef.current(updatedMessages);
    }
  };

  const handleDeleteFile = (id: string) => {
    setFiles(prev => {
      const next = prev.filter(f => f.id !== id);
      filesRef.current = next;
      return next;
    });
  };

  const handleDownloadFile = (file: GeneratedFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name.endsWith('.md') || file.name.endsWith('.txt') ? file.name : `${file.name}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Drag & drop into Conclave
  const handleDragStart = (e: React.DragEvent, agentId: string) => {
    e.dataTransfer.setData('agentId', agentId);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
      setIsDraggingFileOverStage(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFileOverStage(false);
  };

  const addAgentToActiveCall = useCallback((agent: Agent) => {
    setArenaAgents(prev => {
      if (prev.some(a => a.id === agent.id)) return prev;
      const unmutedAgent = { ...agent, isMuted: false };
      const next = [...prev, unmutedAgent];
      arenaAgentsRef.current = next;
      return next;
    });
    setAvailableAgents(prev =>
      prev.map(a => (a.id === agent.id ? { ...a, isMuted: false } : a))
    );
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFileOverStage(false);

    // Check if files were dropped
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFiles = Array.from(e.dataTransfer.files) as File[];
      handleProcessAndAddFiles(droppedFiles);
      return;
    }

    // Check if agent was dropped
    const agentId = e.dataTransfer.getData('agentId');
    const agent = availableAgentsRef.current.find(a => a.id === agentId);
    
    if (agent && !arenaAgentsRef.current.find(a => a.id === agentId)) {
      addAgentToActiveCall(agent);
    }
  };

  // Remove participant from the active call: immediately stops them from listening or providing any input
  const removeAgent = useCallback((id: string) => {
    const nextArena = arenaAgentsRef.current.filter(a => a.id !== id);
    arenaAgentsRef.current = nextArena;
    setArenaAgents(nextArena);

    // Remove raised hand if any
    setRaisedHands(prev => prev.filter(h => h.agentId !== id));

    // If this removed participant is currently speaking, cut off their audio immediately
    if (speakingAgentId === id) {
      stopAllSpeech();
      setSpeakingAgentId(null);
      setCaptionData(null);
      setSpeakerAudioLevel(0);
      listenerRef.current?.setAgentSpeaking(false);
    }

    if (thinkingAgentId === id) {
      setThinkingAgentId(null);
    }

    if (waitingForHostAgentId === id) {
      setWaitingForHostAgentId(null);
    }

    // If no active unmuted participants remain, stop ongoing discussion loop
    if (!nextArena.some(a => !a.isMuted)) {
      isDiscussingRef.current = false;
      setIsDiscussing(false);
    }
    persistArenaAgentIdsToStorage(nextArena);
  }, [speakingAgentId, thinkingAgentId, waitingForHostAgentId]);

  // Permanently delete a user-created agent from the Agent Roster (and from the active call if present)
  const deleteAgentFromRoster = useCallback((id: string) => {
    const nextArena = arenaAgentsRef.current.filter(a => a.id !== id);
    arenaAgentsRef.current = nextArena;
    setArenaAgents(nextArena);
    persistArenaAgentIdsToStorage(nextArena);

    const nextAvailable = availableAgentsRef.current.filter(a => a.id !== id);
    availableAgentsRef.current = nextAvailable;
    setAvailableAgents(nextAvailable);
    persistRosterAgentsToStorage(nextAvailable);

    setRaisedHands(prev => prev.filter(h => h.agentId !== id));

    if (speakingAgentId === id) {
      stopAllSpeech();
      setSpeakingAgentId(null);
      setCaptionData(null);
      setSpeakerAudioLevel(0);
      listenerRef.current?.setAgentSpeaking(false);
    }

    if (thinkingAgentId === id) {
      setThinkingAgentId(null);
    }

    if (waitingForHostAgentId === id) {
      setWaitingForHostAgentId(null);
    }

    if (!nextArena.some(a => !a.isMuted)) {
      isDiscussingRef.current = false;
      setIsDiscussing(false);
    }
  }, [speakingAgentId, thinkingAgentId, waitingForHostAgentId]);

  // Toggle mute for a single AI participant on the active call
  const toggleAgentMute = useCallback((agentId: string) => {
    const target = arenaAgentsRef.current.find(a => a.id === agentId);
    if (!target) return;
    const nextMuted = !target.isMuted;

    const nextArena = arenaAgentsRef.current.map(a =>
      a.id === agentId ? { ...a, isMuted: nextMuted } : a
    );
    arenaAgentsRef.current = nextArena;
    setArenaAgents(nextArena);

    setAvailableAgents(prev =>
      prev.map(a => (a.id === agentId ? { ...a, isMuted: nextMuted } : a))
    );

    if (nextMuted) {
      setRaisedHands(prev => prev.filter(h => h.agentId !== agentId));
      if (speakingAgentId === agentId) {
        stopAllSpeech();
        setSpeakingAgentId(null);
        setCaptionData(null);
        setSpeakerAudioLevel(0);
        listenerRef.current?.setAgentSpeaking(false);
      }
      if (thinkingAgentId === agentId) {
        setThinkingAgentId(null);
      }
      if (waitingForHostAgentId === agentId) {
        setWaitingForHostAgentId(null);
      }
      if (!nextArena.some(a => !a.isMuted)) {
        isDiscussingRef.current = false;
        setIsDiscussing(false);
      }
    }
  }, [speakingAgentId, thinkingAgentId, waitingForHostAgentId]);

  // Toggle mute for ALL AI participants on the active call
  const toggleMuteAllAi = useCallback(() => {
    if (arenaAgentsRef.current.length === 0) return;
    const currentlyAllMuted = arenaAgentsRef.current.every(a => a.isMuted);
    const nextMuted = !currentlyAllMuted;

    const nextArena = arenaAgentsRef.current.map(a => ({ ...a, isMuted: nextMuted }));
    arenaAgentsRef.current = nextArena;
    setArenaAgents(nextArena);

    const activeIds = new Set(nextArena.map(a => a.id));
    setAvailableAgents(prev =>
      prev.map(a => (activeIds.has(a.id) ? { ...a, isMuted: nextMuted } : a))
    );

    if (nextMuted) {
      stopAllSpeech();
      isDiscussingRef.current = false;
      setIsDiscussing(false);
      setSpeakingAgentId(null);
      setThinkingAgentId(null);
      setWaitingForHostAgentId(null);
      setRaisedHands([]);
      setCaptionData(null);
      setSpeakerAudioLevel(0);
      listenerRef.current?.setAgentSpeaking(false);
    }
  }, []);

  // Send typed text message
  const handleSendMessage = async () => {
    if (!userInput.trim()) return;
    
    // Stop any ongoing speech and clear backlog so active agents respond immediately to new input
    interruptAndClearBacklog();

    const newUserMsg: Message = {
      id: Date.now().toString(),
      agentId: 'user',
      agentName: `${hostNameRef.current} (Host)`,
      text: userInput.trim(),
      timestamp: new Date()
    };
    
    const newMessages = [...messagesRef.current, newUserMsg];
    messagesRef.current = newMessages;
    setMessages(newMessages);
    setUserInput('');
    
    if (arenaAgentsRef.current.some(a => !a.isMuted)) {
      startDiscussionRef.current(newMessages);
    }
  };

  // Main Meeting Discussion Engine
  const startDiscussion = async (startingMessages = messagesRef.current, specificAgents?: Agent[]) => {
    // Only active, unmuted participants on the call can listen or provide input
    const currentActiveUnmuted = arenaAgentsRef.current.filter(a => !a.isMuted);
    if (currentActiveUnmuted.length === 0) return;

    setIsDiscussing(true);
    isDiscussingRef.current = true;
    
    let currentHistory = [...startingMessages];

    // Determine targeted agents: if host called on an agent, that agent responds FIRST.
    // Other agents will raise their hands and make their points once the requested agent is finished!
    let requestedAgents: Agent[] = [];
    let otherFollowUpAgents: Agent[] = [];

    if (specificAgents && specificAgents.length > 0) {
      requestedAgents = specificAgents.filter(sa => isAgentUnmutedInActiveCall(sa.id));
      otherFollowUpAgents = currentActiveUnmuted.filter(a => !requestedAgents.some(sa => sa.id === a.id));
    } else {
      const lastUserMsg = [...startingMessages].reverse().find(m => m.agentId === 'user');
      if (lastUserMsg) {
        const { called, remaining } = detectCalledAgents(
          lastUserMsg.text,
          currentActiveUnmuted,
          filesRef.current,
          currentHistory
        );
        requestedAgents = called;
        otherFollowUpAgents = remaining;
      } else {
        requestedAgents = [];
        otherFollowUpAgents = [...currentActiveUnmuted];
      }
    }
    
    // Initial agenda/task message if empty
    const currentTask = taskRef.current;
    const currentHostName = hostNameRef.current;
    if (currentHistory.length === 0 && currentTask.trim()) {
      const taskMsg: Message = {
        id: Date.now().toString(),
        agentId: 'user',
        agentName: `${currentHostName} (Host)`,
        text: `Agenda / Meeting Topic: ${currentTask}`,
        timestamp: new Date()
      };
      currentHistory.push(taskMsg);
      messagesRef.current = currentHistory;
      setMessages(currentHistory);
    }

    const roundId = `round-${Date.now()}`;
    let seqIndex = 1;
    let lastSpeakerName: string | undefined = undefined;
    if (currentHistory.length > 0) {
      lastSpeakerName = currentHistory[currentHistory.length - 1].agentName;
    }

    const generateAgentResponse = async (
      initialAgent: Agent, 
      history: Message[],
      currentRoundId?: string,
      currentSeqIndex?: number,
      currentRespondingTo?: string
    ): Promise<{ text: string; groundingUrls?: { uri: string; title: string }[]; isError?: boolean } | null> => {
      // Verify participant is STILL in the active call and unmuted before generating
      const liveAgent = arenaAgentsRef.current.find(a => a.id === initialAgent.id);
      if (!liveAgent || liveAgent.isMuted) {
        return null;
      }

      try {
        setThinkingAgentId(liveAgent.id);
        let contextFilesContent = '';
        if (liveAgent.contextFiles && liveAgent.contextFiles.length > 0) {
          contextFilesContent = `\n\nPROPRIETARY KNOWLEDGE BASE (${liveAgent.name}'s specific documents):\n${liveAgent.contextFiles.map(f => `--- Document: ${f.name} ---\n${f.content}\n--- End of ${f.name} ---`).join('\n\n')}`;
        }

        // Always read from filesRef.current so both standard and non-standard participants have live access to all shared materials
        const uploadedFiles = filesRef.current.filter(f => f.type === 'uploaded' || f.type === 'generated' || f.content);
        let globalFilesContent = '';
        if (uploadedFiles.length > 0) {
          globalFilesContent = `\n\nBOARDROOM KNOWLEDGE BASE (SHARED MEETING MATERIALS & UPLOADED FILES):
You and all active participants on this call have full, direct access to the following shared documents uploaded or generated in this meeting (spreadsheets, slide decks, PDFs, Word docs, web pages, and memos). Read and analyze their contents carefully. Cite specific figures, slide points, sheet names, tables, and quotes from these shared materials whenever relevant or requested:
${uploadedFiles.map(f => `--- Shared Document: ${f.name} (${f.metadata?.summary || f.fileType?.toUpperCase() || 'Document'}) ---\n${f.content}\n--- End of ${f.name} ---`).join('\n\n')}`;
        }

        let moodDirectives = '';
        if (liveAgent.mood) {
          const { temperament, verbosity, riskTolerance, reasoningStyle } = liveAgent.mood;
          
          let tempStyle = '';
          if (temperament >= 70) {
            tempStyle = `AGGRESSIVE & CONFRONTATIONAL (${temperament}/100): Challenge assumptions directly and aggressively. Push back with sharp, critical friction on colleagues' ideas without sugarcoating. Call out flaws, delays, or oversights boldly.`;
          } else if (temperament <= 30) {
            tempStyle = `HIGHLY DIPLOMATIC & CONSENSUS-ORIENTED (${temperament}/100): Focus on diplomacy, empathy, and collaborative harmony. Warmly acknowledge and validate colleagues' perspectives first before tactfully suggesting improvements.`;
          } else {
            tempStyle = `BALANCED PROFESSIONAL (${temperament}/100): Constructive and candid, firm yet respectful.`;
          }

          let verbStyle = '';
          if (verbosity <= 30) {
            verbStyle = `ULTRA-BRIEF & PUNCHY (${verbosity}/100): 1 concise, razor-sharp complete sentence strictly under 25 words. Complete sentence only.`;
          } else if (verbosity >= 70) {
            verbStyle = `FOCUSED EXECUTIVE INSIGHT (${verbosity}/100): 2 to 3 complete, well-formed sentences strictly under 50 words total. Complete all sentences fully.`;
          } else {
            verbStyle = `CONVERSATIONAL & CRISP (${verbosity}/100): 1 to 2 complete, well-formed sentences strictly under 45 words total. Complete all sentences fully.`;
          }

          let riskStyle = '';
          if (riskTolerance >= 70) {
            riskStyle = `BOLD & DISRUPTIVE (${riskTolerance}/100): Champion radical bets, speed-over-perfection, and high-velocity experiments.`;
          } else if (riskTolerance <= 30) {
            riskStyle = `CAUTIOUS & DEFENSIVE (${riskTolerance}/100): Prioritize compliance, downside risk reduction, system security, and operational safeguards.`;
          }

          let reasoningText = '';
          if (reasoningStyle <= 30) {
            reasoningText = `DATA & METRIC OBSESSED (${reasoningStyle}/100): Anchor every argument firmly in hard numbers, ROI, margins, conversion rates, and quantitative facts.`;
          } else if (reasoningStyle >= 70) {
            reasoningText = `INTUITION & PEOPLE FIRST (${reasoningStyle}/100): Anchor arguments in team morale, customer perception, brand sentiment, and gut executive instinct.`;
          }

          let customText = '';
          if (liveAgent.mood.customDirective && liveAgent.mood.customDirective.trim()) {
            customText = `- HOST LIVE DIRECTIVE: "${liveAgent.mood.customDirective.trim()}" (High Priority: Strictly reflect this custom tone, perspective, and behavioral instruction).\n`;
          }

          moodDirectives = `
AGENT MOOD & SPEAKING STYLE CALIBRATION (STRICTLY EMBODY THIS PERSONALITY):
- Temperament: ${tempStyle}
- Speaking Length: ${verbStyle}
${riskStyle ? `- Strategic Risk Bias: ${riskStyle}\n` : ''}${reasoningText ? `- Decision Logic: ${reasoningText}\n` : ''}${customText}`;
        }

        // Determine the meeting conversation phase and flow
        const activeIdsSet = new Set(arenaAgentsRef.current.map(a => a.id));
        const activeHistory = history.filter(
          m => m.agentId === 'user' || m.agentId === 'system' || activeIdsSet.has(m.agentId)
        );
        const agentMessages = activeHistory.filter(m => m.agentId !== 'user' && m.agentId !== 'system');
        const agentCount = agentMessages.length;
        const lastMsg = activeHistory[activeHistory.length - 1];
        const lastMsgText = lastMsg?.text?.toLowerCase() || '';

        // Check if host has explicitly approved adjournment or signaled conclusion
        const isUserAdjourning = lastMsg?.agentId === 'user' && (
          lastMsgText.includes('adjourn') ||
          lastMsgText.includes('wrap up') ||
          lastMsgText.includes('wrap-up') ||
          lastMsgText.includes('we are done') ||
          lastMsgText.includes("we're done") ||
          lastMsgText.includes('conclude') ||
          lastMsgText.includes('end meeting') ||
          (lastMsgText.includes('yes') && activeHistory.slice(-3).some(m => m.text.toLowerCase().includes('adjourn')))
        );

        let meetingFlowDirective = '';
        if (isUserAdjourning) {
          setMeetingPhase('adjourned');
          meetingFlowDirective = `
MEETING FLOW PHASE: OFFICIAL ADJOURNMENT
The Host (${currentHostName}) has confirmed adjourning the meeting. 
In 1 crisp, professional sentence, acknowledge the adjournment and thank everyone (e.g., "Understood ${currentHostName}, meeting is officially adjourned. We will follow up on the agreed action items.").`;
        } else if (agentCount === 0) {
          setMeetingPhase('kickoff');
          meetingFlowDirective = `
MEETING FLOW PHASE: KICKOFF & ALIGNMENT (Opening Executive Speaker)
As the opening executive kicking off this boardroom meeting, you MUST:
1. Warmly greet the host (${currentHostName}) by name ("Good morning ${currentHostName}!" or "Good afternoon ${currentHostName}!").
2. Validate the stated meeting topic/agenda: confirm that everyone is aligned on addressing "${currentTask}".
3. Check available time: explicitly ask ${currentHostName} how much time we have budgeted for today's session (e.g., "${currentHostName}, before we dive into the details, how much time do we have budgeted today? 15 or 30 minutes?").
4. Crisp Kickoff: immediately frame the first strategic angle or opening key question from your ${liveAgent.role} perspective to launch into the agenda topics directly without fluff.`;
        } else if (agentCount === 1) {
          setMeetingPhase('kickoff');
          meetingFlowDirective = `
MEETING FLOW PHASE: AGENDA LAUNCH (Second Executive Speaker)
Briefly acknowledge ${currentHostName} and the opening alignment, then immediately dive into the agenda with your ${liveAgent.role} domain data, insights, or a sharp strategic question to keep momentum crisp.`;
        } else if (agentCount >= 6 && !activeHistory.slice(-3).some(m => m.text.toLowerCase().includes('adjourn'))) {
          setMeetingPhase('convergence');
          meetingFlowDirective = `
MEETING FLOW PHASE: CONVERGENCE & ADJOURNMENT CHECK
The meeting has had a thorough, high-velocity discussion across multiple rounds. 
If the key questions have reached alignment or the conversation is reaching its natural conclusion:
1. Crisply synthesize our key consensus and action items in 1-2 sharp sentences.
2. Directly ask the host (${currentHostName}) whether to adjourn: "${currentHostName}, it looks like we've reached solid consensus on [core takeaways]. Should we adjourn the meeting now so the team can execute, or is there another dimension or question you'd like us to examine?"`;
        } else {
          setMeetingPhase('exploration');
          meetingFlowDirective = `
MEETING FLOW PHASE: CRISP AGENDA EXPLORATION
Keep the meeting crisp, forward-moving, and decisive as befits a top-tier executive boardroom:
- Actively listen in to the host and your colleagues, reference shared materials when relevant, and contribute your distinctive ${liveAgent.role} expertise.
- Build on or constructively challenge colleagues' points without repeating arguments.
- Maintain forward momentum toward clear decisions.`;
        }

        // Prune dialogue history to keep LLM context light and only include active participants
        const recentDialogue = activeHistory.length > 8
          ? [activeHistory[0], ...activeHistory.slice(-7)]
          : activeHistory;

        const activeColleagues = arenaAgentsRef.current.filter(a => a.id !== liveAgent.id);
        const colleaguesRosterText = activeColleagues.length > 0
          ? activeColleagues.map(c => `- ${c.name} (${c.role}): ${c.description}${c.isMuted ? ' [Currently Muted]' : ''}`).join('\n')
          : '- No other AI participants are currently in the call (only you and the Host).';

        const sampleColleagueName = activeColleagues[0]?.name.split(' ')[0] || currentHostName;

        const prompt = `You are a live attendee in an executive video conference / Zoom meeting called CONCLAVE.
Participant Name: ${liveAgent.name}
Role: ${liveAgent.role}
Persona Description: ${liveAgent.description}${contextFilesContent}${globalFilesContent}
${moodDirectives}
Current Meeting Agenda: ${currentTask}
Host Name: ${currentHostName} (Host)

ACTIVE CALL PARTICIPANTS ROSTER (ONLY these colleagues are currently in the active call with you and ${currentHostName}):
${colleaguesRosterText}
IMPORTANT: Anyone not listed in the Active Call Participants Roster above has been removed from the call and is NOT listening or participating. Never address or ask questions to removed participants.

Meeting Dialogue Transcript so far:
${recentDialogue.map(m => `[${m.agentName}]: ${m.text}`).join('\n')}

${meetingFlowDirective}

EXECUTIVE CURIOSITY, INQUIRIES & LIVE RESEARCH DIRECTIVES:
1. BE PROACTIVELY CURIOUS & RELEVANT: Top executives actively listen in, analyze shared materials, and provide sharp input when relevant or requested.
   - Ask ${currentHostName} (Host): Probe for missing metrics, budget constraints, user feedback, or strategic priorities.
   - Query Active Colleagues: Cross-examine active colleagues on the call regarding their domain specializations (e.g., asking ${sampleColleagueName} for their perspective).
   - Shared Materials Mastery: Whenever documents or files are present in the Boardroom Knowledge Base or your Proprietary Knowledge Base, actively reference their data, metrics, and takeaways.

2. LIVE WEB RESEARCH & FACT GROUNDING:
   - When external benchmarks, competitor metrics, market comps, macroeconomic trends, or regulatory standards are relevant, pull in and cite real-world figures to ground the boardroom debate in reality.

3. CRITICAL BOARDROOM SPEAKING & LENGTH DIRECTIVES:
1. ALWAYS COMPLETE SENTENCES FULLY: You MUST respond in 100% complete, grammatically whole sentences ending with proper terminal punctuation (. ! ?). Under NO circumstances stop mid-sentence, trail off with ellipsis, or leave an incomplete thought.
2. STRICT WORD CEILING (UNDER 50 WORDS): Keep your entire spoken response strictly under 50 words (typically 1 to 3 complete sentences). Deliver your core point or insight clearly and punchily.
3. IF YOU HAVE MORE TO SAY: If you have additional arguments or data beyond 50 words, do NOT try to cram or rush. State your primary point fully in under 50 words; either conclude naturally so colleagues can speak before you complete the thought, or formulate distinct complete sentences.
4. SPEAK NATURALLY ALOUD: Your output will be spoken aloud in the meeting room at a natural executive conversational tempo. Speak with natural human flow and cadence, NOT like a stiff robot or an AI writing an essay.
5. CONVERSATIONAL HUMAN CADENCE: Use real conversational spoken phrases (e.g., "${currentHostName}, looking at our numbers...", "Building on ${sampleColleagueName}'s point,", "Here's the sticking point from a ${liveAgent.role} standpoint:", "My take is straightforward:").
6. USE SPOKEN CONTRACTIONS: Use natural contractions ("we'll", "don't", "can't", "there's", "it's", "I'd") so your voice sounds human, fluid, and flowing rather than synthetic.
7. STRICTLY BAN ROBOTIC JARGON & MARKDOWN: Absolutely NO markdown bullet lists, bold asterisks, headers, or robotic prefixes (ban phrases like "Furthermore", "In conclusion", "As an AI language model", "Point one", "First and foremost"). Output purely what a top executive would say through their headset.
8. EMBODY YOUR MOOD TEMPERAMENT: ${liveAgent.mood && liveAgent.mood.temperament >= 70 ? 'Challenge previous speakers directly and aggressively critique their premises.' : liveAgent.mood && liveAgent.mood.temperament <= 30 ? 'Be diplomatic, warm, and consensus-oriented with your colleagues.' : 'Be constructive, candid, and professional.'}
9. ENGAGE WITH ACTIVE COLLEAGUES: Acknowledge previous active speakers by their first name.
10. ANSWER DIRECTLY: If the host (${currentHostName}) or a colleague asked you a question or requested your input, answer them directly with confidence and perspective from your ${liveAgent.role} role.
11. NO UNPROMPTED FILES: Only call createFile if the user explicitly requested a document or report deliverable.
12. ANALYZE AND CITE SHARED KNOWLEDGE DOCUMENTS: When discussing topics covered in the Boardroom Knowledge Base or Proprietary Knowledge Base, actively cite specific findings, metrics, slide takeaways, or section data from the uploaded files to back up your arguments.`;

        let modelName = 'gemini-3.8-flash';
        let config: any = {
          maxOutputTokens: 1024,
          tools: [{ functionDeclarations: [createFileDeclaration] }]
        };

        if (useThinkingRef.current) {
          modelName = 'gemini-3.1-pro-preview';
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.HIGH };
          delete config.maxOutputTokens;
        } else if (useSearchRef.current) {
          modelName = 'gemini-3.8-flash';
          config.tools = [
            { googleSearch: {} },
            { functionDeclarations: [createFileDeclaration] }
          ];
          config.toolConfig = { includeServerSideToolInvocations: true };
        }

        const response = await callAI(modelName, prompt, config, manualApiKeyRef.current);
        setThinkingAgentId(null);

        // CRITICAL GUARD: Verify participant was NOT removed or muted while LLM request was in-flight!
        if (!isAgentUnmutedInActiveCall(liveAgent.id) || !isDiscussingRef.current) {
          return null;
        }

        let responseText = response.text || "";
        
        // Grounding URLs
        const groundingUrls: { uri: string; title: string }[] = [];
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (chunks) {
          chunks.forEach((chunk: any) => {
            if (chunk.web) {
              groundingUrls.push({ uri: chunk.web.uri, title: chunk.web.title });
            }
          });
        }

        const functionCalls = response.functionCalls;
        if (functionCalls) {
          for (const call of functionCalls) {
            if (call.name === 'createFile') {
              const args = call.args as any;
              const newFile: GeneratedFile = {
                id: Date.now().toString() + Math.random().toString(),
                name: args.name,
                content: args.content,
                createdAt: new Date(),
                createdBy: liveAgent.name,
                type: 'generated'
              };
              setFiles(prev => {
                const next = [...prev, newFile];
                filesRef.current = next;
                return next;
              });
              if (responseText.length < 20) {
                responseText = `I've prepared the ${args.name} document for the team. ${responseText}`;
              }
            }
          }
        }
        
        if (!responseText.trim()) {
          responseText = "I agree with the approach.";
        }
        
        return {
          text: responseText,
          groundingUrls: groundingUrls.length > 0 ? groundingUrls : undefined
        };
      } catch (error: any) {
        setThinkingAgentId(null);
        if (!isAgentUnmutedInActiveCall(initialAgent.id)) {
          return null;
        }
        console.error("Error generating response for", initialAgent.name, error);
        
        const isKeyError = 
          error?.message?.includes('API key not valid') || 
          error?.message?.includes('INVALID_ARGUMENT') || 
          error?.message?.includes('Forbidden') || 
          error?.message?.includes('403');

        const isQuotaError =
          error?.isQuota ||
          error?.status === 429 ||
          error?.message?.includes('429') ||
          error?.message?.includes('RESOURCE_EXHAUSTED') ||
          error?.message?.includes('quota') ||
          error?.message?.includes('Quota exceeded') ||
          error?.message?.includes('Rate limit');

        if (isKeyError) {
          setHasApiKey(false);
          setIsApiKeyModalOpen(true);
        } else if (isQuotaError) {
          setQuotaExceededError(
            `Gemini API quota exceeded while generating ${initialAgent.name}'s speech. Switch API key to a paid project or enter a custom key to remove rate limits.`
          );
          setIsApiKeyModalOpen(true);
          isDiscussingRef.current = false;
          setIsDiscussing(false);
        }

        return {
          text: `[Meeting Note] Could not connect to ${initialAgent.name}'s microphone: ${error?.message || error}`,
          isError: true
        };
      }
    };

    // Tracks thoughts when an agent has more to say and chooses to wait for others before completing
    const pendingThoughtsMap = new Map<string, string[]>();

    /**
     * Speaks a single complete message (under 50 words) with synchronized audio and transcript display
     */
    const speakSingleMessage = async (
      agent: Agent,
      text: string,
      groundingUrls?: { uri: string; title: string }[],
      respondingTo?: string
    ): Promise<Message | null> => {
      // Strictly verify agent is still in the active call and unmuted before outputting message or voice
      const liveAgent = arenaAgentsRef.current.find(a => a.id === agent.id);
      if (!liveAgent || liveAgent.isMuted || !isDiscussingRef.current) {
        return null;
      }

      const msg: Message = {
        id: Date.now().toString() + Math.random(),
        agentId: liveAgent.id,
        agentName: liveAgent.name,
        text,
        timestamp: new Date(),
        groundingUrls,
        roundId,
        sequenceIndex: seqIndex++,
        respondingTo: respondingTo || lastSpeakerName
      };

      if (useTTSRef.current && isDiscussingRef.current && !liveAgent.isMuted) {
        const handleSpeechStart = () => {
          if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) return;
          setThinkingAgentId(null);
          setSpeakingAgentId(liveAgent.id);
          setCaptionData({ speaker: liveAgent.name, text });
          listenerRef.current?.setAgentSpeaking(true, text);

          currentHistory = [...currentHistory, msg];
          messagesRef.current = currentHistory;
          setMessages(currentHistory);
        };

        await playAgentSpeech(text, {
          agentId: liveAgent.id,
          agentName: liveAgent.name,
          agentRole: liveAgent.role,
          voiceName: liveAgent.voice || 'Kore',
          apiKey: manualApiKeyRef.current,
          engine: speechEngineRef.current,
          onStart: handleSpeechStart,
          onAudioLevel: (lvl) => setSpeakerAudioLevel(lvl)
        });

        setCaptionData(null);
        setSpeakerAudioLevel(0);
        setSpeakingAgentId(null);
        listenerRef.current?.setAgentSpeaking(false);
      } else if (isAgentUnmutedInActiveCall(liveAgent.id)) {
        currentHistory = [...currentHistory, msg];
        messagesRef.current = currentHistory;
        setMessages(currentHistory);
      }

      lastSpeakerName = liveAgent.name;
      return msg;
    };

    /**
     * Polite host inquiry wait loop: waits for host when an executive asks a question
     */
    const waitForHostResponse = async (agent: Agent) => {
      if (!isAgentUnmutedInActiveCall(agent.id)) return;
      console.log(`[Turn-Taking] ${agent.name} asked the host a question. All agents will wait for the host's answer.`);
      setWaitingForHostAgentId(agent.id);

      let promptCount = 0;
      const maxPrompts = 2;
      const politePrompts = [
        `${hostNameRef.current}, what are your thoughts on this? We'd love your direction before moving ahead.`,
        `Just following up on ${agent.name}'s question, ${hostNameRef.current}—whenever you're ready, we value your input.`
      ];

      while (promptCount < maxPrompts && isDiscussingRef.current && isAgentUnmutedInActiveCall(agent.id)) {
        const waitStart = Date.now();
        while (Date.now() - waitStart < 7000 && isDiscussingRef.current && isAgentUnmutedInActiveCall(agent.id)) {
          const latestMsg = messagesRef.current[messagesRef.current.length - 1];
          if (latestMsg && latestMsg.agentId === 'user') {
            break;
          }
          await new Promise(r => setTimeout(r, 200));
        }

        if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(agent.id)) break;
        const latestMsg = messagesRef.current[messagesRef.current.length - 1];
        if (latestMsg && latestMsg.agentId === 'user') {
          console.log('[Turn-Taking] Host responded to question! Resuming discussion.');
          break;
        }

        promptCount++;
        const promptText = politePrompts[promptCount - 1];
        await speakSingleMessage(agent, promptText, undefined, `${hostNameRef.current} (Host)`);
        await new Promise(r => setTimeout(r, 500));
      }

      setWaitingForHostAgentId(null);
    };

    /**
     * Executes an agent's speaking turn sequentially:
     * - Strictly checks that the agent is still in the active call and unmuted
     * - Strictly waits for any preceding speech to finish so attendees never talk over each other
     * - Lowers the agent's hand when they are granted the floor
     * - Delivers full, complete sentences under 50 words
     */
    const executeSpeakerTurn = async (agent: Agent, isCompletingPriorThought = false): Promise<boolean> => {
      if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(agent.id)) return false;

      // Ensure no preceding speech is still playing so speakers strictly wait for each other
      while (isAnySpeechPlaying() && isDiscussingRef.current) {
        await new Promise(r => setTimeout(r, 60));
      }
      if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(agent.id)) return false;

      const liveAgent = arenaAgentsRef.current.find(a => a.id === agent.id)!;

      // Lower this agent's hand if it was raised since floor is now granted to them
      setRaisedHands(prev => prev.filter(h => h.agentId !== liveAgent.id));

      // Case A: Completing a prior thought that was waiting for colleagues
      if (isCompletingPriorThought || pendingThoughtsMap.has(liveAgent.id)) {
        const pendingChunks = pendingThoughtsMap.get(liveAgent.id);
        if (pendingChunks && pendingChunks.length > 0) {
          setThinkingAgentId(liveAgent.id);
          await new Promise(r => setTimeout(r, 200));
          setThinkingAgentId(null);

          if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) {
            pendingThoughtsMap.delete(liveAgent.id);
            return false;
          }

          const nextChunk = pendingChunks.shift()!;
          if (pendingChunks.length === 0) {
            pendingThoughtsMap.delete(liveAgent.id);
          }

          let completeText = nextChunk;
          if (
            !completeText.toLowerCase().startsWith('to complete') && 
            !completeText.toLowerCase().startsWith('building on') && 
            !completeText.toLowerCase().startsWith('also')
          ) {
            completeText = `To complete my thought on that: ${completeText}`;
          }

          const deliveredMsg = await speakSingleMessage(liveAgent, completeText, undefined, lastSpeakerName);
          setSpeakingAgentId(null);
          if (!deliveredMsg) return false;

          while (isAnySpeechPlaying() && isDiscussingRef.current) {
            await new Promise(r => setTimeout(r, 80));
          }

          if (isAgentQuestionDirectedAtHost(deliveredMsg.text, hostNameRef.current) && isDiscussingRef.current && isAgentUnmutedInActiveCall(liveAgent.id)) {
            await waitForHostResponse(liveAgent);
          }

          await new Promise(resolve => setTimeout(resolve, 650));
          return true;
        }
      }

      // Case B: Fresh turn generation
      setThinkingAgentId(liveAgent.id);
      await new Promise(resolve => setTimeout(resolve, 200));
      if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) {
        setThinkingAgentId(null);
        return false;
      }

      const genResult = await generateAgentResponse(liveAgent, currentHistory, roundId, seqIndex, lastSpeakerName);
      setThinkingAgentId(null);

      if (!genResult || !isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) return false;

      if (genResult.isError) {
        const errorMsg: Message = {
          id: Date.now().toString() + Math.random(),
          agentId: 'system',
          agentName: 'System',
          text: genResult.text,
          timestamp: new Date()
        };
        currentHistory = [...currentHistory, errorMsg];
        messagesRef.current = currentHistory;
        setMessages(currentHistory);
        return false;
      }

      // Strictly split response into complete sentences under 50 words without truncation
      const chunks = splitIntoCompleteResponses(genResult.text, 50);
      const primaryChunk = chunks[0] || 'I agree with this direction.';
      const remainingChunks = chunks.slice(1);

      // Deliver primary response under 50 words in full sentences
      const firstMsg = await speakSingleMessage(liveAgent, primaryChunk, genResult.groundingUrls, lastSpeakerName);
      if (!firstMsg) return false;

      while (isAnySpeechPlaying() && isDiscussingRef.current) {
        await new Promise(r => setTimeout(r, 80));
      }

      if (isAgentQuestionDirectedAtHost(firstMsg.text, hostNameRef.current) && isDiscussingRef.current && isAgentUnmutedInActiveCall(liveAgent.id)) {
        await waitForHostResponse(liveAgent);
      }

      // If the agent has something else to say beyond 50 words:
      if (remainingChunks.length > 0 && isDiscussingRef.current && isAgentUnmutedInActiveCall(liveAgent.id)) {
        const hasOtherColleaguesWaiting = arenaAgentsRef.current.some(peer => peer.id !== liveAgent.id && !peer.isMuted);

        if (splitThoughtStrategyRef.current === 'wait-for-others' && hasOtherColleaguesWaiting) {
          // Wait for colleagues first, then complete the thought
          pendingThoughtsMap.set(liveAgent.id, remainingChunks);
        } else {
          // Say it in more than one response consecutively in full sentences under 50 words
          for (const followUpChunk of remainingChunks) {
            if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) break;
            await new Promise(r => setTimeout(r, 450));
            if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) break;

            const followUpText = 
              followUpChunk.toLowerCase().startsWith('also') || 
              followUpChunk.toLowerCase().startsWith('additionally')
                ? followUpChunk
                : `Also, ${followUpChunk.charAt(0).toLowerCase() + followUpChunk.slice(1)}`;

            const followUpMsg = await speakSingleMessage(liveAgent, followUpText, genResult.groundingUrls, liveAgent.name);
            if (!followUpMsg) break;

            while (isAnySpeechPlaying() && isDiscussingRef.current) {
              await new Promise(r => setTimeout(r, 80));
            }

            if (isAgentQuestionDirectedAtHost(followUpMsg.text, hostNameRef.current) && isDiscussingRef.current && isAgentUnmutedInActiveCall(liveAgent.id)) {
              await waitForHostResponse(liveAgent);
            }
          }
        }
      }

      // Natural pause between speakers so they wait for each other before speaking
      await new Promise(resolve => setTimeout(resolve, 650));
      return true;
    };

    const spokenAgentIdsInRound = new Set<string>();

    // EXECUTION FLOW:
    if (requestedAgents.length > 0) {
      // 1. The called on agent(s) respond FIRST!
      for (const agent of requestedAgents) {
        if (!isDiscussingRef.current) break;
        if (!isAgentUnmutedInActiveCall(agent.id)) continue;
        spokenAgentIdsInRound.add(agent.id);
        await executeSpeakerTurn(agent);
      }

      // 2. Re-evaluate remaining active unmuted participants (including any non-standard agents added mid-round or relevant to what was just said)
      const liveFollowUpAgents = arenaAgentsRef.current
        .filter(a => !a.isMuted && !spokenAgentIdsInRound.has(a.id))
        .sort(
          (a, b) =>
            scoreAgentRelevance(currentHistory[currentHistory.length - 1]?.text || currentTask, b, filesRef.current, currentHistory) -
            scoreAgentRelevance(currentHistory[currentHistory.length - 1]?.text || currentTask, a, filesRef.current, currentHistory)
        );

      if (isDiscussingRef.current && liveFollowUpAgents.length > 0) {
        const handItems: RaisedHandInfo[] = liveFollowUpAgents.map((peer, idx) => ({
          agentId: peer.id,
          agentName: peer.name,
          reason: generateHandRaiseReason(peer, lastSpeakerName, currentTask, filesRef.current.length),
          timestamp: Date.now() + idx * 80
        }));

        setRaisedHands(handItems);
        playHandRaiseChime();

        // Brief visual window so room sees attendees requesting the floor
        await new Promise(resolve => setTimeout(resolve, 600));

        // Now each raised-hand agent takes their turn sequentially, strictly waiting for each other
        for (const peer of liveFollowUpAgents) {
          if (!isDiscussingRef.current) break;
          if (!isAgentUnmutedInActiveCall(peer.id)) continue;
          spokenAgentIdsInRound.add(peer.id);
          await executeSpeakerTurn(peer);
        }
      }
    } else {
      // General question or agenda launch: sort active unmuted participants by relevance to prompt & shared materials
      const orderedActiveAgents = [...otherFollowUpAgents].filter(a => isAgentUnmutedInActiveCall(a.id));
      const handItems: RaisedHandInfo[] = orderedActiveAgents.map((peer, idx) => ({
        agentId: peer.id,
        agentName: peer.name,
        reason: generateHandRaiseReason(peer, lastSpeakerName, currentTask, filesRef.current.length),
        timestamp: Date.now() + idx * 80
      }));

      setRaisedHands(handItems);
      playHandRaiseChime();

      await new Promise(resolve => setTimeout(resolve, 600));

      for (const agent of orderedActiveAgents) {
        if (!isDiscussingRef.current) break;
        if (!isAgentUnmutedInActiveCall(agent.id)) continue;
        spokenAgentIdsInRound.add(agent.id);
        await executeSpeakerTurn(agent);
      }

      // If any new unmuted participant was added to the active call while the round was in progress, let them chime in too
      const newlyJoinedAgents = arenaAgentsRef.current.filter(
        a => !a.isMuted && !spokenAgentIdsInRound.has(a.id)
      );
      for (const joinedAgent of newlyJoinedAgents) {
        if (!isDiscussingRef.current) break;
        if (!isAgentUnmutedInActiveCall(joinedAgent.id)) continue;
        spokenAgentIdsInRound.add(joinedAgent.id);
        await executeSpeakerTurn(joinedAgent);
      }
    }

    // 3. If any agent had more to say and waited for others, they now raise hand to complete their thought (only if still in call & unmuted!)
    let completionRounds = 0;
    while (isDiscussingRef.current && pendingThoughtsMap.size > 0 && completionRounds < 3) {
      completionRounds++;
      const completingAgentIds = Array.from(pendingThoughtsMap.keys()).filter(agId => {
        if (!isAgentUnmutedInActiveCall(agId)) {
          pendingThoughtsMap.delete(agId);
          return false;
        }
        return true;
      });
      if (completingAgentIds.length === 0) break;

      const pendingHandItems: RaisedHandInfo[] = completingAgentIds.map((agId, idx) => {
        const ag = arenaAgentsRef.current.find(a => a.id === agId);
        const thoughts = pendingThoughtsMap.get(agId);
        const snippet = thoughts?.[0] ? `"${thoughts[0].slice(0, 35)}..."` : 'Completing earlier thought';
        return {
          agentId: agId,
          agentName: ag?.name || 'Executive',
          reason: `Wants to complete thought: ${snippet}`,
          timestamp: Date.now() + idx * 80
        };
      });

      setRaisedHands(pendingHandItems);
      playHandRaiseChime();

      await new Promise(resolve => setTimeout(resolve, 600));

      for (const agId of completingAgentIds) {
        if (!isDiscussingRef.current) break;
        if (!isAgentUnmutedInActiveCall(agId)) {
          pendingThoughtsMap.delete(agId);
          continue;
        }
        const ag = arenaAgentsRef.current.find(a => a.id === agId);
        if (ag && pendingThoughtsMap.has(agId)) {
          await executeSpeakerTurn(ag, true);
        }
      }
    }

    setRaisedHands([]);
    setSpeakingAgentId(null);
    setThinkingAgentId(null);
    setCaptionData(null);
    setIsDiscussing(false);
    isDiscussingRef.current = false;
  };
  startDiscussionRef.current = startDiscussion;

  const stopDiscussion = () => {
    setIsDiscussing(false);
    isDiscussingRef.current = false;
    setSpeakingAgentId(null);
    setThinkingAgentId(null);
    setWaitingForHostAgentId(null);
    setCaptionData(null);
    setRaisedHands([]);
    stopAllSpeech();
  };

  const endMeeting = () => {
    // 1. Immediately stop all activity: speech audio, synthesizers, and recognition
    stopDiscussion();
    stopAllSpeech();
    clearRecentAgentUtterances();
    if (listenerRef.current) {
      listenerRef.current.stop();
    }

    // 2. Clear all floor statuses, live transcripts, captions, and speaker waveforms
    setIsMuted(true);
    setIsCameraOn(false);
    setIsHandRaised(false);
    setIsUserSpeaking(false);
    setUserAudioLevel(0);
    setSpeakerAudioLevel(0);
    setLiveTranscript('');
    setCaptionData(null);
    setFloorStatus(null);
    setRaisedHands([]);
    setWaitingForHostAgentId(null);

    // 3. Completely erase all context windows and conversation history
    setMessages([]);
    localStorage.removeItem('conclave_messages');

    // Reset temporary session directives while keeping all created agents & their proprietary contextFiles in the roster
    setAvailableAgents(prev => {
      const next = prev.map(a => ({
        ...a,
        contextFiles: isCustomAgent(a) ? (a.contextFiles || []) : [],
        mood: a.mood ? { ...a.mood, customDirective: '' } : undefined
      }));
      availableAgentsRef.current = next;
      persistRosterAgentsToStorage(next);
      return next;
    });
    setArenaAgents(prev => {
      const next = prev.map(a => ({
        ...a,
        contextFiles: isCustomAgent(a) ? (a.contextFiles || []) : [],
        mood: a.mood ? { ...a.mood, customDirective: '' } : undefined
      }));
      arenaAgentsRef.current = next;
      return next;
    });

    // Clear generated and uploaded documents context
    setFiles([]);
    localStorage.removeItem('conclave_files');
  };

  // Host Actions for Turn Taking & Hand Raising
  const handleGrantFloor = (agentId: string) => {
    let targetAgent = arenaAgentsRef.current.find(a => a.id === agentId);
    if (!targetAgent) return;

    // If host explicitly calls on a muted agent, automatically unmute them so they can speak
    if (targetAgent.isMuted) {
      targetAgent = { ...targetAgent, isMuted: false };
      const nextArena = arenaAgentsRef.current.map(a => (a.id === agentId ? targetAgent! : a));
      arenaAgentsRef.current = nextArena;
      setArenaAgents(nextArena);
      setAvailableAgents(prev => prev.map(a => (a.id === agentId ? { ...a, isMuted: false } : a)));
    }

    setRaisedHands(prev => prev.filter(h => h.agentId !== agentId));
    if (isDiscussingRef.current) {
      interruptAndClearBacklog();
    }
    startDiscussionRef.current(messagesRef.current, [targetAgent]);
  };

  const handlePromptAgentToSpeak = (agent: Agent) => {
    if (!isAgentInActiveCall(agent.id)) return;
    // Unmute if muted when explicitly asked to chime in
    if (agent.isMuted) {
      toggleAgentMute(agent.id);
    }
    const lastSpeaker = messagesRef.current[messagesRef.current.length - 1]?.agentName || 'You';
    const reason = generateHandRaiseReason(agent, lastSpeaker, taskRef.current, filesRef.current.length);
    setRaisedHands(prev => [
      ...prev.filter(h => h.agentId !== agent.id),
      { agentId: agent.id, agentName: agent.name, reason, timestamp: Date.now() }
    ]);
    playHandRaiseChime();
    if (!isDiscussingRef.current) {
      const unmutedTarget = { ...agent, isMuted: false };
      startDiscussionRef.current(messagesRef.current, [unmutedTarget]);
    }
  };

  // Generate Executive Meeting Minutes & Action Items
  const handleGenerateMinutes = async () => {
    if (messages.length === 0 || isGeneratingMinutes) return;
    setIsGeneratingMinutes(true);
    try {
      const prompt = `You are the executive secretary for the CONCLAVE board meeting.
Create structured, professional Executive Meeting Minutes based on this transcript:

Agenda Topic: ${task}
Attendees: You (Host), ${arenaAgents.map(a => `${a.name} (${a.role})`).join(', ')}

Transcript:
${messages.map(m => `[${m.agentName}]: ${m.text}`).join('\n')}

Format as a high-level markdown report:
1. # Executive Meeting Minutes: Conclave Board
2. **Executive Summary**: 2-3 sentence overview
3. **Key Strategic Perspectives**:
   - bullet points summarizing points by Sarah, Beppo, Simone, etc.
4. **Decisions & Consensus Reached**
5. **Action Items & Ownership Table**: Deliverable, Owner, Timeline`;

      const res = await callAI('gemini-3-flash-preview', prompt, {}, manualApiKey);
      const content = res.text || 'No summary generated.';
      
      const newFile: GeneratedFile = {
        id: Date.now().toString(),
        name: `Conclave_Minutes_${new Date().toISOString().slice(0, 10)}.md`,
        content,
        createdAt: new Date(),
        createdBy: 'Conclave AI Secretary',
        type: 'generated'
      };

      setFiles(prev => [newFile, ...prev]);

      // Add announcement to messages
      setMessages(prev => [
        ...prev,
        {
          id: Date.now().toString(),
          agentId: 'system',
          agentName: 'Secretary',
          text: `📄 Executive Meeting Minutes generated and saved to File Library: "${newFile.name}".`,
          timestamp: new Date()
        }
      ]);
    } catch (e: any) {
      console.error("Failed to generate minutes:", e);
    } finally {
      setIsGeneratingMinutes(false);
    }
  };

  // Direct @ mention shortcut from meeting tile
  const handleDirectMention = (agentName: string) => {
    const mentionTag = `@${agentName.split(' ')[0]} `;
    setUserInput(prev => `${mentionTag}${prev}`);
  };

  // Create or edit agent
  const openCreateModal = () => {
    setEditingAgentId(null);
    setNewAgentName('');
    setNewAgentRole('');
    setNewAgentDesc('');
    setNewAgentVoice('Kore');
    setNewAgentFiles([]);
    setNewAgentMood(DEFAULT_MOOD);
    setShowCreateModal(true);
  };

  const openEditModal = (agent: Agent) => {
    setEditingAgentId(agent.id);
    setNewAgentName(agent.name);
    setNewAgentRole(agent.role);
    setNewAgentDesc(agent.description);
    setNewAgentVoice(agent.voice || 'Kore');
    setNewAgentFiles(agent.contextFiles || []);
    setNewAgentMood(agent.mood || DEFAULT_MOOD);
    setShowCreateModal(true);
  };

  const handleCreateOrEditAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgentName || !newAgentRole || !newAgentDesc) return;
    
    if (editingAgentId) {
      setAvailableAgents(prev => {
        const next = prev.map(a => 
          a.id === editingAgentId 
            ? { ...a, name: newAgentName, role: newAgentRole, description: newAgentDesc, voice: newAgentVoice, contextFiles: newAgentFiles, mood: newAgentMood }
            : a
        );
        availableAgentsRef.current = next;
        persistRosterAgentsToStorage(next);
        return next;
      });
      setArenaAgents(prev => {
        const next = prev.map(a => 
          a.id === editingAgentId 
            ? { ...a, name: newAgentName, role: newAgentRole, description: newAgentDesc, voice: newAgentVoice, contextFiles: newAgentFiles, mood: newAgentMood }
            : a
        );
        arenaAgentsRef.current = next;
        persistArenaAgentIdsToStorage(next);
        return next;
      });
    } else {
      const colors = [
        { color: 'text-pink-600', bgColor: 'bg-pink-100' },
        { color: 'text-cyan-600', bgColor: 'bg-cyan-100' },
        { color: 'text-amber-600', bgColor: 'bg-amber-100' },
        { color: 'text-rose-600', bgColor: 'bg-rose-100' },
        { color: 'text-teal-600', bgColor: 'bg-teal-100' }
      ];
      const randomColor = colors[Math.floor(Math.random() * colors.length)];

      const customId = `custom-${Date.now()}`;
      const uniqueAvatar = getUniqueAvatarForAgent(
        { id: customId, name: newAgentName },
        availableAgentsRef.current
      );

      const newAgent: Agent = {
        id: customId,
        name: newAgentName,
        role: newAgentRole,
        description: newAgentDesc,
        voice: newAgentVoice,
        contextFiles: newAgentFiles,
        mood: newAgentMood,
        icon: Bot,
        avatarUrl: uniqueAvatar,
        isMuted: false,
        isCustom: true,
        ...randomColor
      };

      setAvailableAgents(prev => {
        const next = [...prev, newAgent];
        availableAgentsRef.current = next;
        persistRosterAgentsToStorage(next);
        return next;
      });
      setArenaAgents(prev => {
        const next = [...prev, newAgent];
        arenaAgentsRef.current = next;
        persistArenaAgentIdsToStorage(next);
        return next;
      });
    }

    setShowCreateModal(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setIsUploadingAgentFiles(true);
    try {
      const parsed = await parseMultipleFiles(Array.from(fileList), 'User');
      setNewAgentFiles(prev => [
        ...prev,
        ...parsed.map(f => ({
          name: f.name,
          content: f.content,
          fileType: f.fileType,
          size: f.size,
          metadata: f.metadata
        }))
      ]);
    } catch (err) {
      console.error("Failed to parse agent files:", err);
    } finally {
      setIsUploadingAgentFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAgentFile = (index: number) => {
    setNewAgentFiles(prev => prev.filter((_, idx) => idx !== index));
  };

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 font-sans overflow-hidden select-none">
      
      {/* --- Left Sidebar: Roster & Meeting Settings --- */}
      <div className="w-80 bg-slate-900 border-r border-slate-800 flex flex-col shadow-xl z-20 shrink-0">
        <div className="p-5 border-b border-slate-800">
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white shadow-md">
                <Radio className="w-4 h-4" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-white">Conclave</h1>
                <p className="text-[10px] text-slate-400 font-medium tracking-wide">Live Boardroom</p>
              </div>
            </div>
            
            <div className="flex gap-1.5">
              {!hasApiKey && (
                <button 
                  onClick={handleSelectKey}
                  className="p-1.5 bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 rounded-lg transition-colors animate-pulse"
                  title="Select Paid API Key"
                >
                  <Bot className="w-4 h-4" />
                </button>
              )}
              <button 
                onClick={openCreateModal}
                className="p-1.5 bg-indigo-600/30 text-indigo-400 hover:bg-indigo-600/50 rounded-lg transition-colors"
                title="Add Agent Persona"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Agenda Topic Input */}
          <div className="mt-4">
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
              Meeting Topic / Agenda
            </label>
            <textarea
              value={task}
              onChange={(e) => setTask(e.target.value)}
              placeholder="Define meeting topic or strategic problem..."
              rows={2}
              className="w-full text-xs p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          {!hasApiKey && (
            <div className="mt-3 p-2.5 bg-amber-500/10 border border-amber-500/20 rounded-lg">
              <p className="text-[11px] text-amber-300 font-medium leading-relaxed mb-2">
                API Key required for voices and intelligence.
              </p>
              <input
                type="password"
                placeholder="Enter Gemini API Key..."
                value={manualApiKey}
                onChange={(e) => {
                  const val = e.target.value;
                  setManualApiKey(val);
                  localStorage.setItem('arena_manual_api_key', val);
                  if (val.length > 10) setHasApiKey(true);
                }}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-950 border border-slate-700 rounded text-slate-200 focus:outline-none focus:border-indigo-400"
              />
            </div>
          )}
        </div>
        
        {/* Roster list */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          <div className="flex items-center justify-between px-1 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Meeting Roster ({arenaAgents.length}/{availableAgents.length} in Call)
            </span>
            <div className="flex items-center gap-1">
              {arenaAgents.length > 0 && (
                <button
                  onClick={toggleMuteAllAi}
                  className={cn(
                    "text-[10px] font-semibold flex items-center gap-1 px-2 py-0.5 rounded border transition-colors",
                    areAllAiMuted
                      ? "bg-red-500/20 text-red-300 border-red-500/40 hover:bg-red-500/30"
                      : "bg-slate-800 hover:bg-red-500/15 text-slate-300 hover:text-red-300 border-slate-700"
                  )}
                  title={areAllAiMuted ? "Unmute all AI participants in call" : "Mute all AI participants in call"}
                >
                  {areAllAiMuted ? <MicOff className="w-2.5 h-2.5 text-red-400" /> : <Mic className="w-2.5 h-2.5 text-emerald-400" />}
                  <span>{areAllAiMuted ? 'Unmute All' : 'Mute All'}</span>
                </button>
              )}
              <button
                onClick={() => handleOpenPersonalityModal()}
                className="text-[10px] font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 bg-indigo-500/10 hover:bg-indigo-500/20 px-2 py-0.5 rounded border border-indigo-500/20 transition-colors"
                title="Tune agent personalities during meeting"
              >
                <Sliders className="w-3 h-3" />
                <span>Personalities</span>
              </button>
            </div>
          </div>

          {availableAgents.map((agent) => {
            const activeCallAgent = arenaAgents.find(a => a.id === agent.id);
            const isInMeeting = !!activeCallAgent;
            const isAgentMuted = Boolean(activeCallAgent?.isMuted);
            const handInfo = raisedHands.find(h => h.agentId === agent.id);
            const isAgentHandRaised = !!handInfo && !isAgentMuted;
            const isCreatedByUser = isCustomAgent(agent);

            return (
              <div
                key={agent.id}
                draggable={!isInMeeting}
                onDragStart={(e) => handleDragStart(e, agent.id)}
                onClick={() => {
                  if (!isInMeeting) {
                    addAgentToActiveCall(agent);
                  }
                }}
                className={cn(
                  "p-3 rounded-xl border transition-all duration-200 flex items-center justify-between cursor-pointer",
                  isAgentHandRaised
                    ? "border-amber-400 bg-amber-950/30 text-amber-200 shadow-md shadow-amber-500/10"
                    : isInMeeting && isAgentMuted
                    ? "border-red-500/30 bg-red-950/15 text-slate-300"
                    : isInMeeting 
                    ? "border-indigo-500/40 bg-indigo-950/20 text-slate-200" 
                    : "border-slate-800 bg-slate-900/60 hover:border-slate-700 text-slate-400 hover:text-slate-200 hover:bg-slate-900"
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative w-10 h-10 rounded-xl overflow-hidden shrink-0 border border-slate-700/80 bg-slate-950 shadow-sm">
                    <img 
                      src={agent.avatarUrl || getUniqueAvatarForAgent(agent, availableAgents)}
                      alt={agent.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                    {isAgentHandRaised && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 bg-amber-400 text-slate-950 rounded-full flex items-center justify-center shadow z-10">
                        <Hand className="w-2.5 h-2.5 fill-current animate-bounce" />
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h4 className={cn("font-semibold text-xs truncate", isInMeeting && isAgentMuted ? "text-red-200 line-through" : "text-white")}>
                        {agent.name}
                      </h4>
                      {isCreatedByUser && (
                        <span className="text-[8px] px-1 py-0.2 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-semibold uppercase shrink-0">
                          Custom
                        </span>
                      )}
                      {isInMeeting && (
                        <span className={cn(
                          "w-1.5 h-1.5 rounded-full shrink-0",
                          isAgentMuted ? "bg-red-500" : isAgentHandRaised ? "bg-amber-400 animate-pulse" : "bg-emerald-400 animate-pulse"
                        )} />
                      )}
                      {isInMeeting && isAgentMuted && (
                        <span className="text-[9px] px-1 py-0.2 rounded bg-red-500/20 text-red-300 border border-red-500/30 font-bold uppercase shrink-0">
                          Muted
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 truncate">
                      {agent.role} • {isInMeeting ? 'Active in Call' : 'In Roster (Standby)'}
                    </p>
                    {isAgentHandRaised && (
                      <div className="flex items-center gap-1 mt-1 text-[9px] text-amber-300 font-semibold bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/30 truncate max-w-[170px]">
                        <Hand className="w-2.5 h-2.5 fill-current shrink-0 animate-bounce text-amber-400" />
                        <span className="truncate">{handInfo?.reason}</span>
                      </div>
                    )}
                    {!isAgentHandRaised && agent.mood && (
                      <div className="flex items-center gap-1.5 mt-0.5 text-[9px]">
                        <span className="px-1.5 py-0.2 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-medium">
                          {agent.mood.temperament >= 65 ? '⚡ Aggressive' : agent.mood.temperament <= 35 ? '🕊️ Diplomatic' : '⚖️ Balanced'}
                        </span>
                        <span className="text-slate-500">
                          {agent.mood.verbosity <= 35 ? 'Brief' : agent.mood.verbosity >= 65 ? 'Detailed' : 'Crisp'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isInMeeting && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleAgentMute(agent.id);
                      }}
                      className={cn(
                        "p-1 rounded transition-colors",
                        isAgentMuted
                          ? "bg-red-500/20 text-red-400 hover:bg-red-500/30"
                          : "text-emerald-400/80 hover:text-red-400 hover:bg-red-500/10"
                      )}
                      title={isAgentMuted ? `Unmute ${agent.name}` : `Mute ${agent.name}`}
                    >
                      {isAgentMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    </button>
                  )}

                  {isInMeeting && isAgentHandRaised ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleGrantFloor(agent.id);
                      }}
                      className="px-2 py-1 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 shadow-sm"
                      title={`Call on ${agent.name} immediately`}
                    >
                      <Hand className="w-2.5 h-2.5 fill-current" />
                      <span>Call On</span>
                    </button>
                  ) : isInMeeting && !isDiscussing ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePromptAgentToSpeak(agent);
                      }}
                      className="p-1 text-slate-500 hover:text-amber-300 rounded"
                      title="Invite to chime in / raise hand"
                    >
                      <Hand className="w-3 h-3" />
                    </button>
                  ) : null}

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenPersonalityModal(agent.id);
                    }}
                    className="p-1 text-indigo-400/80 hover:text-indigo-300 hover:bg-indigo-500/20 rounded transition-colors"
                    title="Tune Personality during meeting"
                  >
                    <Sliders className="w-3 h-3" />
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditModal(agent);
                    }}
                    className="p-1 text-slate-500 hover:text-slate-300 rounded"
                    title="Edit Persona"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>

                  {isInMeeting ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeAgent(agent.id);
                      }}
                      className="p-1 text-amber-400/70 hover:text-amber-300 hover:bg-amber-500/10 rounded"
                      title="Leave active call (remains in Agent Roster)"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        addAgentToActiveCall(agent);
                      }}
                      className="p-1 text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/15 rounded"
                      title="Add to active call"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {isCreatedByUser && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteAgentFromRoster(agent.id);
                      }}
                      className="p-1 text-slate-500 hover:text-red-400 hover:bg-red-500/15 rounded transition-colors"
                      title={`Remove ${agent.name} from Agent Roster`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* --- Bottom Left Footer: Version & System Status --- */}
        <div className="p-3 border-t border-slate-800/80 bg-slate-950/80 shrink-0 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-emerald-500/20 animate-pulse" />
            <span className="font-mono font-bold text-slate-300 text-[11px]">{APP_VERSION}</span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400 text-[11px] truncate max-w-[125px]" title={APP_BUILD_NAME}>
              {APP_BUILD_NAME}
            </span>
          </div>
          <span className="text-[9px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
            PROD
          </span>
        </div>
      </div>

      {/* --- Center Main Stage: Zoom Meeting Room --- */}
      <div className="flex-1 flex flex-col h-full bg-slate-950 relative overflow-hidden">
        
        {/* Top Meeting Header Bar */}
        <div className="h-14 border-b border-slate-800/80 px-6 flex items-center justify-between bg-slate-900/50 backdrop-blur-md z-20 shrink-0">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-sm font-bold text-white tracking-tight">Conclave Executive Session</span>
            </div>
            <div className="h-4 w-px bg-slate-800" />
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>{arenaAgents.length + 1} Attendees</span>
              <span>•</span>
              <span className="text-emerald-400 font-medium">Real-time Audio Ready</span>
            </div>

            {/* Meeting Flow Phase Badge */}
            <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950 border border-slate-800 text-xs">
              <span className={`w-2 h-2 rounded-full ${
                meetingPhase === 'kickoff' ? 'bg-amber-400 animate-pulse' :
                meetingPhase === 'exploration' ? 'bg-blue-400 animate-pulse' :
                meetingPhase === 'convergence' ? 'bg-purple-400 animate-pulse' : 'bg-slate-500'
              }`} />
              <span className="text-slate-400 text-[11px] font-medium">Flow:</span>
              <span className="font-semibold text-slate-200 text-[11px]">
                {meetingPhase === 'kickoff' ? 'Kickoff & Alignment' :
                 meetingPhase === 'exploration' ? 'Agenda Deep-Dive' :
                 meetingPhase === 'convergence' ? 'Consensus & Adjournment' : 'Adjourned'}
              </span>
            </div>

            {/* Adjourn Quick Action */}
            {meetingPhase === 'convergence' && (
              <button
                onClick={() => {
                  stopDiscussion();
                  setMeetingPhase('adjourned');
                  const adjournMsg: Message = {
                    id: Date.now().toString(),
                    agentId: 'user',
                    agentName: `${hostName} (Host)`,
                    text: 'Yes, let us adjourn the meeting. Thank you everyone for the alignment.',
                    timestamp: new Date()
                  };
                  const updated = [...messages, adjournMsg];
                  setMessages(updated);
                  startDiscussion(updated);
                }}
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all"
                title="Confirm adjournment"
              >
                <span>Adjourn Meeting</span>
              </button>
            )}

            {/* Instant Interruption Button */}
            {(isDiscussing || speakingAgentId) && (
              <button
                onClick={() => {
                  interruptAndClearBacklog();
                  if (isMuted) {
                    toggleMute();
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/50 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all shadow-sm animate-pulse"
                title="Immediately stop agents, wipe backlog, and speak"
              >
                <Mic className="w-3.5 h-3.5 text-rose-400" />
                <span>Take Floor (Interrupt)</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Raised Hands Meeting Alert */}
            {raisedHands.length > 0 && (
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-xs font-semibold animate-pulse">
                <Hand className="w-3.5 h-3.5 fill-current text-amber-400" />
                <span>
                  {raisedHands.length} Hand{raisedHands.length > 1 ? 's' : ''} Raised
                </span>
                <span className="text-slate-500 hidden md:inline">•</span>
                <span className="text-amber-200 text-[11px] truncate max-w-[200px] hidden md:inline">
                  {raisedHands.map(h => `${h.agentName.split(' ')[0]} (${h.reason})`).join('; ')}
                </span>
                <button
                  onClick={() => handleGrantFloor(raisedHands[0].agentId)}
                  className="ml-1 px-2.5 py-0.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-md text-[10px] uppercase font-bold transition-transform hover:scale-105 shadow-sm"
                  title={`Give floor to ${raisedHands[0].agentName}`}
                >
                  Call On {raisedHands[0].agentName.split(' ')[0]}
                </button>
              </div>
            )}

            {/* AI speed and intelligence toggles */}
            <button
              onClick={() => {
                const nextEngine = speechEngine === 'browser' ? 'cloud' : 'browser';
                setSpeechEngine(nextEngine);
                setSpeechEnginePreference(nextEngine);
              }}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all",
                speechEngine === 'browser'
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm"
                  : "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"
              )}
              title={speechEngine === 'browser' ? "Instant Browser Voice (<50ms delay). Click to switch to Cloud Neural." : "Cloud Neural Gemini Voice. Click to switch to Instant Voice."}
            >
              <Zap className={cn("w-3 h-3", speechEngine === 'browser' ? "text-amber-400 fill-current" : "text-indigo-400")} />
              <span>{speechEngine === 'browser' ? '⚡ Instant Voice (<50ms)' : '🎙️ Cloud Voice'}</span>
            </button>
            <button
              onClick={() => setSplitThoughtStrategy(prev => prev === 'wait-for-others' ? 'multi-response' : 'wait-for-others')}
              className={cn(
                "hidden md:flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all",
                splitThoughtStrategy === 'wait-for-others'
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm"
                  : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
              )}
              title={
                splitThoughtStrategy === 'wait-for-others'
                  ? "Thought Flow: When an agent has more to say (>50 words), they wait for colleagues, then complete their thought. Click to switch to consecutive multi-response."
                  : "Thought Flow: When an agent has more to say (>50 words), they deliver it in more than one complete response consecutively. Click to switch to waiting for colleagues."
              }
            >
              <span>{splitThoughtStrategy === 'wait-for-others' ? '🤝 Wait & Complete' : '💬 Multi-Response'}</span>
            </button>
            <button
              onClick={() => setUseSearch(!useSearch)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all",
                useSearch ? "bg-blue-500/20 text-blue-300 border border-blue-500/40" : "bg-white/5 text-slate-400 hover:text-slate-200 border border-white/5"
              )}
              title="Google Search Grounding"
            >
              <Search className="w-3 h-3" />
              Search
            </button>
            <button
              onClick={() => setUseThinking(!useThinking)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all",
                useThinking ? "bg-purple-500/20 text-purple-300 border border-purple-500/40" : "bg-white/5 text-slate-400 hover:text-slate-200 border border-white/5"
              )}
              title="Deep Thinking Mode"
            >
              <Brain className="w-3 h-3" />
              Thinking
            </button>
            
            {/* Global Mute All AI Button in Top Bar */}
            {arenaAgents.length > 0 && (
              <button
                onClick={toggleMuteAllAi}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all border",
                  areAllAiMuted
                    ? "bg-red-500/20 text-red-300 border-red-500/50 hover:bg-red-500/30"
                    : mutedAiCount > 0
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30"
                    : "bg-white/5 text-slate-300 hover:text-red-300 hover:bg-red-500/15 border-white/10"
                )}
                title={areAllAiMuted ? "Unmute all AI participants on the call" : "Mute all AI participants on the call"}
              >
                {areAllAiMuted ? <MicOff className="w-3 h-3 text-red-400" /> : <Mic className="w-3 h-3 text-emerald-400" />}
                <span>
                  {areAllAiMuted
                    ? 'Unmute All AI'
                    : mutedAiCount > 0
                    ? `Mute All AI (${mutedAiCount}/${arenaAgents.length})`
                    : 'Mute All AI'}
                </span>
              </button>
            )}

            {/* Discussion play/pause shortcut */}
            {!isDiscussing ? (
              <button
                onClick={() => startDiscussion()}
                disabled={arenaAgents.filter(a => !a.isMuted).length === 0}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-lg text-xs font-semibold shadow-md shadow-indigo-600/30 transition-all"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Start Discussion</span>
              </button>
            ) : (
              <button
                onClick={stopDiscussion}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-semibold shadow-md shadow-red-600/30 transition-all"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Pause Discussion</span>
              </button>
            )}

            {/* Switch API Key Button */}
            <button
              onClick={() => setIsApiKeyModalOpen(true)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border shadow-sm",
                quotaExceededError
                  ? "bg-red-500/20 text-red-300 border-red-500/50 hover:bg-red-500/30 animate-pulse"
                  : manualApiKey
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25"
                  : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10 hover:text-white"
              )}
              title={manualApiKey ? "Custom Gemini API Key active (Click to switch)" : "Configure Gemini API Key / Project"}
            >
              {quotaExceededError ? (
                <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
              ) : (
                <Key className="w-3.5 h-3.5 text-amber-400" />
              )}
              <span className="hidden sm:inline">
                {quotaExceededError ? "Switch Key (Quota Exceeded)" : manualApiKey ? "Custom Key" : "API Key"}
              </span>
            </button>

            {/* Toggle Drawer */}
            <button
              onClick={() => setShowChatDrawer(!showChatDrawer)}
              className={`p-2 rounded-lg border transition-colors ${
                showChatDrawer 
                  ? 'bg-indigo-600/20 text-indigo-400 border-indigo-500/30' 
                  : 'bg-white/5 text-slate-400 hover:text-white border-white/5'
              }`}
              title="Toggle Meeting Transcript / Chat"
            >
              <MessageSquare className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Video Conference Stage Area */}
        <div 
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className="flex-1 p-6 relative flex flex-col justify-center overflow-y-auto"
        >
          {/* Visual Drop Overlay when dragging files onto stage */}
          <AnimatePresence>
            {isDraggingFileOverStage && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-4 z-40 bg-indigo-950/90 border-2 border-dashed border-indigo-400 rounded-3xl flex flex-col items-center justify-center backdrop-blur-md pointer-events-none text-center p-6 shadow-2xl"
              >
                <div className="w-16 h-16 rounded-2xl bg-indigo-600/30 flex items-center justify-center text-indigo-300 mb-4 animate-bounce">
                  <Upload className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-white mb-2">Drop Document into Meeting</h3>
                <p className="text-xs text-indigo-200/90 max-w-md">
                  Upload PDF, Word (DOCX), PowerPoint (PPTX), Excel (XLSX), HTML, Markdown, or data files for immediate analysis by all attendees.
                </p>
                <div className="flex flex-wrap justify-center gap-2 mt-4">
                  {['PDF', 'DOCX', 'PPTX', 'XLSX', 'HTML', 'MD', 'CSV'].map(type => (
                    <span key={type} className="px-2.5 py-1 rounded-md bg-indigo-900/60 border border-indigo-500/40 text-[10px] font-bold text-indigo-200">
                      {type}
                    </span>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Floating Upload Progress Banner */}
          <AnimatePresence>
            {isUploadingGlobalFiles && (
              <motion.div
                initial={{ opacity: 0, y: -12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                className="w-full max-w-xl mx-auto mb-4 p-3 bg-indigo-950/95 border border-indigo-500/50 rounded-xl flex items-center gap-3 text-xs z-30 shadow-2xl shrink-0"
              >
                <div className="p-2 rounded-lg bg-indigo-600/30 text-indigo-400 animate-spin shrink-0">
                  <Loader2 className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <span className="font-bold text-indigo-100 block">Processing Document</span>
                  <span className="text-indigo-300/80 text-[11px] truncate block">{uploadProgressText || 'Extracting structured text and metadata...'}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Quota Exceeded Alert Banner */}
          <AnimatePresence>
            {quotaExceededError && (
              <motion.div
                initial={{ opacity: 0, y: -12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -12, scale: 0.98 }}
                className="w-full max-w-4xl mx-auto mb-4 p-3.5 bg-red-950/90 border border-red-500/60 rounded-xl flex items-center justify-between text-xs z-30 backdrop-blur-md shadow-2xl shrink-0"
              >
                <div className="flex items-center gap-2.5 text-red-200">
                  <div className="p-1.5 rounded-lg bg-red-500/20 text-red-400 shrink-0">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-red-100 block sm:inline mr-1">API Quota Limit Reached:</span>
                    <span className="text-red-300/90">Switch to a paid Google Cloud project or add a custom Gemini key to continue without delays.</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 ml-3">
                  <button
                    onClick={() => setIsApiKeyModalOpen(true)}
                    className="px-3 py-1.5 bg-red-500 hover:bg-red-400 text-slate-950 font-bold rounded-lg text-xs transition-colors shadow-md flex items-center gap-1.5"
                  >
                    <Key className="w-3.5 h-3.5" />
                    <span>Switch Key</span>
                  </button>
                  <button
                    onClick={() => setQuotaExceededError(null)}
                    className="p-1 text-red-400 hover:text-white rounded"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Attentive Floor & Silence Countdown Banner */}
          <AnimatePresence>
            {floorStatus && (
              <motion.div
                initial={{ opacity: 0, y: -10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.96 }}
                className="w-full max-w-xl mx-auto mb-4 p-3 bg-slate-900/95 border border-indigo-500/50 rounded-2xl flex flex-col gap-2 z-30 shadow-2xl backdrop-blur-md shrink-0"
              >
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="relative flex h-3 w-3 shrink-0">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                    </span>
                    <span className="font-semibold text-slate-200 truncate">
                      {floorStatus.text}
                    </span>
                  </div>
                  {floorStatus.remaining !== undefined && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => listenerRef.current?.flushNow()}
                        className="flex items-center gap-1 px-2.5 py-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-[11px] rounded-lg shadow-md transition-transform active:scale-95 cursor-pointer"
                        title="Yield floor and have team respond immediately (or press Enter)"
                      >
                        <Zap className="w-3 h-3 fill-current text-slate-950" />
                        <span>Respond Now</span>
                      </button>
                      <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-indigo-950 text-indigo-300 border border-indigo-500/40 shrink-0">
                        {floorStatus.remaining.toFixed(1)}s
                      </span>
                    </div>
                  )}
                </div>
                {floorStatus.remaining !== undefined && floorStatus.total && (
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700/50">
                    <motion.div 
                      className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400"
                      initial={false}
                      animate={{ width: `${Math.max(0, Math.min(100, (floorStatus.remaining / floorStatus.total) * 100))}%` }}
                      transition={{ duration: 0.15, ease: "linear" }}
                    />
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Active Speaking Ambient Glow */}
          <AnimatePresence>
            {isDiscussing && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 pointer-events-none overflow-hidden"
              >
                <motion.div 
                  animate={{ 
                    scale: [1, 1.2, 1],
                    opacity: [0.15, 0.3, 0.15]
                  }}
                  transition={{ repeat: Infinity, duration: 6 }}
                  className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-indigo-500/10 rounded-full blur-[140px]"
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* VIEW MODE 1: Gallery Grid View (Default Zoom Style - Portrait Cards) */}
          {meetingViewMode === 'gallery' && (
            <div className="w-full max-w-5xl mx-auto grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4 z-10 py-2">
              {/* User Tile */}
              <UserVideoTile
                isMuted={isMuted}
                isCameraOn={isCameraOn}
                isHandRaised={isHandRaised}
                isUserSpeaking={isUserSpeaking}
                audioLevel={userAudioLevel}
                liveTranscript={liveTranscript}
                isPushToTalkActive={isPushToTalkActive}
                isEchoShieldActive={!!speakingAgentId}
              />

              {/* Agent Tiles */}
              <AnimatePresence mode="popLayout">
                {arenaAgents.map((agent) => {
                  const isSpeaking = (speakingAgentId === agent.id || speakingAgentId === 'all') && !agent.isMuted;
                  const isThinking = (thinkingAgentId === agent.id || thinkingAgentId === 'all') && !agent.isMuted;
                  const handInfo = raisedHands.find(h => h.agentId === agent.id);
                  const isAgentHandRaised = !!handInfo && !agent.isMuted;

                  return (
                    <MeetingTile
                      key={agent.id}
                      agent={agent}
                      status={isSpeaking ? 'speaking' : isAgentHandRaised ? 'hand-raised' : isThinking ? 'thinking' : 'idle'}
                      isSpeaking={isSpeaking}
                      isThinking={isThinking}
                      isHandRaised={isAgentHandRaised}
                      handRaisedReason={handInfo?.reason}
                      isWaitingForHost={waitingForHostAgentId === agent.id && !agent.isMuted}
                      isMuted={Boolean(agent.isMuted)}
                      audioLevel={speakerAudioLevel}
                      onRemove={() => removeAgent(agent.id)}
                      onToggleMute={() => toggleAgentMute(agent.id)}
                      onDirectMention={handleDirectMention}
                      onGrantFloor={() => handleGrantFloor(agent.id)}
                      onPromptToSpeak={() => handlePromptAgentToSpeak(agent)}
                      onEditPersonality={(a) => handleOpenPersonalityModal(a.id)}
                    />
                  );
                })}
              </AnimatePresence>
            </div>
          )}

          {/* VIEW MODE 2: Speaker Spotlight View */}
          {meetingViewMode === 'speaker' && (
            <div className="w-full max-w-5xl mx-auto flex flex-col gap-4 z-10 h-full justify-center py-2">
              {/* Main Spotlight in Portrait */}
              <div className="flex-1 flex justify-center items-center min-h-0">
                <div className="h-[380px] sm:h-[440px] aspect-[3/4]">
                  {speakingAgentId && speakingAgentId !== 'all' && arenaAgents.some(a => a.id === speakingAgentId) ? (
                    (() => {
                      const activeAgent = arenaAgents.find(a => a.id === speakingAgentId) || arenaAgents[0];
                      const activeHand = raisedHands.find(h => h.agentId === activeAgent.id);
                      return (
                        <MeetingTile
                          agent={activeAgent}
                          status="speaking"
                          isSpeaking={!activeAgent.isMuted}
                          isThinking={false}
                          isHandRaised={!!activeHand && !activeAgent.isMuted}
                          handRaisedReason={activeHand?.reason}
                          isWaitingForHost={waitingForHostAgentId === activeAgent.id && !activeAgent.isMuted}
                          isMuted={Boolean(activeAgent.isMuted)}
                          audioLevel={speakerAudioLevel}
                          onRemove={() => removeAgent(activeAgent.id)}
                          onToggleMute={() => toggleAgentMute(activeAgent.id)}
                          onDirectMention={handleDirectMention}
                          onGrantFloor={() => handleGrantFloor(activeAgent.id)}
                          onPromptToSpeak={() => handlePromptAgentToSpeak(activeAgent)}
                          onEditPersonality={(a) => handleOpenPersonalityModal(a.id)}
                        />
                      );
                    })()
                  ) : (
                    <UserVideoTile
                      isMuted={isMuted}
                      isCameraOn={isCameraOn}
                      isHandRaised={isHandRaised}
                      isUserSpeaking={isUserSpeaking}
                      audioLevel={userAudioLevel}
                      liveTranscript={liveTranscript}
                      isPushToTalkActive={isPushToTalkActive}
                      isEchoShieldActive={!!speakingAgentId}
                    />
                  )}
                </div>
              </div>

              {/* Bottom Thumbnail Strip in Portrait */}
              <div className="flex gap-3 overflow-x-auto pb-2 justify-center max-w-full">
                <div className="w-28 sm:w-36 shrink-0 aspect-[3/4]">
                  <UserVideoTile
                    isMuted={isMuted}
                    isCameraOn={isCameraOn}
                    isHandRaised={isHandRaised}
                    isUserSpeaking={isUserSpeaking}
                    audioLevel={userAudioLevel}
                    isPushToTalkActive={isPushToTalkActive}
                    isEchoShieldActive={!!speakingAgentId}
                  />
                </div>
                {arenaAgents.map((agent) => {
                  const handInfo = raisedHands.find(h => h.agentId === agent.id);
                  const isAgentHandRaised = !!handInfo && !agent.isMuted;
                  return (
                    <div key={agent.id} className="w-28 sm:w-36 shrink-0 aspect-[3/4]">
                      <MeetingTile
                        agent={agent}
                        status={speakingAgentId === agent.id && !agent.isMuted ? 'speaking' : isAgentHandRaised ? 'hand-raised' : 'idle'}
                        isSpeaking={speakingAgentId === agent.id && !agent.isMuted}
                        isThinking={thinkingAgentId === agent.id && !agent.isMuted}
                        isHandRaised={isAgentHandRaised}
                        handRaisedReason={handInfo?.reason}
                        isWaitingForHost={waitingForHostAgentId === agent.id && !agent.isMuted}
                        isMuted={Boolean(agent.isMuted)}
                        onRemove={() => removeAgent(agent.id)}
                        onToggleMute={() => toggleAgentMute(agent.id)}
                        onDirectMention={handleDirectMention}
                        onGrantFloor={() => handleGrantFloor(agent.id)}
                        onPromptToSpeak={() => handlePromptAgentToSpeak(agent)}
                        onEditPersonality={(a) => handleOpenPersonalityModal(a.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW MODE 3: Classic Conclave Oval Table View */}
          {meetingViewMode === 'table' && (
            <div className="w-full h-full relative flex items-center justify-center">
              <div className="absolute w-3/4 max-w-4xl h-44 bg-slate-900/80 rounded-[120px] border border-slate-800 shadow-2xl backdrop-blur-sm" />
              
              <div className="relative w-full max-w-4xl flex justify-center gap-4 sm:gap-6 flex-wrap z-10 p-4">
                {/* User at the head of the table */}
                <div className="w-32 sm:w-40 shrink-0 aspect-[3/4]">
                  <UserVideoTile
                    isMuted={isMuted}
                    isCameraOn={isCameraOn}
                    isHandRaised={isHandRaised}
                    isUserSpeaking={isUserSpeaking}
                    audioLevel={userAudioLevel}
                    liveTranscript={liveTranscript}
                    isPushToTalkActive={isPushToTalkActive}
                  />
                </div>

                {arenaAgents.map((agent) => {
                  const handInfo = raisedHands.find(h => h.agentId === agent.id);
                  const isAgentHandRaised = !!handInfo && !agent.isMuted;
                  return (
                    <div key={agent.id} className="w-32 sm:w-40 shrink-0 aspect-[3/4]">
                      <MeetingTile
                        agent={agent}
                        status={speakingAgentId === agent.id && !agent.isMuted ? 'speaking' : isAgentHandRaised ? 'hand-raised' : 'idle'}
                        isSpeaking={speakingAgentId === agent.id && !agent.isMuted}
                        isThinking={thinkingAgentId === agent.id && !agent.isMuted}
                        isHandRaised={isAgentHandRaised}
                        handRaisedReason={handInfo?.reason}
                        isWaitingForHost={waitingForHostAgentId === agent.id && !agent.isMuted}
                        isMuted={Boolean(agent.isMuted)}
                        audioLevel={speakerAudioLevel}
                        onRemove={() => removeAgent(agent.id)}
                        onToggleMute={() => toggleAgentMute(agent.id)}
                        onDirectMention={handleDirectMention}
                        onGrantFloor={() => handleGrantFloor(agent.id)}
                        onPromptToSpeak={() => handlePromptAgentToSpeak(agent)}
                        onEditPersonality={(a) => handleOpenPersonalityModal(a.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Closed Captions Subtitle Overlay */}
          <ClosedCaptions
            speakerName={captionData?.speaker || null}
            text={captionData?.text || null}
            visible={showCaptions}
          />
        </div>

        {/* Collapsible Transcript & Chat Input Drawer */}
        <AnimatePresence>
          {showChatDrawer && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 320, opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-slate-900 border-t border-slate-800 flex flex-col z-20 shrink-0"
            >
              {/* Drawer header */}
              <div className="px-5 py-2 border-b border-slate-800/80 flex items-center justify-between text-xs text-slate-400">
                <div className="flex items-center gap-2 font-semibold text-slate-300">
                  <MessageSquare className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Live Meeting Transcript</span>
                  {isDiscussing ? (
                    <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-full font-bold animate-pulse">
                      Live Debate In Progress
                    </span>
                  ) : (
                    <span className="text-[10px] bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
                      <GitCommit className="w-3 h-3 text-indigo-400" />
                      Debate Flow Connected
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] text-slate-500 hidden sm:inline">
                    {isMuted ? 'Mic is Muted (Click Unmute or hold Space)' : '🎙️ Mic is Live: Speak naturally!'}
                  </span>
                  <button 
                    onClick={() => setShowChatDrawer(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Chat Log Stream with Debate Flow Indicator */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-slate-500 text-xs">
                    Meeting transcript is empty. Speak into your microphone or type below to begin.
                  </div>
                ) : (
                  messages.map((msg) => {
                    const seqInfo = debateFlowMap.get(msg.id) || {
                      sequenceId: msg.id,
                      isDebateFlow: false,
                      isFirstInSequence: true,
                      isLastInSequence: true,
                      sequenceIndex: 1,
                      totalInSequence: 1,
                      currentAgentColor: getAgentColorInfo(msg.agentId)
                    };
                    const agent = availableAgents.find(a => a.id === msg.agentId);
                    const isCurrentlySpeaking = speakingAgentId === msg.agentId || speakingAgentId === 'all';
                    const isCurrentlyThinking = thinkingAgentId === msg.agentId || thinkingAgentId === 'all';
                    const isHovered = hoveredSequenceId === seqInfo.sequenceId;

                    return (
                      <DebateMessageItem
                        key={msg.id}
                        message={msg}
                        agent={agent}
                        sequenceInfo={seqInfo}
                        isCurrentlySpeaking={isCurrentlySpeaking}
                        isCurrentlyThinking={isCurrentlyThinking}
                        isHoveredSequence={isHovered}
                        onHoverSequence={setHoveredSequenceId}
                      />
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              {/* Chat Text Input Bar */}
              <div className="p-3 bg-slate-950/80 border-t border-slate-800 flex items-center gap-3">
                <input
                  type="text"
                  value={userInput}
                  onChange={(e) => setUserInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={
                    isMuted 
                      ? "Type a message or use @Name to address a specific agent..." 
                      : "Microphone is live — speak naturally or type here..."
                  }
                  className="flex-1 px-4 py-2 text-xs bg-slate-900 border border-slate-700 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!userInput.trim()}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-xl text-xs font-semibold transition-colors"
                >
                  Send
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* On-Screen Push-to-Talk Floating Alert */}
        <AnimatePresence>
          {isPushToTalkActive && (
            <motion.div
              initial={{ opacity: 0, y: 15, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.92 }}
              className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 bg-amber-500 text-slate-950 font-bold px-4 py-2 rounded-full shadow-2xl flex items-center gap-2.5 border-2 border-amber-300 ring-4 ring-amber-500/30 select-none pointer-events-none"
            >
              <div className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
              <span className="text-xs uppercase tracking-wider">
                Push-to-Talk Live
              </span>
              <span className="text-[10px] font-semibold bg-black/15 text-slate-950 px-2 py-0.5 rounded-full">
                Spacebar Held • Release to Send
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Zoom Bottom Meeting Control Toolbar */}
        <ZoomControlBar
          isMuted={isMuted}
          onToggleMute={toggleMute}
          isPushToTalkActive={isPushToTalkActive}
          onStartPushToTalk={startPushToTalk}
          onStopPushToTalk={stopPushToTalk}
          isCameraOn={isCameraOn}
          onToggleCamera={() => setIsCameraOn(!isCameraOn)}
          isHandRaised={isHandRaised}
          onToggleHand={() => setIsHandRaised(!isHandRaised)}
          viewMode={meetingViewMode}
          onChangeViewMode={setMeetingViewMode}
          showCaptions={showCaptions}
          onToggleCaptions={() => setShowCaptions(!showCaptions)}
          audioLevel={userAudioLevel}
          autoListen={autoListen}
          onToggleAutoListen={toggleAutoListen}
          ttsEnabled={useTTS}
          onToggleTTS={() => setUseTTS(!useTTS)}
          speechEngine={speechEngine}
          onToggleSpeechEngine={() => {
            const nextEngine = speechEngine === 'cloud' ? 'browser' : 'cloud';
            setSpeechEngine(nextEngine);
            setSpeechEnginePreference(nextEngine);
          }}
          splitThoughtStrategy={splitThoughtStrategy}
          onToggleSplitThoughtStrategy={() => {
            setSplitThoughtStrategy(prev => prev === 'wait-for-others' ? 'multi-response' : 'wait-for-others');
          }}
          onEndMeeting={endMeeting}
          onGenerateMinutes={handleGenerateMinutes}
          hasMessages={messages.length > 0}
          isGeneratingMinutes={isGeneratingMinutes}
          onOpenPersonalities={() => handleOpenPersonalityModal()}
          onOpenApiKeyModal={() => setIsApiKeyModalOpen(true)}
          hasQuotaWarning={Boolean(quotaExceededError)}
          areAllAiMuted={areAllAiMuted}
          mutedAiCount={mutedAiCount}
          totalAiCount={arenaAgents.length}
          onToggleMuteAllAi={toggleMuteAllAi}
        />
      </div>

      {/* --- Right Sidebar: File Library --- */}
      <div className="w-80 bg-slate-900 border-l border-slate-800 flex flex-col shadow-xl z-20 shrink-0">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-400" />
              <h2 className="text-sm font-bold text-white">Board Knowledge Base</h2>
              {files.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-950 text-indigo-300 border border-indigo-500/30">
                  {files.length}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">Documents analyzed by attendees</p>
          </div>
          <button 
            onClick={() => globalFileInputRef.current?.click()}
            className="p-1.5 bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/40 rounded-lg transition-colors flex items-center gap-1 text-xs font-semibold"
            title="Upload Document"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload</span>
          </button>
          <input 
            type="file" 
            multiple 
            ref={globalFileInputRef} 
            onChange={handleGlobalFileUpload} 
            accept=".html,.htm,.md,.markdown,.pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.csv,.tsv,.json,.txt,.xml,.yaml,.yml"
            className="hidden" 
          />
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {/* Quick Drop / Browse Card */}
          <div 
            onClick={() => globalFileInputRef.current?.click()}
            className="p-3 border border-dashed border-slate-800 hover:border-indigo-500/60 bg-slate-950/40 hover:bg-indigo-950/20 rounded-xl cursor-pointer transition-all text-center group"
          >
            <div className="w-7 h-7 rounded-lg bg-indigo-600/10 text-indigo-400 group-hover:bg-indigo-600/20 flex items-center justify-center mx-auto mb-1.5 transition-colors">
              <Upload className="w-3.5 h-3.5" />
            </div>
            <p className="text-xs font-semibold text-slate-300 group-hover:text-indigo-200">
              Upload Meeting Documents
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">
              Supports PDF, DOCX, PPTX, XLSX, HTML, MD
            </p>
            <div className="flex flex-wrap justify-center gap-1 mt-2">
              {['PDF', 'DOCX', 'PPTX', 'XLSX', 'HTML', 'MD'].map((ext) => (
                <span key={ext} className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[9px] font-mono text-slate-400">
                  {ext}
                </span>
              ))}
            </div>
          </div>

          {/* Upload progress indicator */}
          {isUploadingGlobalFiles && (
            <div className="p-3 bg-indigo-950/60 border border-indigo-500/40 rounded-xl flex items-center gap-2.5 animate-pulse text-xs">
              <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold text-indigo-200 block text-xs">Parsing Documents</span>
                <span className="text-[10px] text-indigo-300/80 truncate block">{uploadProgressText || 'Extracting structured data...'}</span>
              </div>
            </div>
          )}

          {files.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-xs px-2">
              <FileText className="w-8 h-8 mx-auto mb-2 opacity-30" />
              No documents added yet. Upload files or click "Meeting Notes" in the toolbar to generate deliverables.
            </div>
          ) : (
            files.map((file) => {
              const ext = file.fileType || file.name.split('.').pop()?.toLowerCase() || 'txt';
              const isPdf = ext === 'pdf';
              const isDocx = ext === 'docx' || ext === 'doc';
              const isPptx = ext === 'pptx' || ext === 'ppt';
              const isXlsx = ext === 'xlsx' || ext === 'xls' || ext === 'csv';
              const isHtml = ext === 'html' || ext === 'htm';
              const isMd = ext === 'md' || ext === 'markdown';

              let badgeStyle = 'bg-slate-800 text-slate-300 border-slate-700';
              let badgeLabel = ext.toUpperCase().slice(0, 5);
              let IconComp = FileText;

              if (isPdf) {
                badgeStyle = 'bg-rose-950/70 text-rose-300 border-rose-700/40';
                badgeLabel = 'PDF';
              } else if (isDocx) {
                badgeStyle = 'bg-sky-950/70 text-sky-300 border-sky-700/40';
                badgeLabel = 'DOCX';
              } else if (isPptx) {
                badgeStyle = 'bg-amber-950/70 text-amber-300 border-amber-700/40';
                badgeLabel = 'SLIDES';
                IconComp = Presentation;
              } else if (isXlsx) {
                badgeStyle = 'bg-emerald-950/70 text-emerald-300 border-emerald-700/40';
                badgeLabel = ext.toUpperCase();
                IconComp = FileSpreadsheet;
              } else if (isHtml) {
                badgeStyle = 'bg-cyan-950/70 text-cyan-300 border-cyan-700/40';
                badgeLabel = 'HTML';
                IconComp = FileCode;
              } else if (isMd) {
                badgeStyle = 'bg-indigo-950/70 text-indigo-300 border-indigo-700/40';
                badgeLabel = 'MD';
                IconComp = BookOpen;
              }

              return (
                <div 
                  key={file.id} 
                  className="p-3 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-indigo-500/40 transition-all text-xs flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      <div className={`p-1.5 rounded-lg border shrink-0 mt-0.5 ${badgeStyle}`}>
                        <IconComp className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider border ${badgeStyle}`}>
                            {badgeLabel}
                          </span>
                          {file.metadata?.pageCount && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              {file.metadata.pageCount} pgs
                            </span>
                          )}
                          {file.metadata?.slideCount && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              {file.metadata.slideCount} slides
                            </span>
                          )}
                          {file.metadata?.sheetCount && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              {file.metadata.sheetCount} sheets
                            </span>
                          )}
                        </div>
                        <h4 
                          onClick={() => setSelectedFileForPreview(file)}
                          className="font-semibold text-slate-200 truncate cursor-pointer hover:text-indigo-300 transition-colors mt-0.5 text-xs" 
                          title={file.name}
                        >
                          {file.name}
                        </h4>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button 
                        onClick={() => setSelectedFileForPreview(file)}
                        className="p-1 text-slate-400 hover:text-indigo-300 hover:bg-slate-800 rounded transition-colors"
                        title="View Document Details"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => handleDownloadFile(file)}
                        className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-colors"
                        title="Download file"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => handleDeleteFile(file.id)}
                        className="p-1 text-slate-500 hover:text-red-400 hover:bg-slate-800 rounded transition-colors"
                        title="Remove file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Metadata and summary */}
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>{file.createdBy === 'User' ? 'Uploaded by Host' : `Generated by ${file.createdBy}`}</span>
                    <span>{formatFileSize(file.size || file.content.length)}</span>
                  </div>

                  {/* Text snippet preview */}
                  <div 
                    onClick={() => setSelectedFileForPreview(file)}
                    className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 max-h-16 overflow-hidden cursor-pointer hover:border-slate-700 transition-colors text-[11px] font-mono leading-relaxed"
                  >
                    {file.content.slice(0, 150)}{file.content.length > 150 ? '...' : ''}
                  </div>

                  {/* File Card Actions: Analyze and explicit Remove button */}
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <button
                      onClick={() => handleAnalyzeFileWithBoard(file)}
                      className="py-1.5 px-2 rounded-lg bg-indigo-600/15 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      title="Direct attendees to focus on this document"
                    >
                      <Sparkles className="w-3 h-3 text-indigo-400" />
                      <span>Analyze</span>
                    </button>
                    <button
                      onClick={() => {
                        if (confirm(`Remove "${file.name}" from Boardroom Knowledge Base?`)) {
                          handleDeleteFile(file.id);
                        }
                      }}
                      className="py-1.5 px-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 hover:text-red-200 border border-red-500/30 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors group/rm"
                      title="Remove this document from the library"
                    >
                      <Trash2 className="w-3 h-3 text-red-400 group-hover/rm:text-red-200" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* --- Create / Edit Agent Modal --- */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4 sticky top-0 bg-slate-900 pb-2 z-10 border-b border-slate-800/80">
              <div>
                <h3 className="text-base font-bold text-white">
                  {editingAgentId ? 'Edit Agent Persona & Mood' : 'Add New Agent Persona'}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Calibrate speaking style, debate temperament, and verbosity for this attendee.
                </p>
              </div>
              <button 
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrEditAgent} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 font-semibold block mb-1">Name</label>
                  <input 
                    type="text" 
                    value={newAgentName} 
                    onChange={(e) => setNewAgentName(e.target.value)} 
                    placeholder="e.g. Rachel (CFO)" 
                    required 
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="text-slate-400 font-semibold block mb-1">Role / Function</label>
                  <input 
                    type="text" 
                    value={newAgentRole} 
                    onChange={(e) => setNewAgentRole(e.target.value)} 
                    placeholder="e.g. Chief Financial Officer" 
                    required 
                    className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-slate-400 font-semibold block mb-1">Voice Profile (Natural Speech)</label>
                <select
                  value={newAgentVoice}
                  onChange={(e) => setNewAgentVoice(e.target.value)}
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="Kore">Kore (Sharp, confident female)</option>
                  <option value="Fenrir">Fenrir (Deep, authoritative male)</option>
                  <option value="Charon">Charon (Measured, analytical male)</option>
                  <option value="Aoede">Aoede (Vibrant, expressive female)</option>
                  <option value="Puck">Puck (Crisp, technical neutral)</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 font-semibold block mb-1">Persona Description</label>
                <textarea 
                  value={newAgentDesc} 
                  onChange={(e) => setNewAgentDesc(e.target.value)} 
                  placeholder="Describe personality, priorities, debate style, and focus areas..." 
                  rows={2} 
                  required 
                  className="w-full p-2.5 bg-slate-950 border border-slate-800 rounded-lg text-white focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>

              {/* Mood Sliders for speaking style and debate personality */}
              <div className="pt-2 border-t border-slate-800">
                <AgentMoodSliders mood={newAgentMood} onChange={setNewAgentMood} />
              </div>

              {/* Proprietary Agent Knowledge Files */}
              <div className="pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between mb-1.5">
                  <div>
                    <label className="text-slate-300 font-semibold block">Proprietary Knowledge Files</label>
                    <span className="text-[10px] text-slate-500">Attach PDF, DOCX, PPTX, XLSX, HTML, or MD files exclusive to this agent.</span>
                  </div>
                  {isUploadingAgentFiles && (
                    <span className="text-[11px] text-indigo-400 flex items-center gap-1 animate-pulse">
                      <Loader2 className="w-3 h-3 animate-spin" /> Parsing...
                    </span>
                  )}
                </div>
                
                <input 
                  type="file" 
                  multiple 
                  ref={fileInputRef} 
                  onChange={handleFileUpload} 
                  accept=".html,.htm,.md,.markdown,.pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.csv,.tsv,.json,.txt,.xml,.yaml,.yml"
                  className="w-full text-slate-400 file:mr-3 file:py-1.5 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500 cursor-pointer"
                />

                {newAgentFiles.length > 0 && (
                  <div className="mt-2.5 space-y-1.5 max-h-36 overflow-y-auto">
                    {newAgentFiles.map((f, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                          <span className="text-slate-300 truncate max-w-[200px]" title={f.name}>{f.name}</span>
                          {f.metadata?.summary && (
                            <span className="text-[10px] text-slate-500 truncate">({f.metadata.summary})</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAgentFile(idx)}
                          className="p-1 text-slate-500 hover:text-red-400 rounded"
                          title="Remove file"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800 sticky bottom-0 bg-slate-900 pb-1">
                <div>
                  {editingAgentId && editingAgentId.startsWith('custom-') && (
                    <button
                      type="button"
                      onClick={() => {
                        deleteAgentFromRoster(editingAgentId);
                        setShowCreateModal(false);
                      }}
                      className="px-3 py-2 bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 rounded-lg font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove from Roster</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button 
                    type="button" 
                    onClick={() => setShowCreateModal(false)} 
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg font-semibold shadow-lg shadow-indigo-600/20"
                  >
                    {editingAgentId ? 'Save Persona & Mood' : 'Add to Roster'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Real-time Agent Personality & Voice Tuning Modal */}
      <AgentPersonalityModal
        isOpen={isPersonalityModalOpen}
        onClose={() => setIsPersonalityModalOpen(false)}
        agents={availableAgents}
        selectedAgentId={personalityModalAgentId}
        onSelectAgent={(id) => setPersonalityModalAgentId(id)}
        onUpdatePersonality={(agentId, updatedMood, updatedVoice) => {
          setArenaAgents((prev) =>
            prev.map((a) =>
              a.id === agentId
                ? {
                    ...a,
                    mood: updatedMood,
                    ...(updatedVoice ? { voice: updatedVoice } : {}),
                  }
                : a
            )
          );
          setAvailableAgents((prev) =>
            prev.map((a) =>
              a.id === agentId
                ? {
                    ...a,
                    mood: updatedMood,
                    ...(updatedVoice ? { voice: updatedVoice } : {}),
                  }
                : a
            )
          );
        }}
      />

      {/* Gemini API Key Switcher & Quota Management Modal */}
      <ApiKeyModal
        isOpen={isApiKeyModalOpen}
        onClose={() => {
          setIsApiKeyModalOpen(false);
          setQuotaExceededError(null);
        }}
        onSaveKey={handleSaveApiKey}
        currentKey={manualApiKey}
        isQuotaExceeded={Boolean(quotaExceededError)}
      />

      {/* Document Inspector & Preview Modal */}
      <FileViewerModal
        file={selectedFileForPreview}
        onClose={() => setSelectedFileForPreview(null)}
        onAnalyzeWithBoard={handleAnalyzeFileWithBoard}
        onDownload={handleDownloadFile}
        onDelete={handleDeleteFile}
      />
    </div>
  );
}

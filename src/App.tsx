import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Play,
  Square,
  MessageSquare,
  Trash2,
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
  Hand,
  Sliders,
  AlertTriangle,
  Eye,
  Loader2,
  Mic,
  MicOff,
  Pin,
  MonitorUp,
  Send,
  Camera,
  PenTool,
  Volume2,
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import {
  Agent,
  AgentMood,
  Message,
  GeneratedFile,
  MeetingViewMode,
  SidePanelTab,
  ParticipantStatus,
  RaisedHandInfo,
  MeetingPhase,
  ListenerCue,
  FloatingReaction,
} from './types';
import { INITIAL_AGENTS, DEFAULT_MOOD } from './data/initialAgents';
import {
  playAgentSpeech,
  stopAllSpeech,
  playHandRaiseChime,
  playReactionPop,
  subscribeSpeechState,
  isAnySpeechPlaying,
  getRecentAgentUtterances,
  clearRecentAgentUtterances,
  getSpeechEnginePreference,
  setSpeechEnginePreference,
  stripTtsAnnotationsForDisplay,
} from './utils/speech';
import {
  MeetingListener,
  isQuestionUtterance,
  isAgentQuestionDirectedAtHost,
} from './utils/recognition';
import { MeetingTile } from './components/MeetingTile';
import { UserVideoTile } from './components/UserVideoTile';
import { ZoomControlBar } from './components/ZoomControlBar';
import { ClosedCaptions } from './components/ClosedCaptions';
import { PresentationStage } from './components/PresentationStage';
import { DebateMessageItem } from './components/DebateMessageItem';
import { computeDebateFlowMap, getAgentColorInfo } from './utils/debateFlow';
import { AgentMoodSliders } from './components/AgentMoodSliders';
import { AgentPersonalityModal } from './components/AgentPersonalityModal';
import { FileViewerModal } from './components/FileViewerModal';
import { parseMultipleFiles, formatFileSize } from './utils/fileUploader';
import {
  getUniqueAvatarForAgent,
  ensureUniqueAvatars,
  getAgentMonogramProfile,
  isLegacyExternalAvatar,
} from './utils/avatars';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const CUSTOM_AGENTS_STORAGE_KEY = 'conclave_custom_agents';
const ROSTER_OVERRIDES_STORAGE_KEY = 'conclave_roster_overrides';
const ARENA_AGENT_IDS_STORAGE_KEY = 'conclave_arena_agent_ids';
const WHITEBOARD_STORAGE_KEY = 'conclave_whiteboard_v1';

const LEGACY_DEFAULT_NAMES = new Set([
  'Sarah (Sales)',
  'Sarah (Sales VP)',
  'Beppo (BPO)',
  'Beppo (BPO & Ops)',
  'Simone (SI)',
  'Simone (SI Partner)',
  'Mia (Marketing)',
  'Linus (CTO)',
]);

function isCustomAgent(agent: Pick<Agent, 'id' | 'isCustom'>): boolean {
  return Boolean(agent.isCustom || agent.id.startsWith('custom-'));
}

function persistRosterAgentsToStorage(agents: Agent[]): void {
  const customOnly = agents
    .filter((a) => isCustomAgent(a))
    .map(({ icon: _icon, ...rest }) => ({ ...rest, isCustom: true }));

  const standardOverrides = agents
    .filter((a) => !isCustomAgent(a))
    .map(({ icon: _icon, contextFiles: _cf, ...rest }) => rest);

  try {
    localStorage.setItem(ROSTER_OVERRIDES_STORAGE_KEY, JSON.stringify(standardOverrides));
  } catch {}

  try {
    localStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(customOnly));
    return;
  } catch {
    try {
      const trimmedCustom = customOnly.map((agent) => ({
        ...agent,
        contextFiles: (agent.contextFiles || []).map((f) => ({
          ...f,
          content: f.content ? f.content.slice(0, 20000) : '',
        })),
      }));
      localStorage.setItem(CUSTOM_AGENTS_STORAGE_KEY, JSON.stringify(trimmedCustom));
      return;
    } catch {
      try {
        localStorage.removeItem('conclave_messages');
        const compactCustom = customOnly.map((agent) => ({
          ...agent,
          contextFiles: (agent.contextFiles || []).map((f) => ({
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
    const ids = arenaAgents.map((a) => a.id);
    localStorage.setItem(ARENA_AGENT_IDS_STORAGE_KEY, JSON.stringify(ids));
  } catch {}
}

function loadInitialRosterAgents(): Agent[] {
  let base = ensureUniqueAvatars(INITIAL_AGENTS);

  try {
    const savedOverrides = localStorage.getItem(ROSTER_OVERRIDES_STORAGE_KEY);
    if (savedOverrides) {
      const parsedOverrides = JSON.parse(savedOverrides);
      if (Array.isArray(parsedOverrides)) {
        base = base.map((stdAgent) => {
          const override = parsedOverrides.find((o: any) => o && o.id === stdAgent.id);
          if (!override) return stdAgent;
          const cleanName =
            override.name && !LEGACY_DEFAULT_NAMES.has(override.name)
              ? override.name
              : stdAgent.name;
          const cleanAvatar = isLegacyExternalAvatar(override.avatarUrl)
            ? stdAgent.avatarUrl
            : override.avatarUrl || stdAgent.avatarUrl;
          return {
            ...stdAgent,
            ...override,
            name: cleanName,
            role: override.role || stdAgent.role,
            voiceStyle: override.voiceStyle || stdAgent.voiceStyle,
            avatarUrl: cleanAvatar,
            icon: stdAgent.icon || Bot,
          };
        });
      }
    }
  } catch {}

  try {
    const savedCustom = localStorage.getItem(CUSTOM_AGENTS_STORAGE_KEY);
    if (savedCustom) {
      const parsed = JSON.parse(savedCustom);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const rehydrated: Agent[] = parsed
          .filter((ca: any) => ca && ca.id && ca.name)
          .map((ca: any) => ({
            ...ca,
            avatarUrl: isLegacyExternalAvatar(ca.avatarUrl) ? undefined : ca.avatarUrl,
            icon: Bot,
            isCustom: true,
          }));
        const combined = [...base];
        for (const ca of rehydrated) {
          const existingIdx = combined.findIndex((a) => a.id === ca.id);
          if (existingIdx >= 0) {
            combined[existingIdx] = ca;
          } else {
            combined.push(ca);
          }
        }
        return ensureUniqueAvatars(combined);
      }
    }
  } catch {}

  return ensureUniqueAvatars(base);
}

function generateHandRaiseReason(
  agent: Agent,
  lastSpeaker?: string,
  sharedFilesCount: number = 0
): string {
  const role = (agent.role || '').toLowerCase();

  if (
    lastSpeaker &&
    lastSpeaker !== 'You' &&
    lastSpeaker !== 'System' &&
    !lastSpeaker.includes(agent.name.split(' ')[0])
  ) {
    const temp = agent.mood?.temperament ?? 50;
    if (temp >= 65) {
      return `Wants to push back on ${lastSpeaker.split(' ')[0]}'s point`;
    }
    if (temp <= 35) {
      return `Wants to build on ${lastSpeaker.split(' ')[0]}'s idea`;
    }
  }

  if (
    sharedFilesCount > 0 &&
    (agent.isCustom || !['sales-expert', 'tholons-agent', 'deloitte-si'].includes(agent.id))
  ) {
    return `Has ${agent.role} notes on shared materials`;
  }

  if (role.includes('sales') || role.includes('revenue') || role.includes('cro')) {
    return 'Has live pipeline & customer pushback notes';
  }
  if (role.includes('operation') || role.includes('bpo') || role.includes('delivery')) {
    return 'Wants to flag operational ramp & SLA timelines';
  }
  if (role.includes('architect') || role.includes('si') || role.includes('compliance')) {
    return 'Wants to address architecture & data governance';
  }
  if (role.includes('engineer') || role.includes('cto') || role.includes('tech')) {
    return 'Has latency & engineering trade-off feedback';
  }
  if (role.includes('cfo') || role.includes('finance')) {
    return 'Wants to review unit economics & payback';
  }
  if (role.includes('market') || role.includes('brand') || role.includes('growth')) {
    return 'Has positioning & adoption feedback';
  }
  if (agent.role && agent.role.trim()) {
    return `Wants to add ${agent.role} perspective`;
  }
  return 'Wants to jump in';
}

function getAgentNameAndRoleTokens(agent: Agent): {
  nameTokens: string[];
  roleTokens: string[];
  domainTokens: string[];
} {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'are', 'was', 'were',
    'has', 'have', 'had', 'will', 'would', 'could', 'should', 'can', 'may', 'might', 'focus',
    'focuses', 'focused', 'prioritizes', 'expert', 'lead', 'chief', 'head', 'partner', 'officer',
    'senior', 'global', 'director', 'manager', 'vp', 'agent', 'custom', 'dr', 'mr', 'mrs', 'ms', 'prof',
  ]);

  const rawNameTokens = agent.name
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['dr', 'mr', 'mrs', 'ms', 'prof', 'vp'].includes(w));

  const rawRoleTokens = agent.role
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/[\s,/&-]+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w));

  const descWords = (agent.description || '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));

  const fileWords = (agent.contextFiles || [])
    .flatMap((f) =>
      `${f.name} ${f.metadata?.summary || ''}`
        .toLowerCase()
        .replace(/[^\w\s-]/g, ' ')
        .split(/\s+/)
    )
    .filter((w) => w.length >= 4 && !stopWords.has(w));

  return {
    nameTokens: Array.from(new Set(rawNameTokens)),
    roleTokens: Array.from(new Set(rawRoleTokens)),
    domainTokens: Array.from(new Set([...rawRoleTokens, ...descWords, ...fileWords])),
  };
}

function scoreAgentRelevance(
  text: string,
  agent: Agent,
  sharedFiles: GeneratedFile[] = [],
  recentHistory: Message[] = []
): number {
  const { nameTokens, roleTokens, domainTokens } = getAgentNameAndRoleTokens(agent);
  const lowerText = (text || '').toLowerCase();
  const prevAgentMsg = [...recentHistory]
    .reverse()
    .find((m) => m.agentId !== 'user' && m.agentId !== 'system');

  let score = 0;

  for (const nt of nameTokens) {
    if (new RegExp(`\\b${nt}\\b`, 'i').test(lowerText)) score += 50;
  }
  for (const rt of roleTokens) {
    if (new RegExp(`\\b${rt}\\b`, 'i').test(lowerText)) score += 35;
  }
  for (const dt of domainTokens) {
    if (dt.length >= 3 && new RegExp(`\\b${dt}`, 'i').test(lowerText)) score += 12;
  }

  if (prevAgentMsg && prevAgentMsg.agentId !== agent.id) {
    const prevLower = prevAgentMsg.text.toLowerCase();
    for (const nt of nameTokens) {
      if (new RegExp(`\\b${nt}\\b`, 'i').test(prevLower)) score += 30;
    }
    for (const rt of roleTokens) {
      if (new RegExp(`\\b${rt}\\b`, 'i').test(prevLower)) score += 18;
    }
  }

  if (sharedFiles.length > 0) {
    const sharedText = sharedFiles
      .map((f) => `${f.name} ${f.metadata?.summary || ''} ${f.content.slice(0, 1500)}`)
      .join(' ')
      .toLowerCase();
    let fileMatches = 0;
    for (const dt of domainTokens) {
      if (dt.length >= 4 && sharedText.includes(dt)) fileMatches++;
    }
    score += Math.min(25, fileMatches * 5);
  }

  const hasSpokenRecently = recentHistory.slice(-6).some((m) => m.agentId === agent.id);
  if (!hasSpokenRecently) score += 10;

  return score;
}

function detectCalledAgents(
  text: string,
  arenaAgents: Agent[],
  sharedFiles: GeneratedFile[] = [],
  recentHistory: Message[] = []
): { called: Agent[]; remaining: Agent[] } {
  const activeUnmuted = arenaAgents.filter((a) => !a.isMuted);
  if (!text || activeUnmuted.length === 0) {
    return { called: [], remaining: [...activeUnmuted] };
  }
  const clean = text.toLowerCase();

  const atMentioned = activeUnmuted.filter((agent) => {
    const { nameTokens, roleTokens } = getAgentNameAndRoleTokens(agent);
    const idSlug = agent.id.toLowerCase();
    if (clean.includes(`@${idSlug}`)) return true;
    if (nameTokens.some((t) => clean.includes(`@${t}`))) return true;
    if (roleTokens.some((t) => clean.includes(`@${t}`))) return true;
    return false;
  });

  if (atMentioned.length > 0) {
    const remaining = activeUnmuted
      .filter((a) => !atMentioned.some((m) => m.id === a.id))
      .sort(
        (a, b) =>
          scoreAgentRelevance(text, b, sharedFiles, recentHistory) -
          scoreAgentRelevance(text, a, sharedFiles, recentHistory)
      );
    return { called: atMentioned, remaining };
  }

  const nameOrRoleMatched = activeUnmuted.filter((agent) => {
    const { nameTokens, roleTokens } = getAgentNameAndRoleTokens(agent);
    if (nameTokens.some((nt) => new RegExp(`\\b${nt}\\b`, 'i').test(clean))) return true;
    if (roleTokens.some((rt) => new RegExp(`\\b${rt}\\b`, 'i').test(clean))) return true;
    return false;
  });

  const groupKeywords = [
    'everyone',
    'team',
    'conclave',
    'all of you',
    'anybody',
    'somebody',
    'all',
    'board',
    'folks',
  ];
  const isGroupAddress = groupKeywords.some((k) => new RegExp(`\\b${k}\\b`, 'i').test(clean));

  if (nameOrRoleMatched.length > 0 && !isGroupAddress) {
    const remaining = activeUnmuted
      .filter((a) => !nameOrRoleMatched.some((m) => m.id === a.id))
      .sort(
        (a, b) =>
          scoreAgentRelevance(text, b, sharedFiles, recentHistory) -
          scoreAgentRelevance(text, a, sharedFiles, recentHistory)
      );
    return { called: nameOrRoleMatched, remaining };
  }

  const sortedByRelevance = [...activeUnmuted].sort(
    (a, b) =>
      scoreAgentRelevance(text, b, sharedFiles, recentHistory) -
      scoreAgentRelevance(text, a, sharedFiles, recentHistory)
  );

  return { called: [], remaining: sortedByRelevance };
}

function splitIntoCompleteResponses(text: string, maxWords = 52): string[] {
  if (!text || !text.trim()) return ['|mhm| I agree with that direction.'];

  let cleaned = text.trim().replace(/```[\s\S]*?```/g, '').trim();
  if (!cleaned) return ['|mhm| I agree with that direction.'];

  cleaned = cleaned.replace(/(\d+)\.(\d+)/g, '$1__DOT__$2');
  const abbrRegex =
    /\b(e\.g|i\.e|vs|etc|mr|mrs|ms|dr|prof|inc|corp|ltd|co|dept|approx|no|q1|q2|q3|q4|u\.s|u\.k)\./gi;
  cleaned = cleaned.replace(abbrRegex, (match) => match.replace(/\./g, '__DOT__'));

  const rawParts = cleaned.split(/([.!?]+(?:\s+|\n+|$))/);
  const rawSentences: string[] = [];

  for (let i = 0; i < rawParts.length; i += 2) {
    const textPart = rawParts[i] || '';
    const punctPart = rawParts[i + 1] || '';
    const combined = (textPart + punctPart).trim();
    if (combined) {
      rawSentences.push(combined.replace(/__DOT__/g, '.'));
    }
  }

  const validSentences: string[] = [];
  for (const s of rawSentences) {
    let t = s.trim();
    if (!t) continue;
    if (!/[.!?]$/.test(t)) t += '.';
    validSentences.push(t);
  }

  if (validSentences.length === 0) {
    return [cleaned.replace(/__DOT__/g, '.')];
  }

  const responses: string[] = [];
  let currentGroup: string[] = [];
  let currentWordCount = 0;

  for (const sentence of validSentences) {
    const wordsInSentence = sentence.split(/\s+/).filter(Boolean).length;
    if (wordsInSentence === 0) continue;

    if (currentGroup.length === 0) {
      currentGroup.push(sentence);
      currentWordCount = wordsInSentence;
      if (currentWordCount >= 44) {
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
            .map((id: string) => allRoster.find((a) => a.id === id))
            .filter((a): a is Agent => Boolean(a));
          if (matched.length > 0 || parsedIds.length === 0) {
            return matched;
          }
        }
      }
    } catch {}
    const defaultStandard = allRoster.filter((a) => !isCustomAgent(a)).slice(0, 3);
    const customCreated = allRoster.filter((a) => isCustomAgent(a));
    return [...defaultStandard, ...customCreated];
  });

  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('conclave_messages');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((m: any) => ({ ...m, timestamp: new Date(m.timestamp), isStreaming: false }));
        }
      } catch {}
    }
    const defaultRoundId = 'round-init';
    const baseTime = Date.now() - 1000 * 60 * 3;
    return [
      {
        id: 'init-agenda',
        agentId: 'user',
        agentName: 'Frank (Host)',
        text: 'Quarterly Strategy & Expansion: Let’s align on European scaling velocity, sovereign cloud readiness, and vendor consolidation.',
        timestamp: new Date(baseTime),
      },
      {
        id: 'init-sarah',
        agentId: 'sales-expert',
        agentName: 'Sarah Chen',
        text: 'North American enterprise velocity is up 34%, Frank, but three flagship European deals are paused on local data residency sign-off. If we clear sovereign hosting this month, we unlock $4.2M in late-stage ARR.',
        timestamp: new Date(baseTime + 1000 * 20),
        roundId: defaultRoundId,
        sequenceIndex: 1,
        respondingTo: 'Frank (Host)',
      },
      {
        id: 'init-beppo',
        agentId: 'tholons-agent',
        agentName: 'Beppo Moretti',
        text: 'Yeah, Sarah is spot-on about the regional bottleneck. Our Krakow and Manila delivery audits showed fragmented tier-2 vendor contracts doubled onboarding times, so consolidating onto two regional partners should happen first.',
        timestamp: new Date(baseTime + 1000 * 45),
        roundId: defaultRoundId,
        sequenceIndex: 2,
        respondingTo: 'Sarah Chen',
      },
      {
        id: 'init-simone',
        agentId: 'deloitte-si',
        agentName: 'Simone Baptiste',
        text: 'Building on Beppo’s audit and Sarah’s residency blocker, we can roll out a federated Frankfurt data plane in six weeks. That unblocks EU legal reviews immediately while operations consolidates vendor SLAs.',
        timestamp: new Date(baseTime + 1000 * 70),
        roundId: defaultRoundId,
        sequenceIndex: 3,
        respondingTo: 'Beppo Moretti',
      },
    ];
  });

  const [files, setFiles] = useState<GeneratedFile[]>(() => {
    const saved = localStorage.getItem('conclave_files');
    if (saved) {
      try {
        return JSON.parse(saved).map((f: any) => ({ ...f, createdAt: new Date(f.createdAt) }));
      } catch {}
    }
    return [];
  });

  const [whiteboardContent, setWhiteboardContent] = useState<string>(() => {
    return (
      localStorage.getItem(WHITEBOARD_STORAGE_KEY) ||
      `# Q4 Team Working Session — Shared Whiteboard\n\n- Goal: Unblock $4.2M EU Enterprise ARR while protecting gross margin\n- Proposal 1: 6-week Frankfurt sovereign cloud deployment (Simone)\n- Proposal 2: Consolidate tier-2 regional delivery vendors (Beppo)\n- Open Question: What payback ceiling do we enforce on Q4 expansion spend?`
    );
  });

  const [presentedFile, setPresentedFile] = useState<GeneratedFile | null>(null);
  const [isSynthesizingWhiteboard, setIsSynthesizingWhiteboard] = useState(false);

  const [task, setTask] = useState(
    'Quarterly Strategy & Expansion: Review international scaling, sovereign cloud readiness, and operational velocity.'
  );
  const [userInput, setUserInput] = useState('');
  const [meetingViewMode, setMeetingViewMode] = useState<MeetingViewMode>('gallery');
  const [activeSideTab, setActiveSideTab] = useState<SidePanelTab>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [pinnedAgentId, setPinnedAgentId] = useState<string | null>(null);
  const [splitThoughtStrategy, setSplitThoughtStrategy] = useState<'wait-for-others' | 'multi-response'>('wait-for-others');

  // Meeting & Voice states
  const [isDiscussing, setIsDiscussing] = useState(false);
  const isDiscussingRef = useRef(false);
  const streamAbortRef = useRef<AbortController | null>(null);

  const [speakingAgentId, setSpeakingAgentId] = useState<string | null>(null);
  const [thinkingAgentId, setThinkingAgentId] = useState<string | null>(null);
  const [waitingForHostAgentId, setWaitingForHostAgentId] = useState<string | null>(null);
  const [speechEngine, setSpeechEngine] = useState<'cloud' | 'browser'>(() => {
    const p = getSpeechEnginePreference();
    return p === 'browser' ? 'browser' : 'cloud';
  });
  const [apiAlertMessage, setApiAlertMessage] = useState<string | null>(null);

  // Google Meet Audio, Video, Reactions & Listener Cues
  const [isMuted, setIsMuted] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const [raisedHands, setRaisedHands] = useState<RaisedHandInfo[]>([]);
  const [listenerCues, setListenerCues] = useState<Record<string, ListenerCue>>({});
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);

  const [showCaptions, setShowCaptions] = useState(true);
  const [autoListen, setAutoListen] = useState(false);
  const [useTTS, setUseTTS] = useState(true);
  const [userAudioLevel, setUserAudioLevel] = useState(0);
  const [speakerAudioLevel, setSpeakerAudioLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [captionData, setCaptionData] = useState<{ speaker: string; text: string } | null>(null);
  const [isGeneratingMinutes, setIsGeneratingMinutes] = useState(false);

  // Push-to-Talk & Personality Modal
  const [isPushToTalkActive, setIsPushToTalkActive] = useState(false);
  const isPushToTalkActiveRef = useRef(false);
  const [isPersonalityModalOpen, setIsPersonalityModalOpen] = useState(false);
  const [personalityModalAgentId, setPersonalityModalAgentId] = useState<string>('');

  // Gemini 4 Capabilities
  const [useSearch, setUseSearch] = useState(false);
  const [useThinking, setUseThinking] = useState(false);
  const [hoveredSequenceId, setHoveredSequenceId] = useState<string | null>(null);
  const [_meetingPhase, setMeetingPhase] = useState<MeetingPhase>('kickoff');
  const [hostName, setHostName] = useState('Frank');
  const [floorStatus, setFloorStatus] = useState<{
    status: 'speaking' | 'holding';
    remaining?: number;
    total?: number;
    isQuestion?: boolean;
    text: string;
  } | null>(null);

  // Custom Portrait Generation State
  const [generatingPortraitIds, setGeneratingPortraitIds] = useState<Record<string, boolean>>({});
  const [isGeneratingModalPortrait, setIsGeneratingModalPortrait] = useState(false);

  // Create / Edit Agent Modal States
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentRole, setNewAgentRole] = useState('');
  const [newAgentDesc, setNewAgentDesc] = useState('');
  const [newAgentVoice, setNewAgentVoice] = useState('Kore');
  const [newAgentVoiceStyle, setNewAgentVoiceStyle] = useState('');
  const [newAgentAvatarUrl, setNewAgentAvatarUrl] = useState<string | undefined>(undefined);
  const [newAgentFiles, setNewAgentFiles] = useState<{
    name: string;
    content: string;
    fileType?: string;
    size?: number;
    metadata?: any;
  }[]>([]);
  const [newAgentMood, setNewAgentMood] = useState<AgentMood>(DEFAULT_MOOD);

  // File Management
  const [selectedFileForPreview, setSelectedFileForPreview] = useState<GeneratedFile | null>(null);
  const [isUploadingGlobalFiles, setIsUploadingGlobalFiles] = useState(false);
  const [isUploadingAgentFiles, setIsUploadingAgentFiles] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [isDraggingFileOverStage, setIsDraggingFileOverStage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const globalFileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const listenerRef = useRef<MeetingListener | null>(null);

  // Live Refs for Async Turn Engine
  const messagesRef = useRef<Message[]>(messages);
  messagesRef.current = messages;

  const arenaAgentsRef = useRef<Agent[]>(arenaAgents);
  arenaAgentsRef.current = arenaAgents;

  const availableAgentsRef = useRef<Agent[]>(availableAgents);
  availableAgentsRef.current = availableAgents;

  const filesRef = useRef<GeneratedFile[]>(files);
  filesRef.current = files;

  const presentedFileRef = useRef<GeneratedFile | null>(presentedFile);
  presentedFileRef.current = presentedFile;

  const whiteboardContentRef = useRef<string>(whiteboardContent);
  whiteboardContentRef.current = whiteboardContent;

  const meetingViewModeRef = useRef<MeetingViewMode>(meetingViewMode);
  meetingViewModeRef.current = meetingViewMode;

  const activeSideTabRef = useRef<SidePanelTab>(activeSideTab);
  activeSideTabRef.current = activeSideTab;

  const taskRef = useRef<string>(task);
  taskRef.current = task;

  const useTTSRef = useRef<boolean>(useTTS);
  useTTSRef.current = useTTS;

  const speechEngineRef = useRef<'cloud' | 'browser'>(speechEngine);
  speechEngineRef.current = speechEngine;

  const useSearchRef = useRef<boolean>(useSearch);
  useSearchRef.current = useSearch;

  const useThinkingRef = useRef<boolean>(useThinking);
  useThinkingRef.current = useThinking;

  const splitThoughtStrategyRef = useRef<'wait-for-others' | 'multi-response'>(splitThoughtStrategy);
  splitThoughtStrategyRef.current = splitThoughtStrategy;

  const hostNameRef = useRef<string>(hostName);
  hostNameRef.current = hostName;

  const startDiscussionRef = useRef<(startingMessages?: Message[], specificAgents?: Agent[]) => Promise<void>>(
    async () => {}
  );

  const debateFlowMap = useMemo(() => computeDebateFlowMap(messages), [messages]);

  const isAgentInActiveCall = useCallback((agentId: string): boolean => {
    return arenaAgentsRef.current.some((a) => a.id === agentId);
  }, []);

  const isAgentUnmutedInActiveCall = useCallback((agentId: string): boolean => {
    return arenaAgentsRef.current.some((a) => a.id === agentId && !a.isMuted);
  }, []);

  const mutedAiCount = useMemo(() => arenaAgents.filter((a) => a.isMuted).length, [arenaAgents]);
  const areAllAiMuted = useMemo(
    () => arenaAgents.length > 0 && arenaAgents.every((a) => a.isMuted),
    [arenaAgents]
  );

  // Persist roster, active call, transcript, files, and whiteboard
  useEffect(() => {
    persistRosterAgentsToStorage(availableAgents);
  }, [availableAgents]);

  useEffect(() => {
    persistArenaAgentIdsToStorage(arenaAgents);
  }, [arenaAgents]);

  useEffect(() => {
    try {
      localStorage.setItem('conclave_messages', JSON.stringify(messages));
    } catch {}
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem('conclave_files', JSON.stringify(files));
    } catch {}
  }, [files]);

  useEffect(() => {
    try {
      localStorage.setItem(WHITEBOARD_STORAGE_KEY, whiteboardContent);
    } catch {}
  }, [whiteboardContent]);

  // Clear unread chat indicator when chat drawer opens
  useEffect(() => {
    if (activeSideTab === 'chat') {
      setUnreadChatCount(0);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  }, [activeSideTab]);

  useEffect(() => {
    if (activeSideTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, speakingAgentId, thinkingAgentId, activeSideTab]);

  // Expire temporary listener cues & floating reactions automatically
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setListenerCues((prev) => {
        let changed = false;
        const next: Record<string, ListenerCue> = {};
        for (const [k, v] of Object.entries(prev) as [string, ListenerCue][]) {
          if (v.expiresAt > now) {
            next[k] = v;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setFloatingReactions((prev) => {
        const filtered = prev.filter((r) => now - r.createdAt < 3400);
        return filtered.length !== prev.length ? filtered : prev;
      });
    }, 500);
    return () => clearInterval(timer);
  }, []);

  // Initialize Speech Recognition Listener & anti-echo gate
  useEffect(() => {
    listenerRef.current = new MeetingListener();
    const unsubscribe = subscribeSpeechState((isSpeaking, spokenText) => {
      listenerRef.current?.setAgentSpeaking(isSpeaking, spokenText);
      if (isSpeaking) {
        setUserAudioLevel(0);
        setIsUserSpeaking(false);
      }
    });
    return () => {
      unsubscribe();
      listenerRef.current?.stop();
      stopAllSpeech();
      streamAbortRef.current?.abort();
    };
  }, []);

  const handleToggleSideTab = useCallback((tab: Exclude<SidePanelTab, null>) => {
    setActiveSideTab((prev) => (prev === tab ? null : tab));
  }, []);

  const handleSendReaction = useCallback(
    (emoji: string, senderName?: string, agentId?: string) => {
      const reaction: FloatingReaction = {
        id: `${Date.now()}-${Math.random()}`,
        senderName: senderName || hostNameRef.current || 'You',
        agentId,
        emoji,
        xPercent: 18 + Math.random() * 58,
        createdAt: Date.now(),
      };
      setFloatingReactions((prev) => [...prev.slice(-10), reaction]);
      if (!agentId) {
        playReactionPop();
      }
    },
    []
  );

  const triggerOrganicListenerCues = useCallback((speaker: Agent, spokenText: string) => {
    const activeListeners = arenaAgentsRef.current.filter(
      (a) => a.id !== speaker.id && !a.isMuted
    );
    if (activeListeners.length === 0) return;

    const shuffled = [...activeListeners].sort(() => Math.random() - 0.5).slice(0, 2);
    const now = Date.now();
    const nextCues: Record<string, ListenerCue> = {};

    shuffled.forEach((listener, index) => {
      const temp = listener.mood?.temperament ?? 50;
      let cue: ListenerCue;
      if (temp >= 68) {
        cue = {
          agentId: listener.id,
          cue: 'countering',
          emoji: '🤔',
          label: 'Weighing trade-off',
          expiresAt: now + 4600 + index * 600,
        };
      } else if (temp <= 38) {
        cue = {
          agentId: listener.id,
          cue: 'agreeing',
          emoji: '👍',
          label: `Nodding with ${speaker.name.split(' ')[0]}`,
          expiresAt: now + 4600 + index * 600,
        };
      } else {
        cue = {
          agentId: listener.id,
          cue: 'nodding',
          emoji: '💡',
          label: 'Following closely',
          expiresAt: now + 4400 + index * 600,
        };
      }
      nextCues[listener.id] = cue;
    });

    setListenerCues((prev) => ({ ...prev, ...nextCues }));

    // Occasional organic floating emoji reaction from an engaged colleague
    if (activeListeners.length > 0 && spokenText.length > 45 && Math.random() < 0.42) {
      const reactor = shuffled[0];
      const temp = reactor.mood?.temperament ?? 50;
      const emoji = temp >= 68 ? '🤔' : temp <= 38 ? '👍' : '🎯';
      setTimeout(() => {
        if (isDiscussingRef.current && isAgentUnmutedInActiveCall(reactor.id)) {
          handleSendReaction(emoji, reactor.name.split(' ')[0], reactor.id);
        }
      }, 950);
    }
  }, [handleSendReaction, isAgentUnmutedInActiveCall]);

  // Immediately cut off any ongoing agent speech/stream and wipe the response backlog clean
  const interruptAndClearBacklog = useCallback(() => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    stopAllSpeech();
    isDiscussingRef.current = false;
    setIsDiscussing(false);
    setSpeakingAgentId(null);
    setThinkingAgentId(null);
    setWaitingForHostAgentId(null);
    setRaisedHands([]);
    setListenerCues({});
    setCaptionData(null);
    setSpeakerAudioLevel(0);
    listenerRef.current?.setAgentSpeaking(false);
  }, []);

  const handleUserFinalSpeech = useCallback(
    (text: string, _isQuestion: boolean = false) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (listenerRef.current?.isAcousticEcho(trimmed)) return;

      const trimmedClean = trimmed.toLowerCase().replace(/[^\w\s]/g, ' ').trim();
      const candidateWords = trimmedClean.split(/\s+/).filter((w) => w.length > 2);

      const recentUtterances = getRecentAgentUtterances();
      const isRecentUtteranceEcho = recentUtterances.some((utt) => {
        const uttClean = utt.toLowerCase().replace(/[^\w\s]/g, ' ').trim();
        if (
          trimmedClean.length > 4 &&
          (uttClean.includes(trimmedClean) || trimmedClean.includes(uttClean))
        ) {
          return true;
        }
        if (candidateWords.length >= 2) {
          const uttWords = new Set(uttClean.split(/\s+/).filter((w) => w.length > 2));
          const matched = candidateWords.filter((w) => uttWords.has(w)).length;
          if (matched / candidateWords.length >= 0.45) return true;
        }
        return false;
      });
      if (isRecentUtteranceEcho) return;

      const recentAgentMsgs = messagesRef.current.slice(-6);
      const isMessageEcho = recentAgentMsgs.some((msg) => {
        if (msg.agentId === 'user' || msg.agentId === 'system') return false;
        const msgClean = msg.text.toLowerCase().replace(/[^\w\s]/g, ' ').trim();
        if (
          trimmedClean.length > 5 &&
          (msgClean.includes(trimmedClean) || trimmedClean.includes(msgClean))
        ) {
          return true;
        }
        if (candidateWords.length >= 2) {
          const msgWords = new Set(msgClean.split(/\s+/).filter((w) => w.length > 2));
          const matched = candidateWords.filter((w) => msgWords.has(w)).length;
          if (matched / candidateWords.length >= 0.45) return true;
        }
        return false;
      });
      if (isMessageEcho) return;

      interruptAndClearBacklog();
      setIsUserSpeaking(false);
      setLiveTranscript('');
      setFloorStatus(null);

      const newUserMsg: Message = {
        id: Date.now().toString(),
        agentId: 'user',
        agentName: `${hostNameRef.current} (Host)`,
        text: trimmed,
        timestamp: new Date(),
      };

      const updated = [...messagesRef.current, newUserMsg];
      messagesRef.current = updated;
      setMessages(updated);
      startDiscussionRef.current(updated);
    },
    [interruptAndClearBacklog]
  );

  const startListening = async () => {
    if (!listenerRef.current) return;
    setIsUserSpeaking(false);
    await listenerRef.current.start(
      (transcript) => {
        interruptAndClearBacklog();
        setLiveTranscript(transcript);
        setIsUserSpeaking(true);
        setCaptionData({ speaker: `${hostNameRef.current} (Host)`, text: transcript });
      },
      (silenceText, isQuestion) => {
        handleUserFinalSpeech(silenceText, isQuestion);
      },
      (level) => {
        setUserAudioLevel(level);
        if (level > 0.08) setIsUserSpeaking(true);
      },
      () => {
        interruptAndClearBacklog();
        setIsUserSpeaking(true);
        setFloorStatus({
          status: 'speaking',
          text: `${hostNameRef.current} is speaking — team listening...`,
        });
      },
      (remainingSec, totalSec, isQuestion) => {
        if (remainingSec > 0) {
          setFloorStatus({
            status: 'holding',
            remaining: remainingSec,
            total: totalSec,
            isQuestion,
            text: isQuestion
              ? `Answering in ${remainingSec.toFixed(1)}s (press Enter to send now)`
              : `Holding floor for ${hostNameRef.current}: ${remainingSec.toFixed(1)}s`,
          });
        } else {
          setFloorStatus(null);
        }
      }
    );
  };

  const stopListening = () => {
    if (listenerRef.current) {
      const remaining = listenerRef.current.stop();
      if (remaining.trim()) {
        handleUserFinalSpeech(remaining, isQuestionUtterance(remaining));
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

  const startPushToTalk = useCallback(async () => {
    if (isPushToTalkActiveRef.current) return;
    isPushToTalkActiveRef.current = true;
    setIsPushToTalkActive(true);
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

  const toggleMute = async () => {
    const newMuteState = !isMuted;
    setIsMuted(newMuteState);
    if (!newMuteState) {
      await startListening();
    } else {
      stopListening();
    }
  };

  const toggleAutoListen = () => {
    const next = !autoListen;
    setAutoListen(next);
    if (next && isMuted) {
      toggleMute();
    }
  };

  // Spacebar Push-to-Talk & Enter Instant Floor Flush
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
        return;
      }
      if (e.code === 'Enter' && listenerRef.current && floorStatus) {
        e.preventDefault();
        listenerRef.current.flushNow();
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        startPushToTalk();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        stopPushToTalk();
      }
    };

    const handleWindowBlur = () => {
      if (isPushToTalkActiveRef.current) stopPushToTalk();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [startPushToTalk, stopPushToTalk, floorStatus]);

  const handleOpenPersonalityModal = useCallback(
    (agentId?: string) => {
      const targetId = agentId || arenaAgents[0]?.id || availableAgents[0]?.id;
      if (targetId) {
        setPersonalityModalAgentId(targetId);
        setIsPersonalityModalOpen(true);
      }
    },
    [arenaAgents, availableAgents]
  );

  const handleUpdatePersonality = useCallback(
    (agentId: string, updatedMood: AgentMood, updatedVoice?: string) => {
      setAvailableAgents((prev) => {
        const next = prev.map((a) =>
          a.id === agentId
            ? { ...a, mood: updatedMood, ...(updatedVoice ? { voice: updatedVoice } : {}) }
            : a
        );
        availableAgentsRef.current = next;
        persistRosterAgentsToStorage(next);
        return next;
      });
      setArenaAgents((prev) => {
        const next = prev.map((a) =>
          a.id === agentId
            ? { ...a, mood: updatedMood, ...(updatedVoice ? { voice: updatedVoice } : {}) }
            : a
        );
        arenaAgentsRef.current = next;
        return next;
      });
    },
    []
  );

  // On-demand photorealistic 16:9 webcam portrait generation via /api/generate-avatar
  const handleGenerateAgentPortrait = useCallback(async (agent: Agent) => {
    setGeneratingPortraitIds((prev) => ({ ...prev, [agent.id]: true }));
    setApiAlertMessage(null);
    try {
      const res = await fetch('/api/generate-avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: agent.name,
          role: agent.role,
          description: agent.description,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.imageUrl) {
        const status = res.status;
        if (status === 403 || status === 429) {
          setApiAlertMessage(
            `${data.error || 'Portrait generation requires a billing-enabled API key.'} Check the Settings > Secrets panel.`
          );
        } else {
          setApiAlertMessage(data.error || 'Could not generate studio camera portrait.');
        }
        return;
      }

      setAvailableAgents((prev) => {
        const next = prev.map((a) => (a.id === agent.id ? { ...a, avatarUrl: data.imageUrl } : a));
        availableAgentsRef.current = next;
        persistRosterAgentsToStorage(next);
        return next;
      });
      setArenaAgents((prev) => {
        const next = prev.map((a) => (a.id === agent.id ? { ...a, avatarUrl: data.imageUrl } : a));
        arenaAgentsRef.current = next;
        return next;
      });
    } catch (err: any) {
      setApiAlertMessage(err?.message || 'Portrait generation failed.');
    } finally {
      setGeneratingPortraitIds((prev) => ({ ...prev, [agent.id]: false }));
    }
  }, []);

  const handleGenerateModalPortrait = async () => {
    if (!newAgentName.trim() && !newAgentRole.trim()) return;
    setIsGeneratingModalPortrait(true);
    setApiAlertMessage(null);
    try {
      const res = await fetch('/api/generate-avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newAgentName || 'Team Specialist',
          role: newAgentRole || 'Advisor',
          description: newAgentDesc || 'Experienced executive teammate',
        }),
      });
      const data = await res.json();
      if (res.ok && data.imageUrl) {
        setNewAgentAvatarUrl(data.imageUrl);
      } else {
        setApiAlertMessage(
          `${data.error || 'Unable to generate camera portrait.'} Check Settings > Secrets if needed.`
        );
      }
    } catch (err: any) {
      setApiAlertMessage(err?.message || 'Camera portrait generation failed.');
    } finally {
      setIsGeneratingModalPortrait(false);
    }
  };

  // Shared Materials & Stage Presentation
  const handleProcessAndAddFiles = async (fileList: File[], autoPresentFirst = false) => {
    if (fileList.length === 0) return;
    setIsUploadingGlobalFiles(true);
    setUploadProgressText(
      `Reading ${fileList.length} document${fileList.length > 1 ? 's' : ''}...`
    );

    try {
      const parsedFiles = await parseMultipleFiles(fileList, hostNameRef.current || 'Host', (completed, total) => {
        setUploadProgressText(`Reading document ${completed} of ${total}...`);
      });

      if (parsedFiles.length > 0) {
        const updatedFiles = [...parsedFiles, ...filesRef.current];
        filesRef.current = updatedFiles;
        setFiles(updatedFiles);

        if (autoPresentFirst) {
          setPresentedFile(parsedFiles[0]);
          setMeetingViewMode('presenting');
        }

        const summaries = parsedFiles
          .map((f) => `"${f.name}" (${f.metadata?.summary || f.fileType?.toUpperCase() || 'Document'})`)
          .join(', ');

        const sysMsg: Message = {
          id: `${Date.now()}-${Math.random()}`,
          agentId: 'system',
          agentName: 'Shared Materials',
          text: `Shared with the call: ${summaries}. Everyone in the meeting can now read and cite these materials.`,
          timestamp: new Date(),
        };

        const updatedMsgs = [...messagesRef.current, sysMsg];
        messagesRef.current = updatedMsgs;
        setMessages(updatedMsgs);
      }
    } catch (error) {
      console.error('Failed to process uploaded files:', error);
    } finally {
      setIsUploadingGlobalFiles(false);
      setUploadProgressText('');
    }
  };

  const handleGlobalFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []) as File[];
    if (selectedFiles.length === 0) return;
    handleProcessAndAddFiles(selectedFiles, meetingViewMode === 'presenting');
    if (globalFileInputRef.current) globalFileInputRef.current.value = '';
  };

  const handlePresentFileOnStage = (file: GeneratedFile | null) => {
    setPresentedFile(file);
    setMeetingViewMode('presenting');
  };

  const handleTogglePresent = () => {
    if (meetingViewMode === 'presenting') {
      setMeetingViewMode('gallery');
    } else {
      if (!presentedFile && files.length > 0) {
        setPresentedFile(files[0]);
      }
      setMeetingViewMode('presenting');
    }
  };

  const handleAnalyzeFileWithBoard = (file: GeneratedFile) => {
    setPresentedFile(file);
    setMeetingViewMode('presenting');
    const prompt = `Team, I'm sharing "${file.name}" on screen. Walk me through the biggest takeaways, risks, or numbers that stand out from your perspective.`;
    interruptAndClearBacklog();

    const userMsg: Message = {
      id: Date.now().toString(),
      agentId: 'user',
      agentName: `${hostNameRef.current} (Host)`,
      text: prompt,
      timestamp: new Date(),
    };

    const updatedMessages = [...messagesRef.current, userMsg];
    messagesRef.current = updatedMessages;
    setMessages(updatedMessages);

    if (arenaAgentsRef.current.some((a) => !a.isMuted)) {
      startDiscussionRef.current(updatedMessages);
    }
  };

  const handleAskTeamAboutStage = (focusedExcerpt: string, title: string) => {
    const prompt = `Looking at what's on screen right now (${title}), what stands out to each of you and what would you change?\n\n[On-Screen Focus]:\n${focusedExcerpt.slice(0, 900)}`;
    interruptAndClearBacklog();

    const displayMsg: Message = {
      id: Date.now().toString(),
      agentId: 'user',
      agentName: `${hostNameRef.current} (Host)`,
      text: `Looking at ${title} on screen right now — what stands out to each of you and what would you change?`,
      timestamp: new Date(),
    };

    const updatedMessages = [...messagesRef.current, displayMsg];
    messagesRef.current = updatedMessages;
    setMessages(updatedMessages);

    if (arenaAgentsRef.current.some((a) => !a.isMuted)) {
      startDiscussionRef.current([
        ...messagesRef.current.slice(0, -1),
        { ...displayMsg, text: prompt },
      ]);
    }
  };

  const handleSynthesizeWhiteboard = async () => {
    if (isSynthesizingWhiteboard) return;
    setIsSynthesizingWhiteboard(true);
    setApiAlertMessage(null);
    try {
      const prompt = `Update this live team meeting whiteboard with crisp bulleted decisions, key numbers, open risks, and named action owners from the call transcript so far. Keep it concise, scannable, and practical.

Agenda: ${taskRef.current}
Current Whiteboard:
${whiteboardContentRef.current}

Recent Call Transcript:
${messagesRef.current
  .slice(-14)
  .map((m) => `[${m.agentName}]: ${stripTtsAnnotationsForDisplay(m.text)}`)
  .join('\n')}`;

      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          deepReasoning: useThinkingRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiAlertMessage(
          `${data.error || 'Could not synthesize whiteboard notes.'} Check Settings > Secrets if needed.`
        );
        return;
      }
      if (data.text?.trim()) {
        setWhiteboardContent(data.text.trim());
      }
    } catch (err: any) {
      setApiAlertMessage(err?.message || 'Failed to capture call notes.');
    } finally {
      setIsSynthesizingWhiteboard(false);
    }
  };

  const handleDeleteFile = (id: string) => {
    setFiles((prev) => {
      const next = prev.filter((f) => f.id !== id);
      filesRef.current = next;
      return next;
    });
    if (presentedFile?.id === id) {
      setPresentedFile(null);
    }
  };

  const handleDownloadFile = (file: GeneratedFile) => {
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = /\.[a-z0-9]+$/i.test(file.name) ? file.name : `${file.name}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Drag & Drop Files or Roster Teammates onto Stage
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
    setArenaAgents((prev) => {
      if (prev.some((a) => a.id === agent.id)) return prev;
      const unmutedAgent = { ...agent, isMuted: false };
      const next = [...prev, unmutedAgent];
      arenaAgentsRef.current = next;
      return next;
    });
    setAvailableAgents((prev) =>
      prev.map((a) => (a.id === agent.id ? { ...a, isMuted: false } : a))
    );
  }, []);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFileOverStage(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFiles = Array.from(e.dataTransfer.files) as File[];
      handleProcessAndAddFiles(droppedFiles, true);
      return;
    }

    const agentId = e.dataTransfer.getData('agentId');
    const agent = availableAgentsRef.current.find((a) => a.id === agentId);
    if (agent && !arenaAgentsRef.current.find((a) => a.id === agentId)) {
      addAgentToActiveCall(agent);
    }
  };

  const togglePinAgent = useCallback((agentId: string) => {
    setPinnedAgentId((prev) => {
      const next = prev === agentId ? null : agentId;
      if (next && meetingViewModeRef.current === 'gallery') {
        setMeetingViewMode('speaker');
      }
      return next;
    });
  }, []);

  // Remove participant from active call (stays in Roster; immediately stops listening, reacting, or speaking)
  const removeAgent = useCallback(
    (id: string) => {
      const nextArena = arenaAgentsRef.current.filter((a) => a.id !== id);
      arenaAgentsRef.current = nextArena;
      setArenaAgents(nextArena);

      setRaisedHands((prev) => prev.filter((h) => h.agentId !== id));
      setListenerCues((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      if (pinnedAgentId === id) setPinnedAgentId(null);

      if (speakingAgentId === id) {
        stopAllSpeech();
        setSpeakingAgentId(null);
        setCaptionData(null);
        setSpeakerAudioLevel(0);
        listenerRef.current?.setAgentSpeaking(false);
      }

      if (thinkingAgentId === id) {
        streamAbortRef.current?.abort();
        setThinkingAgentId(null);
      }

      if (waitingForHostAgentId === id) {
        setWaitingForHostAgentId(null);
      }

      if (!nextArena.some((a) => !a.isMuted)) {
        streamAbortRef.current?.abort();
        isDiscussingRef.current = false;
        setIsDiscussing(false);
      }
      persistArenaAgentIdsToStorage(nextArena);
    },
    [speakingAgentId, thinkingAgentId, waitingForHostAgentId, pinnedAgentId]
  );

  // Permanently delete a user-created custom agent from the Agent Roster
  const deleteAgentFromRoster = useCallback(
    (id: string) => {
      const nextArena = arenaAgentsRef.current.filter((a) => a.id !== id);
      arenaAgentsRef.current = nextArena;
      setArenaAgents(nextArena);
      persistArenaAgentIdsToStorage(nextArena);

      const nextAvailable = availableAgentsRef.current.filter((a) => a.id !== id);
      availableAgentsRef.current = nextAvailable;
      setAvailableAgents(nextAvailable);
      persistRosterAgentsToStorage(nextAvailable);

      setRaisedHands((prev) => prev.filter((h) => h.agentId !== id));
      setListenerCues((prev) => {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      });
      if (pinnedAgentId === id) setPinnedAgentId(null);

      if (speakingAgentId === id) {
        stopAllSpeech();
        setSpeakingAgentId(null);
        setCaptionData(null);
        setSpeakerAudioLevel(0);
        listenerRef.current?.setAgentSpeaking(false);
      }
      if (thinkingAgentId === id) {
        streamAbortRef.current?.abort();
        setThinkingAgentId(null);
      }
      if (waitingForHostAgentId === id) {
        setWaitingForHostAgentId(null);
      }
      if (!nextArena.some((a) => !a.isMuted)) {
        streamAbortRef.current?.abort();
        isDiscussingRef.current = false;
        setIsDiscussing(false);
      }
    },
    [speakingAgentId, thinkingAgentId, waitingForHostAgentId, pinnedAgentId]
  );

  // Mute / Unmute individual AI participant
  const toggleAgentMute = useCallback(
    (agentId: string) => {
      const target = arenaAgentsRef.current.find((a) => a.id === agentId);
      if (!target) return;
      const nextMuted = !target.isMuted;

      const nextArena = arenaAgentsRef.current.map((a) =>
        a.id === agentId ? { ...a, isMuted: nextMuted } : a
      );
      arenaAgentsRef.current = nextArena;
      setArenaAgents(nextArena);

      setAvailableAgents((prev) =>
        prev.map((a) => (a.id === agentId ? { ...a, isMuted: nextMuted } : a))
      );

      if (nextMuted) {
        setRaisedHands((prev) => prev.filter((h) => h.agentId !== agentId));
        setListenerCues((prev) => {
          const copy = { ...prev };
          delete copy[agentId];
          return copy;
        });
        if (speakingAgentId === agentId) {
          stopAllSpeech();
          setSpeakingAgentId(null);
          setCaptionData(null);
          setSpeakerAudioLevel(0);
          listenerRef.current?.setAgentSpeaking(false);
        }
        if (thinkingAgentId === agentId) {
          streamAbortRef.current?.abort();
          setThinkingAgentId(null);
        }
        if (waitingForHostAgentId === agentId) {
          setWaitingForHostAgentId(null);
        }
        if (!nextArena.some((a) => !a.isMuted)) {
          streamAbortRef.current?.abort();
          isDiscussingRef.current = false;
          setIsDiscussing(false);
        }
      }
    },
    [speakingAgentId, thinkingAgentId, waitingForHostAgentId]
  );

  // Mute / Unmute ALL AI participants
  const toggleMuteAllAi = useCallback(() => {
    if (arenaAgentsRef.current.length === 0) return;
    const currentlyAllMuted = arenaAgentsRef.current.every((a) => a.isMuted);
    const nextMuted = !currentlyAllMuted;

    const nextArena = arenaAgentsRef.current.map((a) => ({ ...a, isMuted: nextMuted }));
    arenaAgentsRef.current = nextArena;
    setArenaAgents(nextArena);

    const activeIds = new Set(nextArena.map((a) => a.id));
    setAvailableAgents((prev) =>
      prev.map((a) => (activeIds.has(a.id) ? { ...a, isMuted: nextMuted } : a))
    );

    if (nextMuted) {
      streamAbortRef.current?.abort();
      stopAllSpeech();
      isDiscussingRef.current = false;
      setIsDiscussing(false);
      setSpeakingAgentId(null);
      setThinkingAgentId(null);
      setWaitingForHostAgentId(null);
      setRaisedHands([]);
      setListenerCues({});
      setCaptionData(null);
      setSpeakerAudioLevel(0);
      listenerRef.current?.setAgentSpeaking(false);
    }
  }, []);

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!userInput.trim()) return;

    interruptAndClearBacklog();

    const newUserMsg: Message = {
      id: Date.now().toString(),
      agentId: 'user',
      agentName: `${hostNameRef.current} (Host)`,
      text: userInput.trim(),
      timestamp: new Date(),
    };

    const newMessages = [...messagesRef.current, newUserMsg];
    messagesRef.current = newMessages;
    setMessages(newMessages);
    setUserInput('');

    if (arenaAgentsRef.current.some((a) => !a.isMuted)) {
      startDiscussionRef.current(newMessages);
    }
  };

  // Streaming Gemini 4 Meeting Engine
  const startDiscussion = async (
    startingMessages = messagesRef.current,
    specificAgents?: Agent[]
  ) => {
    const currentActiveUnmuted = arenaAgentsRef.current.filter((a) => !a.isMuted);
    if (currentActiveUnmuted.length === 0) return;

    setApiAlertMessage(null);
    setIsDiscussing(true);
    isDiscussingRef.current = true;

    let currentHistory = [...startingMessages];

    let requestedAgents: Agent[] = [];
    let otherFollowUpAgents: Agent[] = [];

    if (specificAgents && specificAgents.length > 0) {
      requestedAgents = specificAgents.filter((sa) => isAgentUnmutedInActiveCall(sa.id));
      otherFollowUpAgents = currentActiveUnmuted.filter(
        (a) => !requestedAgents.some((sa) => sa.id === a.id)
      );
    } else {
      const lastUserMsg = [...startingMessages].reverse().find((m) => m.agentId === 'user');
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

    const currentTask = taskRef.current;
    const currentHostName = hostNameRef.current;
    if (currentHistory.length === 0 && currentTask.trim()) {
      const taskMsg: Message = {
        id: Date.now().toString(),
        agentId: 'user',
        agentName: `${currentHostName} (Host)`,
        text: `Agenda: ${currentTask}`,
        timestamp: new Date(),
      };
      currentHistory.push(taskMsg);
      messagesRef.current = currentHistory;
      setMessages(currentHistory);
    }

    const roundId = `round-${Date.now()}`;
    let seqIndex = 1;
    let lastSpeakerName: string | undefined =
      currentHistory.length > 0 ? currentHistory[currentHistory.length - 1].agentName : undefined;

    /**
     * Streams a teammate's response from /api/meeting/stream over SSE while verifying they remain active & unmuted
     */
    const streamAgentResponse = async (
      initialAgent: Agent,
      history: Message[]
    ): Promise<{
      text: string;
      groundingUrls?: { uri: string; title: string }[];
      isError?: boolean;
    } | null> => {
      const liveAgent = arenaAgentsRef.current.find((a) => a.id === initialAgent.id);
      if (!liveAgent || liveAgent.isMuted) return null;

      const controller = new AbortController();
      streamAbortRef.current = controller;

      try {
        setThinkingAgentId(liveAgent.id);

        let contextFilesContent = '';
        if (liveAgent.contextFiles && liveAgent.contextFiles.length > 0) {
          contextFilesContent = `\n\nYOUR PROPRIETARY REFERENCE FILES (${liveAgent.name}):\n${liveAgent.contextFiles
            .map((f) => `--- ${f.name} ---\n${f.content.slice(0, 8000)}`)
            .join('\n\n')}`;
        }

        const uploadedFiles = filesRef.current.filter(
          (f) => f.type === 'uploaded' || f.type === 'generated' || f.content
        );
        let globalFilesContent = '';
        if (uploadedFiles.length > 0) {
          globalFilesContent = `\n\nSHARED MEETING MATERIALS (Accessible to ALL participants on this call — cite specific numbers and sections when relevant):\n${uploadedFiles
            .map(
              (f) =>
                `--- Shared File: ${f.name} (${f.metadata?.summary || f.fileType?.toUpperCase() || 'Document'}) ---\n${f.content.slice(0, 8000)}`
            )
            .join('\n\n')}`;
        }

        let liveStageContext = '';
        if (meetingViewModeRef.current === 'presenting') {
          if (presentedFileRef.current) {
            liveStageContext = `\n\nCURRENTLY PRESENTED ON SCREEN FOR EVERYONE: Document "${presentedFileRef.current.name}"\n${presentedFileRef.current.content.slice(0, 4000)}`;
          } else if (whiteboardContentRef.current.trim()) {
            liveStageContext = `\n\nCURRENTLY PRESENTED ON SCREEN FOR EVERYONE: Shared Team Whiteboard\n${whiteboardContentRef.current.slice(0, 3000)}`;
          }
        }

        let moodDirectives = '';
        if (liveAgent.mood) {
          const { temperament, verbosity, riskTolerance, reasoningStyle, customDirective } =
            liveAgent.mood;
          const tempStyle =
            temperament >= 70
              ? `Direct & challenging (${temperament}/100): push back candidly on weak assumptions without sugarcoating.`
              : temperament <= 30
              ? `Warm & consensus-building (${temperament}/100): validate teammates' points before suggesting refinements.`
              : `Candid, constructive colleague (${temperament}/100).`;
          const verbStyle =
            verbosity <= 30
              ? `Ultra-crisp: 1 punchy sentence under 24 words.`
              : verbosity >= 70
              ? `2-3 complete spoken sentences strictly under 50 words.`
              : `1-2 natural spoken sentences under 42 words.`;
          const riskStyle =
            riskTolerance >= 70
              ? `Bias toward speed, bold bets, and fast iteration.`
              : riskTolerance <= 30
              ? `Bias toward downside protection, governance, and reliability.`
              : '';
          const logicStyle =
            reasoningStyle <= 30
              ? `Anchor arguments in concrete metrics, unit economics, and SLAs.`
              : reasoningStyle >= 70
              ? `Anchor arguments in customer psychology, team reality, and narrative momentum.`
              : '';

          moodDirectives = `\nSPEAKING CALIBRATION:\n- Tone: ${tempStyle}\n- Length: ${verbStyle}${
            riskStyle ? `\n- Risk stance: ${riskStyle}` : ''
          }${logicStyle ? `\n- Evidence style: ${logicStyle}` : ''}${
            customDirective?.trim() ? `\n- Live Host Directive: "${customDirective.trim()}"` : ''
          }`;
        }

        // Filter transcript strictly to active call participants + host + system
        const activeIdsSet = new Set(arenaAgentsRef.current.map((a) => a.id));
        const activeHistory = history.filter(
          (m) => m.agentId === 'user' || m.agentId === 'system' || activeIdsSet.has(m.agentId)
        );
        const agentCount = activeHistory.filter(
          (m) => m.agentId !== 'user' && m.agentId !== 'system'
        ).length;
        const lastMsg = activeHistory[activeHistory.length - 1];
        const lastMsgText = lastMsg?.text?.toLowerCase() || '';

        const isUserAdjourning =
          lastMsg?.agentId === 'user' &&
          (lastMsgText.includes('adjourn') ||
            lastMsgText.includes('wrap up') ||
            lastMsgText.includes("we're done") ||
            lastMsgText.includes('end meeting'));

        let phaseGuidance = '';
        if (isUserAdjourning) {
          setMeetingPhase('adjourned');
          phaseGuidance = `The host (${currentHostName}) is wrapping up the call. Acknowledge warmly in 1 brief sentence and confirm next steps.`;
        } else if (agentCount === 0) {
          setMeetingPhase('kickoff');
          phaseGuidance = `You are kicking off the call. Greet ${currentHostName} naturally, frame the first angle on "${currentTask}" from your ${liveAgent.role} lens, and keep it conversational.`;
        } else if (
          agentCount >= 6 &&
          !activeHistory.slice(-3).some((m) => m.text.toLowerCase().includes('wrap'))
        ) {
          setMeetingPhase('convergence');
          phaseGuidance = `Synthesize where the team is converging and ask ${currentHostName} if we're aligned on action items or want to explore another angle.`;
        } else {
          setMeetingPhase('exploration');
          phaseGuidance = `React directly to what was just said, bring your specific ${liveAgent.role} expertise or data from shared materials, and move the conversation forward.`;
        }

        const activeColleagues = arenaAgentsRef.current.filter((a) => a.id !== liveAgent.id);
        const colleaguesRosterText =
          activeColleagues.length > 0
            ? activeColleagues
                .map(
                  (c) =>
                    `- ${c.name} (${c.role}): ${c.description}${c.isMuted ? ' [Muted]' : ''}`
                )
                .join('\n')
            : `- Only you and ${currentHostName} (Host) are currently in the call.`;

        const recentDialogue =
          activeHistory.length > 9
            ? [activeHistory[0], ...activeHistory.slice(-8)]
            : activeHistory;

        const systemInstruction = `You are ${liveAgent.name}, ${liveAgent.role}, speaking live on a Google Meet video call with your team.
Persona: ${liveAgent.description}${moodDirectives}

NATURAL LIVE VIDEO CALL RULES:
1. Speak like a real human colleague on a live team call — warm, sharp, candid, and unscripted. Use contractions ("we're", "don't", "that's", "I'd").
2. Keep your turn strictly under 48 words (1 to 3 complete sentences ending with . ! or ?). Never trail off mid-sentence.
3. No markdown bullets, no bold asterisks, no numbered lists, and no stiff transitions ("Furthermore", "In conclusion").
4. When directly agreeing with or picking up a teammate's point, you may optionally begin with a subtle natural vocal backchannel tag such as "|mhm|" or "|yeah|" (at most once at the very start).
5. Address ${currentHostName} or active colleagues by first name. NEVER address anyone not listed in the Active Call Roster below.
6. Only invoke createFile if ${currentHostName} explicitly asks you to draft or save a document/brief.`;

        const prompt = `Meeting Topic: ${currentTask}
Host: ${currentHostName}

ACTIVE CALL ROSTER (Only these people are on the call right now):
${colleaguesRosterText}
${contextFilesContent}${globalFilesContent}${liveStageContext}

Recent Call Dialogue:
${recentDialogue
  .map((m) => `[${m.agentName}]: ${stripTtsAnnotationsForDisplay(m.text)}`)
  .join('\n')}

Turn Guidance: ${phaseGuidance}
Respond now as ${liveAgent.name}:`;

        const resp = await fetch('/api/meeting/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt,
            systemInstruction,
            deepReasoning: useThinkingRef.current,
            useSearch: useSearchRef.current,
            enableTools: true,
          }),
          signal: controller.signal,
        });

        if (!resp.ok || !resp.body) {
          throw new Error(`Stream failed with status ${resp.status}`);
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulatedText = '';
        let groundingUrls: { uri: string; title: string }[] = [];

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) {
            controller.abort();
            return null;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const block of lines) {
            const dataLine = block
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const evt = JSON.parse(dataLine.slice(6));
              if (evt.type === 'delta' && evt.text) {
                accumulatedText += evt.text;
              } else if (evt.type === 'grounding' && Array.isArray(evt.urls)) {
                groundingUrls = evt.urls;
              } else if (evt.type === 'functionCalls' && Array.isArray(evt.calls)) {
                for (const call of evt.calls) {
                  if (call.name === 'createFile' && call.args) {
                    const args = call.args as any;
                    const newFile: GeneratedFile = {
                      id: `${Date.now()}-${Math.random()}`,
                      name: args.name || 'Team_Brief.md',
                      content: args.content || '',
                      createdAt: new Date(),
                      createdBy: liveAgent.name,
                      type: 'generated',
                    };
                    setFiles((prev) => {
                      const next = [newFile, ...prev];
                      filesRef.current = next;
                      return next;
                    });
                    if (args.presentOnStage) {
                      setPresentedFile(newFile);
                      setMeetingViewMode('presenting');
                    }
                    if (accumulatedText.trim().length < 15) {
                      accumulatedText = `I've drafted ${newFile.name} and shared it in our meeting materials. ${accumulatedText}`;
                    }
                  }
                }
              } else if (evt.type === 'error') {
                const err: any = new Error(evt.error || 'Gemini stream error');
                err.status = evt.status;
                err.isQuota = evt.isQuota;
                throw err;
              }
            } catch (innerErr: any) {
              if (innerErr?.status || innerErr?.isQuota) throw innerErr;
            }
          }
        }

        setThinkingAgentId(null);
        if (!isAgentUnmutedInActiveCall(liveAgent.id) || !isDiscussingRef.current) {
          return null;
        }

        const finalText = accumulatedText.trim() || '|mhm| I agree with that approach.';
        return {
          text: finalText,
          groundingUrls: groundingUrls.length > 0 ? groundingUrls : undefined,
        };
      } catch (error: any) {
        setThinkingAgentId(null);
        if (error?.name === 'AbortError' || !isAgentUnmutedInActiveCall(initialAgent.id)) {
          return null;
        }
        console.error('Error streaming response for', initialAgent.name, error);
        const status = error?.status;
        if (status === 403 || status === 401) {
          setApiAlertMessage(
            `API key issue while connecting ${initialAgent.name}: please check your key in the Settings > Secrets panel.`
          );
          isDiscussingRef.current = false;
          setIsDiscussing(false);
        } else if (status === 429 || error?.isQuota) {
          setApiAlertMessage(
            `Rate limit or quota reached while ${initialAgent.name} was responding. You can select a billing-enabled key in Settings > Secrets.`
          );
          isDiscussingRef.current = false;
          setIsDiscussing(false);
        } else {
          setApiAlertMessage(error?.message || `Could not reach ${initialAgent.name}.`);
        }
        return {
          text: `Could not connect ${initialAgent.name}: ${error?.message || 'API error'}`,
          isError: true,
        };
      } finally {
        if (streamAbortRef.current === controller) {
          streamAbortRef.current = null;
        }
      }
    };

    const pendingThoughtsMap = new Map<string, string[]>();

    const speakSingleMessage = async (
      agent: Agent,
      text: string,
      groundingUrls?: { uri: string; title: string }[],
      respondingTo?: string
    ): Promise<Message | null> => {
      const liveAgent = arenaAgentsRef.current.find((a) => a.id === agent.id);
      if (!liveAgent || liveAgent.isMuted || !isDiscussingRef.current) return null;

      const cleanDisplay = stripTtsAnnotationsForDisplay(text);
      const msg: Message = {
        id: `${Date.now()}-${Math.random()}`,
        agentId: liveAgent.id,
        agentName: liveAgent.name,
        text: cleanDisplay,
        timestamp: new Date(),
        groundingUrls,
        roundId,
        sequenceIndex: seqIndex++,
        respondingTo: respondingTo || lastSpeakerName,
      };

      const appendMessageOnce = () => {
        if (currentHistory.some((m) => m.id === msg.id)) return;
        currentHistory = [...currentHistory, msg];
        messagesRef.current = currentHistory;
        setMessages(currentHistory);
        if (activeSideTabRef.current !== 'chat') {
          setUnreadChatCount((c) => c + 1);
        }
      };

      if (useTTSRef.current && isDiscussingRef.current && !liveAgent.isMuted) {
        const handleSpeechStart = () => {
          if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) return;
          setThinkingAgentId(null);
          setSpeakingAgentId(liveAgent.id);
          setCaptionData({ speaker: liveAgent.name, text: cleanDisplay });
          listenerRef.current?.setAgentSpeaking(true, cleanDisplay);
          appendMessageOnce();
          triggerOrganicListenerCues(liveAgent, cleanDisplay);
        };

        await playAgentSpeech(text, {
          agentId: liveAgent.id,
          agentName: liveAgent.name,
          agentRole: liveAgent.role,
          voiceName: liveAgent.voice || 'Kore',
          voiceStyle: liveAgent.voiceStyle,
          engine: speechEngineRef.current,
          onStart: handleSpeechStart,
          onAudioLevel: (lvl) => setSpeakerAudioLevel(lvl),
        });

        setCaptionData(null);
        setSpeakerAudioLevel(0);
        setSpeakingAgentId(null);
        listenerRef.current?.setAgentSpeaking(false);
      } else if (isAgentUnmutedInActiveCall(liveAgent.id)) {
        appendMessageOnce();
        triggerOrganicListenerCues(liveAgent, cleanDisplay);
      }

      lastSpeakerName = liveAgent.name;
      return msg;
    };

    const waitForHostResponse = async (agent: Agent) => {
      if (!isAgentUnmutedInActiveCall(agent.id)) return;
      setWaitingForHostAgentId(agent.id);

      let promptCount = 0;
      const politePrompts = [
        `${hostNameRef.current}, how would you like us to steer this?`,
        `Whenever you're ready, ${hostNameRef.current} — happy to follow your lead.`,
      ];

      while (
        promptCount < politePrompts.length &&
        isDiscussingRef.current &&
        isAgentUnmutedInActiveCall(agent.id)
      ) {
        const waitStart = Date.now();
        while (
          Date.now() - waitStart < 7500 &&
          isDiscussingRef.current &&
          isAgentUnmutedInActiveCall(agent.id)
        ) {
          const latestMsg = messagesRef.current[messagesRef.current.length - 1];
          if (latestMsg && latestMsg.agentId === 'user') break;
          await new Promise((r) => setTimeout(r, 200));
        }

        if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(agent.id)) break;
        const latestMsg = messagesRef.current[messagesRef.current.length - 1];
        if (latestMsg && latestMsg.agentId === 'user') break;

        promptCount++;
        await speakSingleMessage(
          agent,
          politePrompts[promptCount - 1],
          undefined,
          `${hostNameRef.current} (Host)`
        );
        await new Promise((r) => setTimeout(r, 450));
      }

      setWaitingForHostAgentId(null);
    };

    const executeSpeakerTurn = async (
      agent: Agent,
      isCompletingPriorThought = false
    ): Promise<boolean> => {
      if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(agent.id)) return false;

      while (isAnySpeechPlaying() && isDiscussingRef.current) {
        await new Promise((r) => setTimeout(r, 60));
      }
      if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(agent.id)) return false;

      const liveAgent = arenaAgentsRef.current.find((a) => a.id === agent.id)!;
      setRaisedHands((prev) => prev.filter((h) => h.agentId !== liveAgent.id));

      if (isCompletingPriorThought || pendingThoughtsMap.has(liveAgent.id)) {
        const pendingChunks = pendingThoughtsMap.get(liveAgent.id);
        if (pendingChunks && pendingChunks.length > 0) {
          const nextChunk = pendingChunks.shift()!;
          if (pendingChunks.length === 0) pendingThoughtsMap.delete(liveAgent.id);

          const completeText = /^(to complete|building on|also)/i.test(nextChunk)
            ? nextChunk
            : `Quick follow-up on my earlier point: ${nextChunk}`;

          const deliveredMsg = await speakSingleMessage(
            liveAgent,
            completeText,
            undefined,
            lastSpeakerName
          );
          if (!deliveredMsg) return false;

          while (isAnySpeechPlaying() && isDiscussingRef.current) {
            await new Promise((r) => setTimeout(r, 80));
          }

          if (
            isAgentQuestionDirectedAtHost(deliveredMsg.text, hostNameRef.current) &&
            isDiscussingRef.current &&
            isAgentUnmutedInActiveCall(liveAgent.id)
          ) {
            await waitForHostResponse(liveAgent);
          }

          await new Promise((resolve) => setTimeout(resolve, 420));
          return true;
        }
      }

      const genResult = await streamAgentResponse(liveAgent, currentHistory);
      if (!genResult || !isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) {
        return false;
      }

      if (genResult.isError) {
        return false;
      }

      const chunks = splitIntoCompleteResponses(genResult.text, 52);
      const primaryChunk = chunks[0] || '|mhm| I agree with that direction.';
      const remainingChunks = chunks.slice(1);

      const firstMsg = await speakSingleMessage(
        liveAgent,
        primaryChunk,
        genResult.groundingUrls,
        lastSpeakerName
      );
      if (!firstMsg) return false;

      while (isAnySpeechPlaying() && isDiscussingRef.current) {
        await new Promise((r) => setTimeout(r, 80));
      }

      if (
        isAgentQuestionDirectedAtHost(firstMsg.text, hostNameRef.current) &&
        isDiscussingRef.current &&
        isAgentUnmutedInActiveCall(liveAgent.id)
      ) {
        await waitForHostResponse(liveAgent);
      }

      if (
        remainingChunks.length > 0 &&
        isDiscussingRef.current &&
        isAgentUnmutedInActiveCall(liveAgent.id)
      ) {
        const hasOtherColleaguesWaiting = arenaAgentsRef.current.some(
          (peer) => peer.id !== liveAgent.id && !peer.isMuted
        );
        if (splitThoughtStrategyRef.current === 'wait-for-others' && hasOtherColleaguesWaiting) {
          pendingThoughtsMap.set(liveAgent.id, remainingChunks);
        } else {
          for (const followUpChunk of remainingChunks) {
            if (!isDiscussingRef.current || !isAgentUnmutedInActiveCall(liveAgent.id)) break;
            await new Promise((r) => setTimeout(r, 350));
            const followUpMsg = await speakSingleMessage(
              liveAgent,
              followUpChunk,
              genResult.groundingUrls,
              liveAgent.name
            );
            if (!followUpMsg) break;
            while (isAnySpeechPlaying() && isDiscussingRef.current) {
              await new Promise((r) => setTimeout(r, 80));
            }
          }
        }
      }

      await new Promise((resolve) => setTimeout(resolve, 420));
      return true;
    };

    const spokenAgentIdsInRound = new Set<string>();

    if (requestedAgents.length > 0) {
      for (const agent of requestedAgents) {
        if (!isDiscussingRef.current) break;
        if (!isAgentUnmutedInActiveCall(agent.id)) continue;
        spokenAgentIdsInRound.add(agent.id);
        await executeSpeakerTurn(agent);
      }

      const liveFollowUpAgents = arenaAgentsRef.current
        .filter((a) => !a.isMuted && !spokenAgentIdsInRound.has(a.id))
        .sort(
          (a, b) =>
            scoreAgentRelevance(
              currentHistory[currentHistory.length - 1]?.text || currentTask,
              b,
              filesRef.current,
              currentHistory
            ) -
            scoreAgentRelevance(
              currentHistory[currentHistory.length - 1]?.text || currentTask,
              a,
              filesRef.current,
              currentHistory
            )
        );

      if (isDiscussingRef.current && liveFollowUpAgents.length > 0) {
        const handItems: RaisedHandInfo[] = liveFollowUpAgents.map((peer, idx) => ({
          agentId: peer.id,
          agentName: peer.name,
          reason: generateHandRaiseReason(peer, lastSpeakerName, filesRef.current.length),
          timestamp: Date.now() + idx * 80,
        }));
        setRaisedHands(handItems);
        playHandRaiseChime();
        await new Promise((resolve) => setTimeout(resolve, 450));

        for (const peer of liveFollowUpAgents) {
          if (!isDiscussingRef.current) break;
          if (!isAgentUnmutedInActiveCall(peer.id)) continue;
          spokenAgentIdsInRound.add(peer.id);
          await executeSpeakerTurn(peer);
        }
      }
    } else {
      const orderedActiveAgents = [...otherFollowUpAgents].filter((a) =>
        isAgentUnmutedInActiveCall(a.id)
      );
      if (orderedActiveAgents.length > 1) {
        const handItems: RaisedHandInfo[] = orderedActiveAgents.slice(1).map((peer, idx) => ({
          agentId: peer.id,
          agentName: peer.name,
          reason: generateHandRaiseReason(peer, lastSpeakerName, filesRef.current.length),
          timestamp: Date.now() + idx * 80,
        }));
        setRaisedHands(handItems);
      }

      for (const agent of orderedActiveAgents) {
        if (!isDiscussingRef.current) break;
        if (!isAgentUnmutedInActiveCall(agent.id)) continue;
        spokenAgentIdsInRound.add(agent.id);
        await executeSpeakerTurn(agent);
      }

      const newlyJoinedAgents = arenaAgentsRef.current.filter(
        (a) => !a.isMuted && !spokenAgentIdsInRound.has(a.id)
      );
      for (const joinedAgent of newlyJoinedAgents) {
        if (!isDiscussingRef.current) break;
        if (!isAgentUnmutedInActiveCall(joinedAgent.id)) continue;
        spokenAgentIdsInRound.add(joinedAgent.id);
        await executeSpeakerTurn(joinedAgent);
      }
    }

    let completionRounds = 0;
    while (isDiscussingRef.current && pendingThoughtsMap.size > 0 && completionRounds < 2) {
      completionRounds++;
      const completingAgentIds = Array.from(pendingThoughtsMap.keys()).filter((agId) => {
        if (!isAgentUnmutedInActiveCall(agId)) {
          pendingThoughtsMap.delete(agId);
          return false;
        }
        return true;
      });
      if (completingAgentIds.length === 0) break;

      for (const agId of completingAgentIds) {
        if (!isDiscussingRef.current) break;
        const ag = arenaAgentsRef.current.find((a) => a.id === agId);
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
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setIsDiscussing(false);
    isDiscussingRef.current = false;
    setSpeakingAgentId(null);
    setThinkingAgentId(null);
    setWaitingForHostAgentId(null);
    setCaptionData(null);
    setRaisedHands([]);
    setListenerCues({});
    stopAllSpeech();
  };

  const endMeeting = () => {
    stopDiscussion();
    clearRecentAgentUtterances();
    listenerRef.current?.stop();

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
    setListenerCues({});
    setWaitingForHostAgentId(null);
    setPresentedFile(null);
    setMeetingViewMode('gallery');

    setMessages([]);
    localStorage.removeItem('conclave_messages');

    // Keep all created custom agents & their proprietary contextFiles permanently in the Roster
    setAvailableAgents((prev) => {
      const next = prev.map((a) => ({
        ...a,
        contextFiles: isCustomAgent(a) ? a.contextFiles || [] : [],
        mood: a.mood ? { ...a.mood, customDirective: '' } : undefined,
      }));
      availableAgentsRef.current = next;
      persistRosterAgentsToStorage(next);
      return next;
    });
    setArenaAgents((prev) => {
      const next = prev.map((a) => ({
        ...a,
        contextFiles: isCustomAgent(a) ? a.contextFiles || [] : [],
        mood: a.mood ? { ...a.mood, customDirective: '' } : undefined,
      }));
      arenaAgentsRef.current = next;
      return next;
    });

    setFiles([]);
    localStorage.removeItem('conclave_files');
  };

  const handleGrantFloor = (agentId: string) => {
    let targetAgent = arenaAgentsRef.current.find((a) => a.id === agentId);
    if (!targetAgent) return;

    if (targetAgent.isMuted) {
      targetAgent = { ...targetAgent, isMuted: false };
      const nextArena = arenaAgentsRef.current.map((a) =>
        a.id === agentId ? targetAgent! : a
      );
      arenaAgentsRef.current = nextArena;
      setArenaAgents(nextArena);
      setAvailableAgents((prev) =>
        prev.map((a) => (a.id === agentId ? { ...a, isMuted: false } : a))
      );
    }

    setRaisedHands((prev) => prev.filter((h) => h.agentId !== agentId));
    if (isDiscussingRef.current) {
      interruptAndClearBacklog();
    }
    startDiscussionRef.current(messagesRef.current, [targetAgent]);
  };

  const handlePromptAgentToSpeak = (agent: Agent) => {
    if (!isAgentInActiveCall(agent.id)) return;
    if (agent.isMuted) {
      toggleAgentMute(agent.id);
    }
    const lastSpeaker = messagesRef.current[messagesRef.current.length - 1]?.agentName || 'You';
    const reason = generateHandRaiseReason(agent, lastSpeaker, filesRef.current.length);
    setRaisedHands((prev) => [
      ...prev.filter((h) => h.agentId !== agent.id),
      { agentId: agent.id, agentName: agent.name, reason, timestamp: Date.now() },
    ]);
    playHandRaiseChime();
    if (!isDiscussingRef.current) {
      startDiscussionRef.current(messagesRef.current, [{ ...agent, isMuted: false }]);
    }
  };

  const handleGenerateMinutes = async () => {
    if (messages.length === 0 || isGeneratingMinutes) return;
    setIsGeneratingMinutes(true);
    setApiAlertMessage(null);
    try {
      const prompt = `Create structured, concise Executive Meeting Minutes from this live team meeting transcript.

Agenda Topic: ${task}
Attendees: ${hostName} (Host), ${arenaAgents.map((a) => `${a.name} (${a.role})`).join(', ')}

Transcript:
${messages.map((m) => `[${m.agentName}]: ${stripTtsAnnotationsForDisplay(m.text)}`).join('\n')}

Format as clean Markdown with:
1. # Meeting Minutes — ${task.slice(0, 60)}
2. ## Summary (2-3 crisp sentences)
3. ## Key Team Takeaways
4. ## Decisions Reached
5. ## Action Items (Owner, Deliverable, Target Timing)`;

      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          deepReasoning: useThinkingRef.current,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiAlertMessage(
          `${data.error || 'Could not generate meeting minutes.'} Check Settings > Secrets if needed.`
        );
        return;
      }

      const content = data.text || 'No summary generated.';
      const newFile: GeneratedFile = {
        id: Date.now().toString(),
        name: `Meeting_Minutes_${new Date().toISOString().slice(0, 10)}.md`,
        content,
        createdAt: new Date(),
        createdBy: 'Meeting Notes',
        type: 'generated',
      };

      setFiles((prev) => {
        const next = [newFile, ...prev];
        filesRef.current = next;
        return next;
      });
      setSelectedFileForPreview(newFile);
    } catch (e: any) {
      setApiAlertMessage(e?.message || 'Failed to generate meeting minutes.');
    } finally {
      setIsGeneratingMinutes(false);
    }
  };

  const handleDirectMention = (agentName: string) => {
    const mentionTag = `@${agentName.split(' ')[0]} `;
    setUserInput((prev) => (prev.startsWith(mentionTag) ? prev : `${mentionTag}${prev}`));
    setActiveSideTab('chat');
  };

  // Create / Edit Agent Roster Modal Handlers
  const openCreateModal = () => {
    setEditingAgentId(null);
    setNewAgentName('');
    setNewAgentRole('');
    setNewAgentDesc('');
    setNewAgentVoice('Kore');
    setNewAgentVoiceStyle('');
    setNewAgentAvatarUrl(undefined);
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
    setNewAgentVoiceStyle(agent.voiceStyle || '');
    setNewAgentAvatarUrl(agent.avatarUrl);
    setNewAgentFiles(agent.contextFiles || []);
    setNewAgentMood(agent.mood || DEFAULT_MOOD);
    setShowCreateModal(true);
  };

  const handleCreateOrEditAgent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAgentName.trim() || !newAgentRole.trim() || !newAgentDesc.trim()) return;

    const computedStyle =
      newAgentVoiceStyle.trim() ||
      `Natural, engaged ${newAgentRole} colleague speaking conversationally and clearly on a live team video call`;

    if (editingAgentId) {
      setAvailableAgents((prev) => {
        const next = prev.map((a) =>
          a.id === editingAgentId
            ? {
                ...a,
                name: newAgentName.trim(),
                role: newAgentRole.trim(),
                description: newAgentDesc.trim(),
                voice: newAgentVoice,
                voiceStyle: computedStyle,
                avatarUrl: newAgentAvatarUrl ?? a.avatarUrl,
                contextFiles: newAgentFiles,
                mood: newAgentMood,
              }
            : a
        );
        availableAgentsRef.current = next;
        persistRosterAgentsToStorage(next);
        return next;
      });
      setArenaAgents((prev) => {
        const next = prev.map((a) =>
          a.id === editingAgentId
            ? {
                ...a,
                name: newAgentName.trim(),
                role: newAgentRole.trim(),
                description: newAgentDesc.trim(),
                voice: newAgentVoice,
                voiceStyle: computedStyle,
                avatarUrl: newAgentAvatarUrl ?? a.avatarUrl,
                contextFiles: newAgentFiles,
                mood: newAgentMood,
              }
            : a
        );
        arenaAgentsRef.current = next;
        persistArenaAgentIdsToStorage(next);
        return next;
      });
    } else {
      const colors = [
        { color: 'text-pink-400', bgColor: 'bg-pink-500/15' },
        { color: 'text-cyan-400', bgColor: 'bg-cyan-500/15' },
        { color: 'text-amber-400', bgColor: 'bg-amber-500/15' },
        { color: 'text-rose-400', bgColor: 'bg-rose-500/15' },
        { color: 'text-teal-400', bgColor: 'bg-teal-500/15' },
      ];
      const randomColor = colors[Math.floor(Math.random() * colors.length)];
      const customId = `custom-${Date.now()}`;
      const resolvedAvatar =
        newAgentAvatarUrl ||
        getUniqueAvatarForAgent(
          { id: customId, name: newAgentName.trim(), isCustom: true },
          availableAgentsRef.current
        );

      const newAgent: Agent = {
        id: customId,
        name: newAgentName.trim(),
        role: newAgentRole.trim(),
        description: newAgentDesc.trim(),
        voice: newAgentVoice,
        voiceStyle: computedStyle,
        contextFiles: newAgentFiles,
        mood: newAgentMood,
        icon: Bot,
        avatarUrl: resolvedAvatar,
        isMuted: false,
        isCustom: true,
        ...randomColor,
      };

      setAvailableAgents((prev) => {
        const next = [...prev, newAgent];
        availableAgentsRef.current = next;
        persistRosterAgentsToStorage(next);
        return next;
      });
      setArenaAgents((prev) => {
        const next = [...prev, newAgent];
        arenaAgentsRef.current = next;
        persistArenaAgentIdsToStorage(next);
        return next;
      });
    }

    setShowCreateModal(false);
  };

  const handleAgentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setIsUploadingAgentFiles(true);
    try {
      const parsed = await parseMultipleFiles(Array.from(fileList), hostNameRef.current || 'Host');
      setNewAgentFiles((prev) => [
        ...prev,
        ...parsed.map((f) => ({
          name: f.name,
          content: f.content,
          fileType: f.fileType,
          size: f.size,
          metadata: f.metadata,
        })),
      ]);
    } catch (err) {
      console.error('Failed to parse agent files:', err);
    } finally {
      setIsUploadingAgentFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Spotlight & Gallery Helpers
  const getAgentStatus = (agent: Agent): ParticipantStatus => {
    if (agent.isMuted) return 'idle';
    if (speakingAgentId === agent.id) return 'speaking';
    if (thinkingAgentId === agent.id) return 'thinking';
    if (raisedHands.some((h) => h.agentId === agent.id)) return 'hand-raised';
    if (isDiscussing || isUserSpeaking) return 'listening';
    return 'idle';
  };

  const spotlightAgent = useMemo(() => {
    if (arenaAgents.length === 0) return null;
    if (pinnedAgentId) {
      const pinned = arenaAgents.find((a) => a.id === pinnedAgentId);
      if (pinned) return pinned;
    }
    if (speakingAgentId) {
      const speaking = arenaAgents.find((a) => a.id === speakingAgentId);
      if (speaking) return speaking;
    }
    if (thinkingAgentId) {
      const thinking = arenaAgents.find((a) => a.id === thinkingAgentId);
      if (thinking) return thinking;
    }
    return arenaAgents[0];
  }, [arenaAgents, pinnedAgentId, speakingAgentId, thinkingAgentId]);

  const totalTiles = arenaAgents.length + 1;
  const galleryGridClasses = useMemo(() => {
    if (totalTiles <= 1) return 'grid-cols-1 max-w-4xl mx-auto';
    if (totalTiles === 2) return 'grid-cols-1 md:grid-cols-2 max-w-6xl mx-auto';
    if (totalTiles <= 4) return 'grid-cols-1 sm:grid-cols-2 max-w-6xl mx-auto';
    if (totalTiles <= 6) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
    return 'grid-cols-2 md:grid-cols-3 xl:grid-cols-4';
  }, [totalTiles]);

  const standbyAgents = useMemo(
    () => availableAgents.filter((a) => !arenaAgents.some((active) => active.id === a.id)),
    [availableAgents, arenaAgents]
  );

  const renderMeetingTile = (agent: Agent, compact = false) => {
    const handInfo = raisedHands.find((h) => h.agentId === agent.id);
    const isSpeaking = speakingAgentId === agent.id && !agent.isMuted;
    const isThinking = thinkingAgentId === agent.id && !agent.isMuted;

    return (
      <MeetingTile
        key={agent.id}
        agent={agent}
        roster={availableAgents}
        status={getAgentStatus(agent)}
        isSpeaking={isSpeaking}
        isThinking={isThinking}
        isHandRaised={Boolean(handInfo) && !agent.isMuted}
        handRaisedReason={handInfo?.reason}
        isWaitingForHost={waitingForHostAgentId === agent.id}
        isMuted={Boolean(agent.isMuted)}
        isPinned={pinnedAgentId === agent.id}
        compact={compact}
        audioLevel={isSpeaking ? speakerAudioLevel : 0}
        listenerCue={listenerCues[agent.id] || null}
        onRemove={() => removeAgent(agent.id)}
        onToggleMute={() => toggleAgentMute(agent.id)}
        onTogglePin={() => togglePinAgent(agent.id)}
        onDirectMention={handleDirectMention}
        onGrantFloor={() => handleGrantFloor(agent.id)}
        onPromptToSpeak={() => handlePromptAgentToSpeak(agent)}
        onEditPersonality={(ag) => handleOpenPersonalityModal(ag.id)}
        onGeneratePortrait={handleGenerateAgentPortrait}
        isGeneratingPortrait={Boolean(generatingPortraitIds[agent.id])}
      />
    );
  };

  return (
    <div className="flex flex-col h-screen w-screen bg-[#131314] text-[#F1F3F4] font-sans overflow-hidden">
      {/* Hidden Global File Input */}
      <input
        ref={globalFileInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.pptx,.xlsx,.csv,.html,.htm,.md,.txt,.json"
        onChange={handleGlobalFileUpload}
        className="hidden"
      />

      {/* Minimal 3-Zone Google Meet Top Bar */}
      <header className="h-13 px-5 border-b border-white/[0.06] bg-[#131314] flex items-center justify-between gap-8 shrink-0 z-20">
        {/* Zone 1: Brand Wordmark */}
        <div className="text-base font-semibold tracking-tight text-[#F1F3F4] whitespace-nowrap shrink-0 font-display">
          Conclave
        </div>

        {/* Zone 2: Concise Single-Line Workspace Links */}
        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#9AA0A6]">
          <button
            type="button"
            onClick={() => handleToggleSideTab('people')}
            className={`hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSideTab === 'people' ? 'text-[#8AB4F8]' : ''
            }`}
          >
            Team ({arenaAgents.length + 1})
          </button>
          <button
            type="button"
            onClick={() => handleToggleSideTab('materials')}
            className={`hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSideTab === 'materials' ? 'text-[#8AB4F8]' : ''
            }`}
          >
            Materials{files.length > 0 ? ` (${files.length})` : ''}
          </button>
          <button
            type="button"
            onClick={handleTogglePresent}
            className={`hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              meetingViewMode === 'presenting' ? 'text-[#8AB4F8]' : ''
            }`}
          >
            {meetingViewMode === 'presenting' ? 'Stop Sharing' : 'Share Screen'}
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Teammate
          </button>
        </nav>

        {/* Zone 3: Primary Call Discussion Action */}
        <div className="flex items-center gap-2 shrink-0">
          {isDiscussing ? (
            <button
              type="button"
              onClick={stopDiscussion}
              className="px-4 py-1.5 rounded-lg bg-[#F28B82]/15 hover:bg-[#F28B82]/25 text-[#F28B82] border border-[#F28B82]/35 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Pause Floor</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={arenaAgents.filter((a) => !a.isMuted).length === 0}
              onClick={() => startDiscussion(messagesRef.current)}
              className="px-4 py-1.5 rounded-lg bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Start Team Discussion</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Call Viewport + Collapsible Right Side Panel */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Primary Google Meet Video & Presentation Stage */}
        <main
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className="flex-1 relative flex flex-col min-w-0 min-h-0 p-3 sm:p-4 overflow-hidden"
        >
          {/* Drag & Drop File Overlay */}
          <AnimatePresence>
            {isDraggingFileOverStage && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-3 z-40 rounded-2xl bg-[#131314]/90 border-2 border-dashed border-[#8AB4F8] flex flex-col items-center justify-center gap-2 pointer-events-none"
              >
                <MonitorUp className="w-10 h-10 text-[#8AB4F8]" />
                <p className="text-sm font-semibold text-[#F1F3F4]">
                  Drop document to share and present to the call
                </p>
                <p className="text-xs text-[#9AA0A6]">
                  PDF, Word, PowerPoint, Excel, CSV, Markdown, or HTML
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Non-intrusive Upstream API / File Parsing Banner */}
          {(apiAlertMessage || isUploadingGlobalFiles) && (
            <div className="mb-3 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#282A2C] border border-white/12 text-xs shrink-0 z-30">
              <div className="flex items-center gap-2.5 min-w-0">
                {isUploadingGlobalFiles ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#8AB4F8] shrink-0" />
                    <span className="text-[#E8EAED] truncate">{uploadProgressText}</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-[#FDD663] shrink-0" />
                    <span className="text-[#E8EAED]">{apiAlertMessage}</span>
                  </>
                )}
              </div>
              {apiAlertMessage && (
                <button
                  type="button"
                  onClick={() => setApiAlertMessage(null)}
                  className="p-1 text-[#9AA0A6] hover:text-white rounded cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          {/* Floor Listening Status Banner when Host is Speaking */}
          <AnimatePresence>
            {floorStatus && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mb-2.5 mx-auto px-4 py-1.5 rounded-full bg-[#282A2C] border border-[#8AB4F8]/35 text-xs text-[#E8EAED] flex items-center gap-2 shadow-lg z-20 shrink-0"
              >
                <Mic className="w-3.5 h-3.5 text-[#8AB4F8]" />
                <span>{floorStatus.text}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Stage Layout Modes */}
          <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-y-auto">
            {meetingViewMode === 'presenting' ? (
              /* Presentation Stage (72% Shared Document/Whiteboard + 28% Live Team Filmstrip) */
              <div className="w-full h-full flex flex-col lg:flex-row gap-3 min-h-0">
                <div className="flex-1 min-w-0 min-h-0 h-full">
                  <PresentationStage
                    presentedFile={presentedFile}
                    allFiles={files}
                    whiteboardContent={whiteboardContent}
                    onChangeWhiteboard={setWhiteboardContent}
                    onSelectFile={setPresentedFile}
                    onStopPresenting={() => setMeetingViewMode('gallery')}
                    onAskTeamAboutStage={handleAskTeamAboutStage}
                    onSynthesizeWhiteboard={handleSynthesizeWhiteboard}
                    isSynthesizingWhiteboard={isSynthesizingWhiteboard}
                    onTriggerUpload={() => globalFileInputRef.current?.click()}
                    onDownloadFile={handleDownloadFile}
                  />
                </div>

                <div className="w-full lg:w-72 xl:w-80 flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto shrink-0 pb-1 lg:pb-0">
                  {arenaAgents.map((agent) => (
                    <div key={agent.id} className="w-56 lg:w-full shrink-0">
                      {renderMeetingTile(agent, true)}
                    </div>
                  ))}
                  <div className="w-56 lg:w-full shrink-0">
                    <UserVideoTile
                      isMuted={isMuted}
                      isCameraOn={isCameraOn}
                      isHandRaised={isHandRaised}
                      isUserSpeaking={isUserSpeaking}
                      audioLevel={userAudioLevel}
                      liveTranscript={liveTranscript}
                      userName={hostName}
                      isPushToTalkActive={isPushToTalkActive}
                      compact
                      onToggleMute={toggleMute}
                    />
                  </div>
                </div>
              </div>
            ) : meetingViewMode === 'speaker' && spotlightAgent ? (
              /* Active Speaker / Pinned Spotlight Mode */
              <div className="w-full h-full flex flex-col lg:flex-row gap-3 min-h-0">
                <div className="flex-1 min-w-0 min-h-0 flex items-center justify-center">
                  <div className="w-full max-h-full aspect-video">
                    {renderMeetingTile(spotlightAgent, false)}
                  </div>
                </div>

                <div className="w-full lg:w-72 flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto shrink-0">
                  {arenaAgents
                    .filter((a) => a.id !== spotlightAgent.id)
                    .map((agent) => (
                      <div key={agent.id} className="w-56 lg:w-full shrink-0">
                        {renderMeetingTile(agent, true)}
                      </div>
                    ))}
                  <div className="w-56 lg:w-full shrink-0">
                    <UserVideoTile
                      isMuted={isMuted}
                      isCameraOn={isCameraOn}
                      isHandRaised={isHandRaised}
                      isUserSpeaking={isUserSpeaking}
                      audioLevel={userAudioLevel}
                      liveTranscript={liveTranscript}
                      userName={hostName}
                      isPushToTalkActive={isPushToTalkActive}
                      compact
                      onToggleMute={toggleMute}
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* Authentic Google Meet 16:9 Tiled Gallery Grid */
              <div
                className={cn(
                  'w-full grid gap-3 sm:gap-3.5 content-center auto-rows-fr my-auto',
                  galleryGridClasses
                )}
              >
                <AnimatePresence mode="popLayout">
                  {arenaAgents.map((agent) => renderMeetingTile(agent, false))}
                </AnimatePresence>

                <UserVideoTile
                  isMuted={isMuted}
                  isCameraOn={isCameraOn}
                  isHandRaised={isHandRaised}
                  isUserSpeaking={isUserSpeaking}
                  audioLevel={userAudioLevel}
                  liveTranscript={liveTranscript}
                  userName={hostName}
                  isPushToTalkActive={isPushToTalkActive}
                  onToggleMute={toggleMute}
                />
              </div>
            )}
          </div>

          {/* Floating Emoji Reactions Overlay (Compositor transform & opacity only) */}
          <div className="pointer-events-none absolute inset-x-0 bottom-20 h-64 overflow-hidden z-30">
            <AnimatePresence>
              {floatingReactions.map((r) => (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, y: 40, scale: 0.8 }}
                  animate={{ opacity: [0, 1, 1, 0], y: -190, scale: [0.85, 1.15, 1] }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 3.1, ease: 'easeOut' }}
                  style={{ left: `${r.xPercent}%` }}
                  className="absolute bottom-0 flex flex-col items-center gap-1 will-change-transform"
                >
                  <span className="text-3xl drop-shadow-lg">{r.emoji}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#131314]/80 text-[10px] font-medium text-[#E8EAED] border border-white/10 whitespace-nowrap">
                    {r.senderName}
                  </span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {/* Live Google Meet Closed Captions Floating Above Bottom Bar */}
          {showCaptions && captionData && (
            <div className="mt-2 shrink-0 z-30">
              <ClosedCaptions
                speakerName={captionData.speaker}
                text={captionData.text}
                visible={showCaptions}
              />
            </div>
          )}
        </main>

        {/* Collapsible Unified Google Meet Right-Hand Side Drawer */}
        <AnimatePresence initial={false}>
          {activeSideTab && (
            <motion.aside
              initial={{ opacity: 0, x: 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 28 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="w-full sm:w-[368px] bg-[#1E1F20] border-l border-white/[0.08] flex flex-col shrink-0 z-30 h-full"
            >
              {/* Drawer Header & Segmented Switcher */}
              <div className="px-4 pt-3.5 pb-3 border-b border-white/[0.08] shrink-0">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-semibold text-[#F1F3F4] font-display">
                    {activeSideTab === 'people' && 'People & Roster'}
                    {activeSideTab === 'chat' && 'In-Call Messages'}
                    {activeSideTab === 'materials' && 'Shared Materials'}
                    {activeSideTab === 'controls' && 'Host Controls'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSideTab(null)}
                    className="p-1.5 rounded-full text-[#9AA0A6] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    title="Close panel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#131314]">
                  {(
                    [
                      { id: 'people', label: 'People' },
                      { id: 'chat', label: 'Chat' },
                      { id: 'materials', label: 'Files' },
                      { id: 'controls', label: 'Setup' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveSideTab(t.id)}
                      className={`py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        activeSideTab === t.id
                          ? 'bg-[#282A2C] text-[#8AB4F8]'
                          : 'text-[#9AA0A6] hover:text-[#E8EAED]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB 1: PEOPLE & STANDBY ROSTER */}
              {activeSideTab === 'people' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-6">
                  {/* Action Row */}
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="flex-1 py-2 px-3 rounded-xl bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create Teammate</span>
                    </button>
                    {arenaAgents.length > 0 && (
                      <button
                        type="button"
                        onClick={toggleMuteAllAi}
                        className={`py-2 px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                          areAllAiMuted
                            ? 'bg-[#F28B82]/15 text-[#F28B82] border-[#F28B82]/35'
                            : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border-white/10'
                        }`}
                      >
                        {areAllAiMuted ? (
                          <MicOff className="w-3.5 h-3.5" />
                        ) : (
                          <Mic className="w-3.5 h-3.5 text-[#81C995]" />
                        )}
                        <span>{areAllAiMuted ? 'Unmute All' : 'Mute All AI'}</span>
                      </button>
                    )}
                  </div>

                  {/* In Call Section */}
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#9AA0A6] mb-2.5">
                      <span>In this call</span>
                      <span className="font-mono tabular-nums">{arenaAgents.length + 1}</span>
                    </div>

                    <div className="space-y-1.5">
                      {/* Host Row */}
                      <div className="flex items-center justify-between p-2.5 rounded-xl bg-[#282A2C]/60">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#8AB4F8]/20 border border-[#8AB4F8]/35 text-[#8AB4F8] text-xs font-semibold flex items-center justify-center shrink-0">
                            {hostName.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#F1F3F4] truncate">
                              {hostName} (You)
                            </div>
                            <div className="text-[11px] text-[#9AA0A6]">Meeting Host</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={toggleMute}
                          className={`p-1.5 rounded-full cursor-pointer ${
                            isMuted ? 'text-[#F28B82]' : 'text-[#8AB4F8]'
                          }`}
                          title={isMuted ? 'Unmute your mic' : 'Mute your mic'}
                        >
                          {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                        </button>
                      </div>

                      {/* Active AI Participants */}
                      {arenaAgents.map((agent) => {
                        const avatar = getUniqueAvatarForAgent(agent, availableAgents);
                        const monogram = getAgentMonogramProfile(agent);
                        const isMutedAgent = Boolean(agent.isMuted);
                        const isCustom = isCustomAgent(agent);

                        return (
                          <div
                            key={agent.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#282A2C]/60 hover:bg-[#282A2C] transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className="w-8 h-8 rounded-full overflow-hidden shrink-0 border border-white/15 flex items-center justify-center text-[11px] font-semibold text-white"
                                style={!avatar ? { backgroundColor: `${monogram.accentHex}30` } : undefined}
                              >
                                {avatar ? (
                                  <img
                                    src={avatar}
                                    alt={agent.name}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover object-[center_20%]"
                                  />
                                ) : (
                                  <span>{monogram.initials}</span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-[#F1F3F4] truncate">
                                  {agent.name}
                                </div>
                                <div className="text-[11px] text-[#9AA0A6] truncate">
                                  {agent.role}
                                  {isCustom ? ' · Custom' : ''}
                                  {isMutedAgent ? ' · Muted' : ''}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => toggleAgentMute(agent.id)}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  isMutedAgent
                                    ? 'text-[#F28B82] bg-[#F28B82]/15'
                                    : 'text-[#9AA0A6] hover:text-white hover:bg-white/10'
                                }`}
                                title={isMutedAgent ? `Unmute ${agent.name}` : `Mute ${agent.name}`}
                              >
                                {isMutedAgent ? (
                                  <MicOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Mic className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePinAgent(agent.id)}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  pinnedAgentId === agent.id
                                    ? 'text-[#8AB4F8] bg-[#8AB4F8]/15'
                                    : 'text-[#9AA0A6] hover:text-white hover:bg-white/10'
                                }`}
                                title="Pin to stage"
                              >
                                <Pin className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(agent)}
                                className="p-1.5 rounded-lg text-[#9AA0A6] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                title="Edit persona & files"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeAgent(agent.id)}
                                className="p-1.5 rounded-lg text-[#9AA0A6] hover:text-[#F28B82] hover:bg-[#F28B82]/15 transition-colors cursor-pointer"
                                title="Remove from active call (keeps in roster)"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Standby Agent Roster (Not Currently in Active Call) */}
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#9AA0A6] mb-2.5">
                      <span>Standby Roster (Not listening in call)</span>
                      <span className="font-mono tabular-nums">{standbyAgents.length}</span>
                    </div>

                    {standbyAgents.length === 0 ? (
                      <p className="text-xs text-[#9AA0A6] py-3">
                        Everyone in your roster is currently on the call. Create a custom teammate anytime — they stay saved in your roster until you delete them.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {standbyAgents.map((agent) => {
                          const avatar = getUniqueAvatarForAgent(agent, availableAgents);
                          const monogram = getAgentMonogramProfile(agent);
                          const isCustom = isCustomAgent(agent);

                          return (
                            <div
                              key={agent.id}
                              draggable
                              onDragStart={(e) => handleDragStart(e, agent.id)}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#161719] border border-white/[0.06] hover:border-white/15 transition-colors"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div
                                  className="w-8 h-8 rounded-full overflow-hidden shrink-0 border border-white/10 flex items-center justify-center text-[11px] font-semibold text-white opacity-80"
                                  style={!avatar ? { backgroundColor: `${monogram.accentHex}25` } : undefined}
                                >
                                  {avatar ? (
                                    <img
                                      src={avatar}
                                      alt={agent.name}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover object-[center_20%]"
                                    />
                                  ) : (
                                    <span>{monogram.initials}</span>
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-[#E8EAED] truncate">
                                    {agent.name}
                                  </div>
                                  <div className="text-[11px] text-[#9AA0A6] truncate">
                                    {agent.role}
                                    {isCustom ? ' · Custom' : ''}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => addAgentToActiveCall(agent)}
                                  className="px-2.5 py-1 rounded-lg bg-[#8AB4F8]/15 hover:bg-[#8AB4F8]/25 text-[#8AB4F8] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  Join
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(agent)}
                                  className="p-1.5 rounded-lg text-[#9AA0A6] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                  title="Edit persona"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                {isCustom && (
                                  <button
                                    type="button"
                                    onClick={() => deleteAgentFromRoster(agent.id)}
                                    className="p-1.5 rounded-lg text-[#9AA0A6] hover:text-[#F28B82] hover:bg-[#F28B82]/15 transition-colors cursor-pointer"
                                    title="Permanently delete custom agent from roster"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: IN-CALL CHAT & LIVE TRANSCRIPT */}
              {activeSideTab === 'chat' && (
                <div className="flex-1 flex flex-col min-h-0">
                  <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                    {messages.length === 0 ? (
                      <div className="text-center py-12 px-4">
                        <MessageSquare className="w-8 h-8 text-[#5F6368] mx-auto mb-2" />
                        <p className="text-xs text-[#9AA0A6]">
                          Messages and spoken turns during the call appear here. Send a message or hold Spacebar to jump in.
                        </p>
                      </div>
                    ) : (
                      messages.map((msg) => {
                        const agent = availableAgents.find((a) => a.id === msg.agentId);
                        const seqInfo = debateFlowMap.get(msg.id) || {
                          sequenceId: `msg-${msg.id}`,
                          isDebateFlow: false,
                          isFirstInSequence: true,
                          isLastInSequence: true,
                          sequenceIndex: 1,
                          totalInSequence: 1,
                          currentAgentColor: getAgentColorInfo(msg.agentId),
                        };
                        return (
                          <DebateMessageItem
                            key={msg.id}
                            message={msg}
                            agent={agent}
                            roster={availableAgents}
                            sequenceInfo={seqInfo}
                            isCurrentlySpeaking={speakingAgentId === msg.agentId}
                            isCurrentlyThinking={thinkingAgentId === msg.agentId}
                            isHoveredSequence={hoveredSequenceId === seqInfo.sequenceId}
                            onHoverSequence={setHoveredSequenceId}
                          />
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Quick @Mention Row for Active Teammates */}
                  {arenaAgents.length > 0 && (
                    <div className="px-3 pt-2 pb-1 border-t border-white/[0.06] flex items-center gap-1.5 overflow-x-auto">
                      {arenaAgents.map((ag) => (
                        <button
                          key={ag.id}
                          type="button"
                          onClick={() => handleDirectMention(ag.name)}
                          className="px-2 py-1 rounded-lg bg-[#282A2C] hover:bg-[#37393B] text-[11px] text-[#E8EAED] shrink-0 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          @{ag.name.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Chat Input Form */}
                  <form onSubmit={handleSendMessage} className="p-3 border-t border-white/[0.08]">
                    <div className="flex items-center gap-2 bg-[#282A2C] rounded-full px-3.5 py-1.5 border border-white/10 focus-within:border-[#8AB4F8]">
                      <input
                        type="text"
                        value={userInput}
                        onChange={(e) => setUserInput(e.target.value)}
                        placeholder="Send a message to everyone..."
                        className="flex-1 bg-transparent text-xs text-[#F1F3F4] placeholder-[#9AA0A6] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!userInput.trim()}
                        className="p-1.5 rounded-full text-[#8AB4F8] hover:bg-white/10 disabled:opacity-35 transition-colors cursor-pointer"
                        title="Send message"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 3: SHARED MATERIALS & WHITEBOARD */}
              {activeSideTab === 'materials' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => globalFileInputRef.current?.click()}
                      className="py-2.5 px-3 rounded-xl bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePresentFileOnStage(null)}
                      className="py-2.5 px-3 rounded-xl bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <PenTool className="w-3.5 h-3.5 text-[#8AB4F8]" />
                      <span>Whiteboard</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-[#9AA0A6] leading-relaxed">
                    Every active participant (standard and custom) automatically reads shared PDFs, decks, spreadsheets, and docs.
                  </p>

                  {files.length === 0 ? (
                    <div className="py-10 px-4 text-center rounded-xl border border-dashed border-white/12">
                      <FileText className="w-7 h-7 text-[#5F6368] mx-auto mb-2" />
                      <p className="text-xs font-medium text-[#E8EAED] mb-1">
                        No shared documents yet
                      </p>
                      <p className="text-[11px] text-[#9AA0A6]">
                        Upload a deck, spreadsheet, or brief to review together on stage.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {files.map((file) => (
                        <div
                          key={file.id}
                          className="p-3 rounded-xl bg-[#282A2C]/70 border border-white/[0.07] space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="text-xs font-semibold text-[#F1F3F4] truncate">
                                {file.name}
                              </h4>
                              <p className="text-[11px] text-[#9AA0A6] mt-0.5">
                                {file.createdBy}
                                {file.size ? ` · ${formatFileSize(file.size)}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeleteFile(file.id)}
                              className="p-1 text-[#9AA0A6] hover:text-[#F28B82] rounded cursor-pointer shrink-0"
                              title="Remove file"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => handlePresentFileOnStage(file)}
                              className="px-2.5 py-1 rounded-lg bg-[#8AB4F8]/15 hover:bg-[#8AB4F8]/25 text-[#8AB4F8] text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <MonitorUp className="w-3 h-3" />
                              <span>Present</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAnalyzeFileWithBoard(file)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#E8EAED] text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Sparkles className="w-3 h-3 text-[#FDD663]" />
                              <span>Ask Team</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setSelectedFileForPreview(file)}
                              className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#E8EAED] text-[11px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Read</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadFile(file)}
                              className="p-1 rounded-lg text-[#9AA0A6] hover:text-white hover:bg-white/10 cursor-pointer ml-auto"
                              title="Download"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: HOST CONTROLS, AGENDA & AI ENGINE */}
              {activeSideTab === 'controls' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-5">
                  <div>
                    <label className="block text-xs font-medium text-[#E8EAED] mb-1.5">
                      Meeting Topic & Agenda
                    </label>
                    <textarea
                      value={task}
                      onChange={(e) => setTask(e.target.value)}
                      rows={3}
                      className="w-full p-3 rounded-xl bg-[#131314] border border-white/10 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] leading-relaxed resize-none focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#E8EAED] mb-1.5">
                      Your Display Name (Host)
                    </label>
                    <input
                      type="text"
                      value={hostName}
                      onChange={(e) => setHostName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-white/10 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-white/[0.08]">
                    <div className="text-xs font-medium text-[#9AA0A6]">
                      Voice & Intelligence Capabilities
                    </div>

                    {/* Voice Engine Selector */}
                    <div className="p-3 rounded-xl bg-[#282A2C]/60 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F1F3F4] flex items-center gap-1.5">
                          <Volume2 className="w-3.5 h-3.5 text-[#8AB4F8]" />
                          <span>Gemini 3.8 Neural Voices</span>
                        </div>
                        <p className="text-[11px] text-[#9AA0A6] mt-0.5">
                          Natural conversational tone & backchanneling
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const next = speechEngine === 'cloud' ? 'browser' : 'cloud';
                          setSpeechEngine(next);
                          setSpeechEnginePreference(next);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          speechEngine === 'cloud'
                            ? 'bg-[#8AB4F8] text-[#131314]'
                            : 'bg-[#131314] text-[#9AA0A6] border border-white/10'
                        }`}
                      >
                        {speechEngine === 'cloud' ? 'Neural' : 'Browser'}
                      </button>
                    </div>

                    {/* Deep Reasoning Toggle */}
                    <div className="p-3 rounded-xl bg-[#282A2C]/60 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F1F3F4] flex items-center gap-1.5">
                          <Brain className="w-3.5 h-3.5 text-[#C58AF9]" />
                          <span>Deep Reasoning (Gemini 4 Neon)</span>
                        </div>
                        <p className="text-[11px] text-[#9AA0A6] mt-0.5">
                          Extended multi-step strategic reasoning
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUseThinking((v) => !v)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          useThinking
                            ? 'bg-[#8AB4F8] text-[#131314]'
                            : 'bg-[#131314] text-[#9AA0A6] border border-white/10'
                        }`}
                      >
                        {useThinking ? 'On' : 'Fast'}
                      </button>
                    </div>

                    {/* Live Google Search Grounding */}
                    <div className="p-3 rounded-xl bg-[#282A2C]/60 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F1F3F4] flex items-center gap-1.5">
                          <Search className="w-3.5 h-3.5 text-[#81C995]" />
                          <span>Live Google Search Grounding</span>
                        </div>
                        <p className="text-[11px] text-[#9AA0A6] mt-0.5">
                          Pull live market figures & source citations
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUseSearch((v) => !v)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          useSearch
                            ? 'bg-[#8AB4F8] text-[#131314]'
                            : 'bg-[#131314] text-[#9AA0A6] border border-white/10'
                        }`}
                      >
                        {useSearch ? 'On' : 'Off'}
                      </button>
                    </div>

                    {/* Turn Pacing */}
                    <div className="p-3 rounded-xl bg-[#282A2C]/60 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#F1F3F4]">
                          Turn-Taking Cadence
                        </div>
                        <p className="text-[11px] text-[#9AA0A6] mt-0.5">
                          Yield floor after 50 words so others react
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSplitThoughtStrategy((s) =>
                            s === 'wait-for-others' ? 'multi-response' : 'wait-for-others'
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#131314] border border-white/10 text-xs text-[#E8EAED] cursor-pointer whitespace-nowrap"
                      >
                        {splitThoughtStrategy === 'wait-for-others' ? 'Yield Floor' : 'Full Point'}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenPersonalityModal()}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#282A2C] hover:bg-[#37393B] border border-white/10 text-xs font-medium text-[#E8EAED] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Sliders className="w-4 h-4 text-[#8AB4F8]" />
                    <span>Open Live Personality & Voice Tuner</span>
                  </button>
                </div>
              )}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Authentic Google Meet Control Bar */}
      <ZoomControlBar
        meetingTitle={task}
        onOpenControlsTab={() => handleToggleSideTab('controls')}
        isMuted={isMuted}
        onToggleMute={toggleMute}
        isPushToTalkActive={isPushToTalkActive}
        onStartPushToTalk={startPushToTalk}
        onStopPushToTalk={stopPushToTalk}
        isCameraOn={isCameraOn}
        onToggleCamera={() => setIsCameraOn((v) => !v)}
        isHandRaised={isHandRaised}
        onToggleHand={() => setIsHandRaised((v) => !v)}
        viewMode={meetingViewMode}
        onChangeViewMode={setMeetingViewMode}
        showCaptions={showCaptions}
        onToggleCaptions={() => setShowCaptions((v) => !v)}
        audioLevel={userAudioLevel}
        autoListen={autoListen}
        onToggleAutoListen={toggleAutoListen}
        ttsEnabled={useTTS}
        onToggleTTS={() => {
          const next = !useTTS;
          setUseTTS(next);
          if (!next) stopAllSpeech();
        }}
        onSendReaction={(emoji) => handleSendReaction(emoji)}
        onTogglePresent={handleTogglePresent}
        isPresenting={meetingViewMode === 'presenting'}
        onEndMeeting={endMeeting}
        onGenerateMinutes={handleGenerateMinutes}
        hasMessages={messages.length > 0}
        isGeneratingMinutes={isGeneratingMinutes}
        areAllAiMuted={areAllAiMuted}
        mutedAiCount={mutedAiCount}
        totalAiCount={arenaAgents.length}
        onToggleMuteAllAi={toggleMuteAllAi}
        activeSideTab={activeSideTab}
        onToggleSideTab={handleToggleSideTab}
        filesCount={files.length}
        unreadChatCount={unreadChatCount}
      />

      {/* Create / Edit Teammate Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="bg-[#1E1F20] border border-white/12 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#282A2C] border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Users className="w-5 h-5 text-[#8AB4F8]" />
                <h2 className="text-base font-semibold text-[#F1F3F4] font-display">
                  {editingAgentId ? 'Edit Teammate Persona' : 'Add Custom AI Teammate'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg text-[#9AA0A6] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrEditAgent} className="p-6 space-y-4 overflow-y-auto">
              {/* Widescreen 16:9 Studio Camera Preview + AI Generator */}
              <div className="flex flex-col sm:flex-row items-center gap-4 p-3.5 rounded-xl bg-[#131314] border border-white/[0.08]">
                <div className="w-40 aspect-video rounded-lg overflow-hidden bg-[#282A2C] border border-white/10 flex items-center justify-center shrink-0">
                  {newAgentAvatarUrl ? (
                    <img
                      src={newAgentAvatarUrl}
                      alt={newAgentName || 'Preview'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-[center_20%]"
                    />
                  ) : (
                    <span className="text-sm font-semibold text-[#9AA0A6]">
                      {(newAgentName || 'TM')
                        .split(/\s+/)
                        .map((w) => w[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="flex-1 text-center sm:text-left">
                  <div className="text-xs font-medium text-[#F1F3F4]">
                    16:9 Studio Webcam Feed
                  </div>
                  <p className="text-[11px] text-[#9AA0A6] mt-0.5 mb-2">
                    Generate a realistic webcam portrait tailored to this teammate’s name and role.
                  </p>
                  <button
                    type="button"
                    disabled={isGeneratingModalPortrait || (!newAgentName.trim() && !newAgentRole.trim())}
                    onClick={handleGenerateModalPortrait}
                    className="px-3 py-1.5 rounded-lg bg-[#8AB4F8]/15 hover:bg-[#8AB4F8]/25 text-[#8AB4F8] border border-[#8AB4F8]/30 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    {isGeneratingModalPortrait ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Generating Studio Camera...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-3.5 h-3.5" />
                        <span>Generate Studio Camera Portrait</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#E8EAED] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newAgentName}
                    onChange={(e) => setNewAgentName(e.target.value)}
                    placeholder="e.g., Elena Rostova"
                    className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-white/12 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#E8EAED] mb-1">
                    Role / Title
                  </label>
                  <input
                    type="text"
                    required
                    value={newAgentRole}
                    onChange={(e) => setNewAgentRole(e.target.value)}
                    placeholder="e.g., General Counsel"
                    className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-white/12 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E8EAED] mb-1">
                  Expertise, Perspective & Priorities
                </label>
                <textarea
                  required
                  rows={3}
                  value={newAgentDesc}
                  onChange={(e) => setNewAgentDesc(e.target.value)}
                  placeholder="Describe how they think, what data they care about, and how they contribute in team meetings..."
                  className="w-full p-3 rounded-xl bg-[#131314] border border-white/12 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] resize-none focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#E8EAED] mb-1">
                    Neural Voice
                  </label>
                  <select
                    value={newAgentVoice}
                    onChange={(e) => setNewAgentVoice(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-white/12 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] focus:outline-none"
                  >
                    <option value="Kore">Kore — Warm & Confident (Female)</option>
                    <option value="Fenrir">Fenrir — Grounded & Calm (Male)</option>
                    <option value="Aoede">Aoede — Articulate & Composed (Female)</option>
                    <option value="Zephyr">Zephyr — Bright & Expressive (Female)</option>
                    <option value="Puck">Puck — Candid & Crisp (Male)</option>
                    <option value="Charon">Charon — Poised & Analytical</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#E8EAED] mb-1">
                    Speaking Cadence Hint (Optional)
                  </label>
                  <input
                    type="text"
                    value={newAgentVoiceStyle}
                    onChange={(e) => setNewAgentVoiceStyle(e.target.value)}
                    placeholder="e.g., Calm, incisive legal counsel"
                    className="w-full px-3 py-2 rounded-xl bg-[#131314] border border-white/12 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] focus:outline-none"
                  />
                </div>
              </div>

              {/* Proprietary Specialist Reference Files */}
              <div className="p-3.5 rounded-xl bg-[#131314] border border-white/[0.08] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#E8EAED]">
                    Proprietary Reference Docs ({newAgentFiles.length})
                  </span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".pdf,.docx,.pptx,.xlsx,.csv,.html,.md,.txt,.json"
                    onChange={handleAgentFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isUploadingAgentFiles}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-lg bg-[#282A2C] hover:bg-[#37393B] text-xs text-[#8AB4F8] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3 h-3" />
                    <span>{isUploadingAgentFiles ? 'Reading...' : 'Attach Docs'}</span>
                  </button>
                </div>
                {newAgentFiles.length > 0 && (
                  <div className="space-y-1">
                    {newAgentFiles.map((f, idx) => (
                      <div
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[#1E1F20]"
                      >
                        <span className="truncate text-[#E8EAED]">{f.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setNewAgentFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-[#9AA0A6] hover:text-[#F28B82] ml-2 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <AgentMoodSliders mood={newAgentMood} onChange={setNewAgentMood} />

              <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-3">
                {editingAgentId &&
                isCustomAgent({
                  id: editingAgentId,
                  isCustom: availableAgents.find((a) => a.id === editingAgentId)?.isCustom,
                }) ? (
                  <button
                    type="button"
                    onClick={() => {
                      deleteAgentFromRoster(editingAgentId);
                      setShowCreateModal(false);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#F28B82]/15 hover:bg-[#F28B82]/25 text-[#F28B82] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete from Roster</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="px-4 py-2 rounded-xl bg-[#282A2C] hover:bg-[#37393B] text-xs font-medium text-[#E8EAED] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {editingAgentId ? 'Save Changes' : 'Save & Join Call'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Live Agent Personality & Voice Tuner Modal */}
      <AgentPersonalityModal
        isOpen={isPersonalityModalOpen}
        onClose={() => setIsPersonalityModalOpen(false)}
        agents={availableAgents}
        selectedAgentId={personalityModalAgentId}
        onSelectAgent={setPersonalityModalAgentId}
        onUpdatePersonality={handleUpdatePersonality}
      />

      {/* Shared File Reader & Presenter Modal */}
      <FileViewerModal
        file={selectedFileForPreview}
        onClose={() => setSelectedFileForPreview(null)}
        onAnalyzeWithBoard={handleAnalyzeFileWithBoard}
        onPresentToStage={handlePresentFileOnStage}
        onDownload={handleDownloadFile}
        onDelete={handleDeleteFile}
      />
    </div>
  );
}

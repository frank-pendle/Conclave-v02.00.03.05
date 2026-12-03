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
  UserPlus,
  LogOut,
  Clock,
  BarChart3,
  Image as ImageIcon,
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

import {
  Agent,
  AgentMood,
  Message,
  GeneratedFile,
  ChartAssetSpec,
  LiveCoordinatorForecast,
  MeetingViewMode,
  SidePanelTab,
  ParticipantStatus,
  RaisedHandInfo,
  MeetingPhase,
  ListenerCue,
  FloatingReaction,
  ConclaveSessionStage,
  SpeechKinematics,
  PresenceToast,
} from './types';
import { INITIAL_AGENTS, DEFAULT_MOOD } from './data/initialAgents';
import {
  playAgentSpeech,
  stopAllSpeech,
  playHandRaiseChime,
  playReactionPop,
  playJoinChime,
  playLeaveChime,
  subscribeSpeechState,
  isAnySpeechPlaying,
  getRecentAgentUtterances,
  clearRecentAgentUtterances,
  getSpeechEnginePreference,
  setSpeechEnginePreference,
  stripTtsAnnotationsForDisplay,
  ZERO_KINEMATICS,
} from './utils/speech';
import {
  MeetingListener,
  isQuestionUtterance,
  isAgentQuestionDirectedAtHost,
} from './utils/recognition';
import { MeetingTile } from './components/MeetingTile';
import { UserVideoTile } from './components/UserVideoTile';
import { ConclaveControlBar } from './components/ConclaveControlBar';
import { GreenRoomLobby } from './components/GreenRoomLobby';
import { ClosedCaptions } from './components/ClosedCaptions';
import { PresentationStage } from './components/PresentationStage';
import { DebateMessageItem } from './components/DebateMessageItem';
import { CallTranscriptPanel, triggerTranscriptDownload } from './components/CallTranscriptPanel';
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
const ACTIVE_AGENT_IDS_STORAGE_KEY = 'conclave_active_agent_ids';
const WHITEBOARD_STORAGE_KEY = 'conclave_whiteboard_v1';

const LEGACY_DEFAULT_NAMES = new Set([
  'Beppo (BPO)',
  'Beppo (BPO & Ops)',
  'Simone (SI)',
  'Simone (SI Partner)',
  'Mia (Marketing)',
  'Linus (CTO)',
]);

function isLegacySalesName(name?: string): boolean {
  if (!name) return false;
  const trimmed = name.trim();
  return /^sarah\b/i.test(trimmed) || trimmed === 'Sally (Sales)' || trimmed === 'Sally (Sales VP)';
}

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

function persistActiveAgentIdsToStorage(activeAgents: Agent[]): void {
  try {
    const ids = activeAgents.map((a) => a.id);
    localStorage.setItem(ACTIVE_AGENT_IDS_STORAGE_KEY, JSON.stringify(ids));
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
          const shouldResetName =
            !override.name ||
            LEGACY_DEFAULT_NAMES.has(override.name) ||
            (stdAgent.id === 'sales-expert' && isLegacySalesName(override.name));
          const cleanName = shouldResetName ? stdAgent.name : override.name;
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
            name: isLegacySalesName(ca.name) ? ca.name.replace(/^sarah\b/i, 'Sally') : ca.name,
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

  const hasSpokenRecently = recentHistory.slice(-4).some((m) => m.agentId === agent.id);
  if (!hasSpokenRecently) score += 14;

  return score;
}

function detectCalledAgents(
  text: string,
  activeAgents: Agent[],
  sharedFiles: GeneratedFile[] = [],
  recentHistory: Message[] = []
): { called: Agent[]; remaining: Agent[] } {
  const activeUnmuted = activeAgents.filter((a) => !a.isMuted);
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
  if (!text || !text.trim()) return [];

  let cleaned = text.trim().replace(/```[\s\S]*?```/g, '').trim();
  if (!cleaned) return [];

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

function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function App() {
  const [sessionStage, setSessionStage] = useState<ConclaveSessionStage>('lobby');
  const [availableAgents, setAvailableAgents] = useState<Agent[]>(() => loadInitialRosterAgents());

  const [activeCallAgents, setActiveCallAgents] = useState<Agent[]>(() => {
    const allRoster = loadInitialRosterAgents();
    try {
      const savedActiveIds =
        localStorage.getItem(ACTIVE_AGENT_IDS_STORAGE_KEY) ||
        localStorage.getItem('conclave_' + 'are' + 'na_agent_ids');
      if (savedActiveIds) {
        const parsedIds = JSON.parse(savedActiveIds);
        if (Array.isArray(parsedIds)) {
          const matched = parsedIds
            .map((id: string) => allRoster.find((a) => a.id === id))
            .filter((a): a is Agent => Boolean(a));
          if (matched.length > 0) {
            return matched;
          }
        }
      }
    } catch {}
    const defaultStandard = allRoster.filter((a) => !isCustomAgent(a)).slice(0, 3);
    return defaultStandard;
  });

  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem('conclave_messages');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((m: any) => ({
            ...m,
            agentName: isLegacySalesName(m.agentName) ? 'Sally Chen' : m.agentName,
            text: typeof m.text === 'string' ? m.text.replace(/\bSarah\b/g, 'Sally') : '',
            respondingTo: isLegacySalesName(m.respondingTo) ? 'Sally Chen' : m.respondingTo,
            timestamp: new Date(m.timestamp),
            isStreaming: false,
          }));
        }
      } catch {}
    }
    return [];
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
    const existing = localStorage.getItem(WHITEBOARD_STORAGE_KEY);
    if (existing) return existing.replace(/\bSarah\b/g, 'Sally');
    return `# Conclave Session Whiteboard\n\n- Subject: European Sovereign Cloud Rollout & Q4 Enterprise ARR Acceleration\n- Desired Outcome: Align on 6-week Frankfurt architecture, vendor consolidation, and commercial go/no-go milestones\n- Key Commercial Lead: Sally Chen · VP of Sales`;
  });

  const [presentedFile, setPresentedFile] = useState<GeneratedFile | null>(null);
  const [isSynthesizingWhiteboard, setIsSynthesizingWhiteboard] = useState(false);
  const [whiteboardLastAuthor, setWhiteboardLastAuthor] = useState<string | null>(null);

  // Conclave Subject, Desired Outcome & Default 30-Minute Duration
  const [task, setTask] = useState(
    'European Sovereign Cloud Rollout & Q4 Enterprise ARR Acceleration'
  );
  const [desiredOutcome, setDesiredOutcome] = useState(
    'Deliver a quick pitch on our Q4 expansion plan, establish clear purpose, and agree on engineering, operational, and sales milestones within 30 minutes.'
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(30 * 60);
  const [isStaffing, setIsStaffing] = useState(false);
  const [staffingSummary, setStaffingSummary] = useState<string | null>(null);
  const lastStaffedSubjectRef = useRef<string>(
    'European Sovereign Cloud Rollout & Q4 Enterprise ARR Acceleration'
  );

  const [userInput, setUserInput] = useState('');
  const [meetingViewMode, setMeetingViewMode] = useState<MeetingViewMode>('gallery');
  const [activeSideTab, setActiveSideTab] = useState<SidePanelTab>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [pinnedAgentId, setPinnedAgentId] = useState<string | null>(null);
  const [splitThoughtStrategy, setSplitThoughtStrategy] = useState<'wait-for-others' | 'multi-response'>('wait-for-others');

  // Meeting, Voice, Kinematics & Deliberate Thought Forecasting states
  const [isDiscussing, setIsDiscussing] = useState(false);
  const isDiscussingRef = useRef(false);
  const streamAbortRef = useRef<AbortController | null>(null);

  const [speakingAgentId, setSpeakingAgentId] = useState<string | null>(null);
  const [thinkingAgentId, setThinkingAgentId] = useState<string | null>(null);
  const [thinkingAgentLabel, setThinkingAgentLabel] = useState<string | null>(null);
  const [liveForecast, setLiveForecast] = useState<LiveCoordinatorForecast | null>(null);
  const turnsSinceLastVisualToolRef = useRef<number>(4);
  const [waitingForHostAgentId, setWaitingForHostAgentId] = useState<string | null>(null);
  const [waitingForHostPrompt, setWaitingForHostPrompt] = useState<string | null>(null);
  const [speechEngine, setSpeechEngine] = useState<'cloud' | 'browser'>(() => {
    const p = getSpeechEnginePreference();
    return p === 'browser' ? 'browser' : 'cloud';
  });
  const [apiAlertMessage, setApiAlertMessage] = useState<string | null>(null);

  // Google Meet Audio, Video, Reactions, Presence Toasts & Listener Cues
  const [isMuted, setIsMuted] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isHandRaised, setIsHandRaised] = useState(false);
  const isHandRaisedRef = useRef(false);
  isHandRaisedRef.current = isHandRaised;

  const [raisedHands, setRaisedHands] = useState<RaisedHandInfo[]>([]);
  const [listenerCues, setListenerCues] = useState<Record<string, ListenerCue>>({});
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);
  const [presenceToasts, setPresenceToasts] = useState<PresenceToast[]>([]);

  const [showCaptions, setShowCaptions] = useState(true);
  const [autoListen, setAutoListen] = useState(false);
  const [useTTS, setUseTTS] = useState(true);
  const [userAudioLevel, setUserAudioLevel] = useState(0);
  const [speakerAudioLevel, setSpeakerAudioLevel] = useState(0);
  const [speakerKinematics, setSpeakerKinematics] = useState<SpeechKinematics>(ZERO_KINEMATICS);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [captionData, setCaptionData] = useState<{ speaker: string; text: string } | null>(null);
  const [isGeneratingMinutes, setIsGeneratingMinutes] = useState(false);

  // Push-to-Talk & Personality Modal
  const [isPushToTalkActive, setIsPushToTalkActive] = useState(false);
  const isPushToTalkActiveRef = useRef(false);
  const [isPersonalityModalOpen, setIsPersonalityModalOpen] = useState(false);
  const [personalityModalAgentId, setPersonalityModalAgentId] = useState<string>('');

  // Gemini 4 Capabilities & Meeting Phase
  const [useSearch, setUseSearch] = useState(false);
  const [useThinking, setUseThinking] = useState(false);
  const [hoveredSequenceId, setHoveredSequenceId] = useState<string | null>(null);
  const [meetingPhase, setMeetingPhase] = useState<MeetingPhase>('greetings');
  const meetingPhaseRef = useRef<MeetingPhase>('greetings');
  meetingPhaseRef.current = meetingPhase;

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
  const timeMilestonesAnnouncedRef = useRef<Set<number>>(new Set());

  // Live Refs for Async Autonomous Conclave Engine
  const messagesRef = useRef<Message[]>(messages);
  messagesRef.current = messages;

  const activeCallAgentsRef = useRef<Agent[]>(activeCallAgents);
  activeCallAgentsRef.current = activeCallAgents;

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

  const desiredOutcomeRef = useRef<string>(desiredOutcome);
  desiredOutcomeRef.current = desiredOutcome;

  const remainingSecondsRef = useRef<number>(remainingSeconds);
  remainingSecondsRef.current = remainingSeconds;

  const durationMinutesRef = useRef<number>(durationMinutes);
  durationMinutesRef.current = durationMinutes;

  const sessionStageRef = useRef<ConclaveSessionStage>(sessionStage);
  sessionStageRef.current = sessionStage;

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
    return activeCallAgentsRef.current.some((a) => a.id === agentId);
  }, []);

  const isAgentUnmutedInActiveCall = useCallback((agentId: string): boolean => {
    return activeCallAgentsRef.current.some((a) => a.id === agentId && !a.isMuted);
  }, []);

  const mutedAiCount = useMemo(
    () => activeCallAgents.filter((a) => a.isMuted).length,
    [activeCallAgents]
  );
  const areAllAiMuted = useMemo(
    () => activeCallAgents.length > 0 && activeCallAgents.every((a) => a.isMuted),
    [activeCallAgents]
  );
  const spokenTurnCount = useMemo(
    () =>
      messages.filter(
        (m) => m.agentId !== 'system' && stripTtsAnnotationsForDisplay(m.text).trim().length > 0
      ).length,
    [messages]
  );

  const pushPresenceToast = useCallback(
    (
      agentName: string,
      agentRole: string,
      type: 'joined' | 'left' | 'shared',
      detail?: string
    ) => {
      const toast: PresenceToast = {
        id: `${Date.now()}-${Math.random()}`,
        agentName,
        agentRole,
        type,
        detail,
        createdAt: Date.now(),
      };
      setPresenceToasts((prev) => [...prev.slice(-3), toast]);
    },
    []
  );

  // Live 30-Minute Conclave Countdown Clock while in Active Call
  useEffect(() => {
    if (sessionStage !== 'active') return;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => {
        const next = prev > 0 ? prev - 1 : 0;
        remainingSecondsRef.current = next;
        return next;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [sessionStage]);

  const handleExtendTimeMinutes = useCallback((mins: number) => {
    setRemainingSeconds((prev) => {
      const next = prev + mins * 60;
      remainingSecondsRef.current = next;
      return next;
    });
  }, []);

  // Persist roster, active call, transcript, files, and whiteboard
  useEffect(() => {
    persistRosterAgentsToStorage(availableAgents);
  }, [availableAgents]);

  useEffect(() => {
    persistActiveAgentIdsToStorage(activeCallAgents);
  }, [activeCallAgents]);

  useEffect(() => {
    try {
      localStorage.setItem('conclave_messages', JSON.stringify(messages));
    } catch {}
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem('conclave_files', JSON.stringify(files));
    } catch {
      try {
        const compactFiles = files.map((f) =>
          f.imageUrl && f.imageUrl.length > 50000 ? { ...f, imageUrl: undefined } : f
        );
        localStorage.setItem('conclave_files', JSON.stringify(compactFiles));
      } catch {}
    }
  }, [files]);

  useEffect(() => {
    try {
      localStorage.setItem(WHITEBOARD_STORAGE_KEY, whiteboardContent);
    } catch {}
  }, [whiteboardContent]);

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

  // Expire temporary listener cues, floating reactions & presence toasts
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
      setPresenceToasts((prev) => {
        const filtered = prev.filter((t) => now - t.createdAt < 4600);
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

  const triggerOrganicListenerCues = useCallback(
    (speaker: Agent, spokenText: string) => {
      const activeListeners = activeCallAgentsRef.current.filter(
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

      if (activeListeners.length > 0 && spokenText.length > 45 && Math.random() < 0.4) {
        const reactor = shuffled[0];
        const temp = reactor.mood?.temperament ?? 50;
        const emoji = temp >= 68 ? '🤔' : temp <= 38 ? '👍' : '🎯';
        setTimeout(() => {
          if (isDiscussingRef.current && isAgentUnmutedInActiveCall(reactor.id)) {
            handleSendReaction(emoji, reactor.name.split(' ')[0], reactor.id);
          }
        }, 950);
      }
    },
    [handleSendReaction, isAgentUnmutedInActiveCall]
  );

  // Immediately cut off any ongoing agent speech/stream and yield the floor to the human Host
  const interruptAndClearBacklog = useCallback(() => {
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    stopAllSpeech();
    isDiscussingRef.current = false;
    setIsDiscussing(false);
    setSpeakingAgentId(null);
    setThinkingAgentId(null);
    setWaitingForHostAgentId(null);
    setWaitingForHostPrompt(null);
    setRaisedHands([]);
    setListenerCues({});
    setCaptionData(null);
    setSpeakerAudioLevel(0);
    setSpeakerKinematics(ZERO_KINEMATICS);
    listenerRef.current?.setAgentSpeaking(false);
  }, []);

  const handleUserFinalSpeech = useCallback(
    (text: string, _isQuestion: boolean = false) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (sessionStageRef.current !== 'active') return;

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
      setIsHandRaised(false);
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
        if (sessionStageRef.current === 'active') {
          interruptAndClearBacklog();
          setCaptionData({ speaker: `${hostNameRef.current} (Host)`, text: transcript });
        }
        setLiveTranscript(transcript);
        setIsUserSpeaking(true);
      },
      (silenceText, isQuestion) => {
        handleUserFinalSpeech(silenceText, isQuestion);
      },
      (level) => {
        setUserAudioLevel(level);
        if (level > 0.08) setIsUserSpeaking(true);
      },
      () => {
        if (sessionStageRef.current === 'active') {
          interruptAndClearBacklog();
          setFloorStatus({
            status: 'speaking',
            text: `${hostNameRef.current} is speaking — Conclave listening...`,
          });
        }
        setIsUserSpeaking(true);
      },
      (remainingSec, totalSec, isQuestion) => {
        if (sessionStageRef.current !== 'active') return;
        if (remainingSec > 0) {
          setFloorStatus({
            status: 'holding',
            remaining: remainingSec,
            total: totalSec,
            isQuestion,
            text: isQuestion
              ? `Responding in ${remainingSec.toFixed(1)}s (press Enter to send now)`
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
      if (remaining.trim() && sessionStageRef.current === 'active') {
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
    if (sessionStageRef.current !== 'active') return;
    if (isPushToTalkActiveRef.current) return;
    isPushToTalkActiveRef.current = true;
    setIsPushToTalkActive(true);
    interruptAndClearBacklog();
    setIsHandRaised(false);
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

  // Raise Hand: immediately interrupts & pauses autonomous AI dialogue so the human Host can take the floor
  const handleToggleHostHand = useCallback(() => {
    setIsHandRaised((prev) => {
      const next = !prev;
      isHandRaisedRef.current = next;
      if (next) {
        interruptAndClearBacklog();
        playHandRaiseChime();
        setWaitingForHostPrompt(
          `${hostNameRef.current}'s hand is raised — AI teammates paused so you have the floor.`
        );
      } else {
        setWaitingForHostPrompt(null);
      }
      return next;
    });
  }, [interruptAndClearBacklog]);

  // Spacebar Push-to-Talk & Enter Instant Floor Flush
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (sessionStageRef.current !== 'active') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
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
      if (sessionStageRef.current !== 'active') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      ) {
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
      const targetId = agentId || activeCallAgents[0]?.id || availableAgents[0]?.id;
      if (targetId) {
        setPersonalityModalAgentId(targetId);
        setIsPersonalityModalOpen(true);
      }
    },
    [activeCallAgents, availableAgents]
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
      setActiveCallAgents((prev) => {
        const next = prev.map((a) =>
          a.id === agentId
            ? { ...a, mood: updatedMood, ...(updatedVoice ? { voice: updatedVoice } : {}) }
            : a
        );
        activeCallAgentsRef.current = next;
        return next;
      });
    },
    []
  );

  // On-demand ultra-lifelike 16:9 webcam portrait generation via /api/generate-avatar (gemini-nano-banana-2.1)
  const handleGenerateAgentPortrait = useCallback(async (agent: Agent) => {
    setGeneratingPortraitIds((prev) => ({ ...prev, [agent.id]: true }));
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
        }
        return;
      }

      setAvailableAgents((prev) => {
        const next = prev.map((a) => (a.id === agent.id ? { ...a, avatarUrl: data.imageUrl } : a));
        availableAgentsRef.current = next;
        persistRosterAgentsToStorage(next);
        return next;
      });
      setActiveCallAgents((prev) => {
        const next = prev.map((a) => (a.id === agent.id ? { ...a, avatarUrl: data.imageUrl } : a));
        activeCallAgentsRef.current = next;
        return next;
      });
    } catch (err: any) {
      console.warn('Portrait generation warning:', err?.message);
    } finally {
      setGeneratingPortraitIds((prev) => ({ ...prev, [agent.id]: false }));
    }
  }, []);

  // Create & register a dynamic custom specialist (persists to Conclave Roster + generates lifelike portrait)
  const registerCreatedSpecialist = useCallback(
    (spec: {
      name: string;
      role: string;
      description: string;
      voice?: string;
      voiceStyle?: string;
      temperament?: number;
      verbosity?: number;
      riskTolerance?: number;
      reasoningStyle?: number;
    }): Agent => {
      const safeName = isLegacySalesName(spec.name)
        ? spec.name.replace(/^sarah\b/i, 'Elena')
        : spec.name.trim();

      // Reuse if an identical custom specialist name already exists in availableAgents
      const existing = availableAgentsRef.current.find(
        (a) => a.name.toLowerCase() === safeName.toLowerCase()
      );
      if (existing) {
        return { ...existing, isMuted: false };
      }

      const colors = [
        { color: 'text-teal-400', bgColor: 'bg-teal-500/15' },
        { color: 'text-pink-400', bgColor: 'bg-pink-500/15' },
        { color: 'text-cyan-400', bgColor: 'bg-cyan-500/15' },
        { color: 'text-amber-400', bgColor: 'bg-amber-500/15' },
        { color: 'text-violet-400', bgColor: 'bg-violet-500/15' },
      ];
      const chosenColor = colors[Math.floor(Math.random() * colors.length)];
      const customId = `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

      const created: Agent = {
        id: customId,
        name: safeName,
        role: spec.role.trim(),
        description: spec.description.trim(),
        voice: spec.voice || 'Kore',
        voiceStyle:
          spec.voiceStyle ||
          `Natural, articulate ${spec.role} speaking candidly on a live Conclave Google Meet call`,
        mood: {
          temperament: spec.temperament ?? 52,
          verbosity: spec.verbosity ?? 40,
          riskTolerance: spec.riskTolerance ?? 48,
          reasoningStyle: spec.reasoningStyle ?? 45,
        },
        icon: Bot,
        avatarUrl: undefined,
        isMuted: false,
        isCustom: true,
        ...chosenColor,
      };

      setAvailableAgents((prev) => {
        const next = [...prev, created];
        availableAgentsRef.current = next;
        persistRosterAgentsToStorage(next);
        return next;
      });

      // Kick off background 1K 16:9 gemini-nano-banana-2.1 webcam portrait generation immediately
      void handleGenerateAgentPortrait(created);

      return created;
    },
    [handleGenerateAgentPortrait]
  );

  // Smart Pre-Call Conclave Staffing for Established Subject
  const handleSmartStaffSubject = useCallback(async () => {
    const cleanSubject = taskRef.current.trim();
    if (!cleanSubject || isStaffing) return;

    setIsStaffing(true);
    setApiAlertMessage(null);
    try {
      const rosterPayload = availableAgentsRef.current.map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        description: a.description,
      }));

      const res = await fetch('/api/staff-meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: cleanSubject,
          desiredOutcome: desiredOutcomeRef.current,
          openingPitch: desiredOutcomeRef.current,
          existingRoster: rosterPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setApiAlertMessage(
          `${data.error || 'Could not auto-assemble Conclave team.'} Check Settings > Secrets if needed.`
        );
        return;
      }

      const selectedIds: string[] = Array.isArray(data.selectedExistingIds)
        ? data.selectedExistingIds
        : [];
      const matchedExisting = selectedIds
        .map((id) => availableAgentsRef.current.find((a) => a.id === id))
        .filter((a): a is Agent => Boolean(a))
        .map((a) => ({ ...a, isMuted: false }));

      const createdSpecialists: Agent[] = [];
      if (Array.isArray(data.newSpecialists)) {
        for (const spec of data.newSpecialists.slice(0, 2)) {
          if (spec?.name && spec?.role && spec?.description) {
            createdSpecialists.push(registerCreatedSpecialist(spec));
          }
        }
      }

      const assembled = [...matchedExisting, ...createdSpecialists];
      if (assembled.length > 0) {
        activeCallAgentsRef.current = assembled;
        setActiveCallAgents(assembled);
        persistActiveAgentIdsToStorage(assembled);
      }

      lastStaffedSubjectRef.current = cleanSubject;

      if (data.purposeSummary) {
        setStaffingSummary(data.purposeSummary);
      }

      const points = Array.isArray(data.suggestedTalkingPoints) ? data.suggestedTalkingPoints : [];
      const wb = `# Conclave Session — ${cleanSubject}\n\n- **Purpose & Desired Outcome**: ${
        data.purposeSummary || desiredOutcomeRef.current || 'Establish clear decisions within 30 minutes'
      }${points.length > 0 ? `\n\n## Initial Discussion Points\n${points.map((p: string) => `- ${p}`).join('\n')}` : ''}`;
      setWhiteboardContent(wb);
    } catch (err: any) {
      setApiAlertMessage(err?.message || 'Smart staffing failed.');
    } finally {
      setIsStaffing(false);
    }
  }, [isStaffing, registerCreatedSpecialist]);

  // Enter Active Conclave Call from Green-Room Lobby
  const handleJoinConclave = async () => {
    const cleanSubject = task.trim();
    if (!cleanSubject) return;

    // If the user typed a new subject without clicking "Assemble Team for Subject" yet, staff automatically!
    if (lastStaffedSubjectRef.current !== cleanSubject) {
      await handleSmartStaffSubject();
    }

    // Ensure at least 2 unmuted colleagues are on camera
    if (activeCallAgentsRef.current.length === 0) {
      const fallback = availableAgentsRef.current.slice(0, 3).map((a) => ({ ...a, isMuted: false }));
      activeCallAgentsRef.current = fallback;
      setActiveCallAgents(fallback);
    }

    const totalSecs = durationMinutes * 60;
    setRemainingSeconds(totalSecs);
    remainingSecondsRef.current = totalSecs;
    timeMilestonesAnnouncedRef.current = new Set();

    setMeetingPhase('greetings');
    meetingPhaseRef.current = 'greetings';
    setWaitingForHostAgentId(null);
    setWaitingForHostPrompt(null);
    setThinkingAgentLabel(null);
    setLiveForecast(null);
    setWhiteboardLastAuthor(null);
    turnsSinceLastVisualToolRef.current = 3;
    setRaisedHands([]);
    setListenerCues({});

    const openingSummary = desiredOutcome.trim()
      ? `Conclave started — Subject: "${cleanSubject}" · Desired Outcome: ${desiredOutcome.trim()}`
      : `Conclave started — Subject: "${cleanSubject}"`;

    const kickoffMsg: Message = {
      id: `kickoff-${Date.now()}`,
      agentId: 'system',
      agentName: 'Conclave Session',
      text: openingSummary,
      timestamp: new Date(),
    };

    const freshHistory = [kickoffMsg];
    messagesRef.current = freshHistory;
    setMessages(freshHistory);

    setSessionStage('active');
    sessionStageRef.current = 'active';
    playJoinChime();

    // Launch natural Opening Arc (quick greetings -> pitch/purpose alignment -> autonomous flow)
    setTimeout(() => {
      if (sessionStageRef.current === 'active') {
        void startDiscussionRef.current(freshHistory);
      }
    }, 350);
  };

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
      const parsedFiles = await parseMultipleFiles(
        fileList,
        hostNameRef.current || 'Host',
        (completed, total) => {
          setUploadProgressText(`Reading document ${completed} of ${total}...`);
        }
      );

      if (parsedFiles.length > 0) {
        const updatedFiles = [...parsedFiles, ...filesRef.current];
        filesRef.current = updatedFiles;
        setFiles(updatedFiles);

        if (autoPresentFirst && sessionStageRef.current === 'active') {
          setPresentedFile(parsedFiles[0]);
          setMeetingViewMode('presenting');
        }

        if (sessionStageRef.current === 'active') {
          const summaries = parsedFiles
            .map(
              (f) =>
                `"${f.name}" (${f.metadata?.summary || f.fileType?.toUpperCase() || 'Document'})`
            )
            .join(', ');

          const sysMsg: Message = {
            id: `${Date.now()}-${Math.random()}`,
            agentId: 'system',
            agentName: 'Conclave Materials',
            text: `Shared with Conclave: ${summaries}. Everyone on the call can now read and cite these materials.`,
            timestamp: new Date(),
          };

          const updatedMsgs = [...messagesRef.current, sysMsg];
          messagesRef.current = updatedMsgs;
          setMessages(updatedMsgs);
        }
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
    const prompt = `Team, I'm sharing "${file.name}" on screen in Conclave. Walk me through the biggest takeaways, risks, or numbers that stand out from your perspective.`;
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

    if (activeCallAgentsRef.current.some((a) => !a.isMuted)) {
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

    if (activeCallAgentsRef.current.some((a) => !a.isMuted)) {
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
      const prompt = `Update this live Conclave meeting whiteboard with crisp bulleted decisions, key numbers, open risks, and named action owners from the call transcript so far. Keep it concise, scannable, and practical.

Subject: ${taskRef.current}
Desired Outcome: ${desiredOutcomeRef.current}
Current Whiteboard:
${whiteboardContentRef.current}

Recent Conclave Transcript:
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
    if (file.assetKind === 'image' && file.imageUrl) {
      const a = document.createElement('a');
      a.href = file.imageUrl;
      const safeName = file.name.replace(/[^a-z0-9_-]+/gi, '_');
      a.download = `${safeName}.png`;
      a.click();
      return;
    }

    if (file.assetKind === 'chart' && file.chartSpec) {
      const sp = file.chartSpec;
      const hasSec = sp.dataPoints.some((d) => typeof d.secondaryValue === 'number');
      const header = hasSec
        ? `Category,"${sp.seriesLabel}","${sp.secondarySeriesLabel || 'Secondary'}",Notes`
        : `Category,"${sp.seriesLabel}",Notes`;
      const rows = sp.dataPoints.map((d) =>
        hasSec
          ? `"${d.label}",${d.value},${d.secondaryValue ?? ''},"${(d.note || '').replace(/"/g, '""')}"`
          : `"${d.label}",${d.value},"${(d.note || '').replace(/"/g, '""')}"`
      );
      const csvContent = `${header}\n${rows.join('\n')}\n\n"Takeaway","${(sp.takeaway || '').replace(
        /"/g,
        '""'
      )}"`;
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${file.name.replace(/[^a-z0-9_-]+/gi, '_')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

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

  const addAgentToActiveCall = useCallback(
    (agent: Agent, withChime = true) => {
      setActiveCallAgents((prev) => {
        if (prev.some((a) => a.id === agent.id)) return prev;
        const unmutedAgent = { ...agent, isMuted: false };
        const next = [...prev, unmutedAgent];
        activeCallAgentsRef.current = next;
        if (withChime && sessionStageRef.current === 'active') {
          playJoinChime();
          pushPresenceToast(agent.name, agent.role, 'joined');
        }
        return next;
      });
      setAvailableAgents((prev) =>
        prev.map((a) => (a.id === agent.id ? { ...a, isMuted: false } : a))
      );
    },
    [pushPresenceToast]
  );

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
    if (agent && !activeCallAgentsRef.current.find((a) => a.id === agentId)) {
      addAgentToActiveCall(agent, true);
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

  // Remove participant from active call (stays in Conclave Roster; immediately stops listening, reacting, or speaking)
  const removeAgent = useCallback(
    (id: string, withChime = false) => {
      const departing = activeCallAgentsRef.current.find((a) => a.id === id);
      const nextActive = activeCallAgentsRef.current.filter((a) => a.id !== id);
      activeCallAgentsRef.current = nextActive;
      setActiveCallAgents(nextActive);

      if (departing && withChime && sessionStageRef.current === 'active') {
        playLeaveChime();
        pushPresenceToast(departing.name, departing.role, 'left');
      }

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
        setSpeakerKinematics(ZERO_KINEMATICS);
        listenerRef.current?.setAgentSpeaking(false);
      }

      if (thinkingAgentId === id) {
        streamAbortRef.current?.abort();
        setThinkingAgentId(null);
      }

      if (waitingForHostAgentId === id) {
        setWaitingForHostAgentId(null);
      }

      if (!nextActive.some((a) => !a.isMuted)) {
        streamAbortRef.current?.abort();
        isDiscussingRef.current = false;
        setIsDiscussing(false);
      }
      persistActiveAgentIdsToStorage(nextActive);
    },
    [speakingAgentId, thinkingAgentId, waitingForHostAgentId, pinnedAgentId, pushPresenceToast]
  );

  // Permanently delete a custom agent from the Conclave Roster
  const deleteAgentFromRoster = useCallback(
    (id: string) => {
      const nextActive = activeCallAgentsRef.current.filter((a) => a.id !== id);
      activeCallAgentsRef.current = nextActive;
      setActiveCallAgents(nextActive);
      persistActiveAgentIdsToStorage(nextActive);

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
        setSpeakerKinematics(ZERO_KINEMATICS);
        listenerRef.current?.setAgentSpeaking(false);
      }
      if (thinkingAgentId === id) {
        streamAbortRef.current?.abort();
        setThinkingAgentId(null);
      }
      if (waitingForHostAgentId === id) {
        setWaitingForHostAgentId(null);
      }
      if (!nextActive.some((a) => !a.isMuted)) {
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
      const target = activeCallAgentsRef.current.find((a) => a.id === agentId);
      if (!target) return;
      const nextMuted = !target.isMuted;

      const nextActive = activeCallAgentsRef.current.map((a) =>
        a.id === agentId ? { ...a, isMuted: nextMuted } : a
      );
      activeCallAgentsRef.current = nextActive;
      setActiveCallAgents(nextActive);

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
          setSpeakerKinematics(ZERO_KINEMATICS);
          listenerRef.current?.setAgentSpeaking(false);
        }
        if (thinkingAgentId === agentId) {
          streamAbortRef.current?.abort();
          setThinkingAgentId(null);
        }
        if (waitingForHostAgentId === agentId) {
          setWaitingForHostAgentId(null);
        }
        if (!nextActive.some((a) => !a.isMuted)) {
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
    if (activeCallAgentsRef.current.length === 0) return;
    const currentlyAllMuted = activeCallAgentsRef.current.every((a) => a.isMuted);
    const nextMuted = !currentlyAllMuted;

    const nextActive = activeCallAgentsRef.current.map((a) => ({ ...a, isMuted: nextMuted }));
    activeCallAgentsRef.current = nextActive;
    setActiveCallAgents(nextActive);

    const activeIds = new Set(nextActive.map((a) => a.id));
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
      setWaitingForHostPrompt(null);
      setRaisedHands([]);
      setListenerCues({});
      setCaptionData(null);
      setSpeakerAudioLevel(0);
      setSpeakerKinematics(ZERO_KINEMATICS);
      listenerRef.current?.setAgentSpeaking(false);
    }
  }, []);

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!userInput.trim()) return;

    interruptAndClearBacklog();
    setIsHandRaised(false);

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

    if (activeCallAgentsRef.current.some((a) => !a.isMuted)) {
      startDiscussionRef.current(newMessages);
    }
  };

  const generateAgentVisualInBackground = useCallback(
    async (assetId: string, title: string, visualPrompt: string, createdBy: string) => {
      try {
        const res = await fetch('/api/generate-visual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, visualPrompt, createdBy }),
        });
        const data = await res.json();
        if (!res.ok || !data.imageUrl) {
          setFiles((prev) => {
            const next = prev.map((f) =>
              f.id === assetId
                ? {
                    ...f,
                    isGeneratingAsset: false,
                    assetError: data.error || 'Visual preview unavailable — caption retained.',
                  }
                : f
            );
            filesRef.current = next;
            return next;
          });
          setPresentedFile((curr) =>
            curr && curr.id === assetId
              ? {
                  ...curr,
                  isGeneratingAsset: false,
                  assetError: data.error || 'Visual preview unavailable — caption retained.',
                }
              : curr
          );
          return;
        }

        setFiles((prev) => {
          const next = prev.map((f) =>
            f.id === assetId
              ? { ...f, imageUrl: data.imageUrl, isGeneratingAsset: false }
              : f
          );
          filesRef.current = next;
          return next;
        });
        setPresentedFile((curr) =>
          curr && curr.id === assetId
            ? { ...curr, imageUrl: data.imageUrl, isGeneratingAsset: false }
            : curr
        );
      } catch (err: any) {
        setFiles((prev) => {
          const next = prev.map((f) =>
            f.id === assetId
              ? {
                  ...f,
                  isGeneratingAsset: false,
                  assetError: err?.message || 'Visual generation interrupted.',
                }
              : f
          );
          filesRef.current = next;
          return next;
        });
      }
    },
    []
  );

  /**
   * Autonomous Conclave Meeting Engine:
   * - Pre-processes human social/conversational cues (e.g. greetings, questions, pushback, material/screen references)
   * - Forecasts multi-step colleague thoughts before each turn so responses are deliberate, intelligent, and grounded
   * - Empowers agents to update the Shared Whiteboard and create interactive Charts, 16:9 Visuals, and Briefs live
   * - Coordinates greetings -> alignment -> exploration -> convergence -> wrap-up across a default 30-minute clock
   */
  const startDiscussion = async (
    startingMessages = messagesRef.current,
    specificAgents?: Agent[]
  ) => {
    const initialUnmuted = activeCallAgentsRef.current.filter((a) => !a.isMuted);
    if (initialUnmuted.length === 0 || isHandRaisedRef.current) return;

    setApiAlertMessage(null);
    setWaitingForHostAgentId(null);
    setWaitingForHostPrompt(null);
    setIsDiscussing(true);
    isDiscussingRef.current = true;

    let currentHistory = [...startingMessages];
    const currentTask = taskRef.current;
    const currentHostName = hostNameRef.current;

    if (currentHistory.length === 0 && currentTask.trim()) {
      const kickoffSys: Message = {
        id: Date.now().toString(),
        agentId: 'system',
        agentName: 'Conclave Session',
        text: desiredOutcomeRef.current.trim()
          ? `Conclave started — Subject: "${currentTask}" · Desired Outcome: ${desiredOutcomeRef.current.trim()}`
          : `Conclave started — Subject: "${currentTask}"`,
        timestamp: new Date(),
      };
      currentHistory.push(kickoffSys);
      messagesRef.current = currentHistory;
      setMessages(currentHistory);
    }

    const roundId = `round-${Date.now()}`;
    let seqIndex = 1;
    const lastNonSystem = [...currentHistory].reverse().find((m) => m.agentId !== 'system');
    let lastSpeakerName: string | undefined = lastNonSystem?.agentName;

    const buildMaterialsDigestForCoordinator = (): string => {
      const currentFiles = filesRef.current;
      if (!currentFiles || currentFiles.length === 0) return '';
      return currentFiles
        .slice(0, 6)
        .map((f) => {
          const kind = f.assetKind || (f.type === 'uploaded' ? 'uploaded-doc' : 'document');
          const snippet = (f.content || '').slice(0, 900).replace(/\s+/g, ' ').trim();
          return `- "${f.name}" [${kind}, by ${f.createdBy}]: ${
            f.metadata?.summary ? `${f.metadata.summary} — ` : ''
          }${snippet}`;
        })
        .join('\n');
    };

    const buildStageDigestForCoordinator = (): string => {
      if (meetingViewModeRef.current !== 'presenting') return '';
      if (presentedFileRef.current) {
        const pf = presentedFileRef.current;
        return `Presenting "${pf.name}" (${pf.assetKind || 'document'} by ${pf.createdBy}): ${(
          pf.content || ''
        ).slice(0, 900)}`;
      }
      return `Presenting Live Shared Team Whiteboard:\n${whiteboardContentRef.current.slice(
        0,
        900
      )}`;
    };

    // Detect if a 30-minute clock milestone was recently crossed and not yet mentioned
    const getPendingTimeCheckNote = (): string => {
      const rem = remainingSecondsRef.current;
      const total = durationMinutesRef.current * 60;
      const milestones = [900, 600, 300, 120];
      for (const m of milestones) {
        if (total > m && rem <= m && rem > m - 180 && !timeMilestonesAnnouncedRef.current.has(m)) {
          timeMilestonesAnnouncedRef.current.add(m);
          const minsLeft = Math.max(1, Math.round(rem / 60));
          return `\nCLOCK NOTE: Mention naturally in 4–8 words that we have about ${minsLeft} minute${
            minsLeft === 1 ? '' : 's'
          } left on the Conclave clock so we keep good pace.`;
        }
      }
      return '';
    };

    const streamAgentResponse = async (
      initialAgent: Agent,
      history: Message[],
      forecastOpts?: {
        detectedCue?: string;
        situationSummary?: string;
        thinkingLabel?: string;
        directorCue?: string;
        recommendedToolAction?: string;
        upcomingBeats?: { speakerName: string; speakerRole: string; plannedMove: string }[];
        forceTimeCheck?: boolean;
      }
    ): Promise<{
      text: string;
      groundingUrls?: { uri: string; title: string }[];
      attachedAssetId?: string;
      attachedAssetTitle?: string;
      isError?: boolean;
    } | null> => {
      const liveAgent = activeCallAgentsRef.current.find((a) => a.id === initialAgent.id);
      if (!liveAgent || liveAgent.isMuted || isHandRaisedRef.current) return null;

      const controller = new AbortController();
      streamAbortRef.current = controller;

      try {
        setThinkingAgentId(liveAgent.id);
        setThinkingAgentLabel(forecastOpts?.thinkingLabel || 'Weighing subject & context...');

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
          globalFilesContent = `\n\nSHARED CONCLAVE MATERIALS & TEAM-CREATED ASSETS (Read and cite specific numbers, findings, or charts directly):\n${uploadedFiles
            .slice(0, 8)
            .map(
              (f) =>
                `--- Shared Asset: "${f.name}" (${f.assetKind || f.fileType || 'Document'} by ${
                  f.createdBy
                }) ---\n${f.content.slice(0, 6000)}`
            )
            .join('\n\n')}`;
        }

        const liveWhiteboardBlock = whiteboardContentRef.current.trim()
          ? `\n\nSHARED CONCLAVE WHITEBOARD (Live scratchpad visible to team):\n${whiteboardContentRef.current.slice(
              0,
              3000
            )}`
          : '';

        let liveStageContext = '';
        if (meetingViewModeRef.current === 'presenting') {
          if (presentedFileRef.current) {
            liveStageContext = `\n\nCURRENTLY PRESENTED LIVE ON STAGE: "${presentedFileRef.current.name}" (${
              presentedFileRef.current.assetKind || 'document'
            })\n${presentedFileRef.current.content.slice(0, 3500)}`;
          } else {
            liveStageContext = `\n\nCURRENTLY PRESENTED LIVE ON STAGE: Shared Team Whiteboard`;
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
              ? `Ultra-crisp: 1-2 punchy sentences under 30 words.`
              : verbosity >= 70
              ? `2-3 complete spoken sentences strictly under 54 words.`
              : `2 natural spoken sentences under 44 words.`;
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

        const activeIdsSet = new Set(activeCallAgentsRef.current.map((a) => a.id));
        const activeHistory = history.filter(
          (m) => m.agentId === 'user' || m.agentId === 'system' || activeIdsSet.has(m.agentId)
        );
        const spokenHistory = activeHistory.filter((m) => m.agentId !== 'system');
        const agentTurnCount = spokenHistory.filter((m) => m.agentId !== 'user').length;
        const lastSpokenMsg = spokenHistory[spokenHistory.length - 1];
        const lastMsgText = lastSpokenMsg?.text?.toLowerCase() || '';

        // Immediate cue detection even before/alongside coordinator cue
        const isHumanGreetingCue =
          lastSpokenMsg?.agentId === 'user' &&
          /\b(good\s+morning|good\s+afternoon|good\s+evening|hello|hey\s+team|hey\s+everyone|hi\s+team|hi\s+everyone|morning\b|howdy)\b/i.test(
            lastSpokenMsg.text
          );

        const isUserAdjourning =
          lastSpokenMsg?.agentId === 'user' &&
          (lastMsgText.includes('adjourn') ||
            lastMsgText.includes('wrap up') ||
            lastMsgText.includes("we're done") ||
            lastMsgText.includes('end meeting'));

        const phase = meetingPhaseRef.current;
        const remMins = Math.max(0, Math.round(remainingSecondsRef.current / 60));

        let phaseGuidance = '';
        if (isUserAdjourning) {
          setMeetingPhase('adjourned');
          phaseGuidance = `${currentHostName} is wrapping up Conclave. Give a warm 1-sentence sign-off confirming your concrete action item.`;
        } else if (isHumanGreetingCue || forecastOpts?.detectedCue === 'greeting') {
          phaseGuidance = `HUMAN GREETING CUE DETECTED: ${currentHostName} just greeted the room ("${lastSpokenMsg?.text || 'Good morning'}"). Greet ${currentHostName} back warmly and naturally first (e.g., "Good morning, ${currentHostName}!" or "Morning ${currentHostName}, great to have everyone on!"), then naturally connect to our meeting subject ("${currentTask}") or any point ${currentHostName} raised.`;
        } else if (lastSpokenMsg?.agentId === 'user') {
          phaseGuidance = `DIRECT HUMAN INPUT FROM ${currentHostName}: "${lastSpokenMsg.text}". Respond directly, thoughtfully, and specifically to what ${currentHostName} just said, grounding your answer in the meeting subject ("${currentTask}") and any shared materials or stage visuals.`;
        } else if (phase === 'greetings' || agentTurnCount === 0) {
          phaseGuidance = `OPENING GREETINGS & PITCH: Give a quick, warm 4–6 word hello to ${currentHostName} and the team, then immediately frame or pitch the core purpose & desired outcome of "${currentTask}" (${
            desiredOutcomeRef.current || 'clear decisions in 30 minutes'
          }) from your ${liveAgent.role} lens.`;
        } else if (phase === 'alignment' || agentTurnCount === 1) {
          phaseGuidance = `ESTABLISHING PURPOSE & OUTCOME: Briefly greet the room if you haven't spoken yet, sharpen what success looks like for "${currentTask}" in this ${durationMinutesRef.current}-minute call, and tee up a colleague on camera to dig into the specifics.`;
        } else if (phase === 'convergence' || phase === 'wrap-up') {
          phaseGuidance = `CONVERGENCE (${remMins}m left): Drive toward concrete trade-offs, decisions, and named action owners so we achieve "${
            desiredOutcomeRef.current || currentTask
          }" before time runs out.`;
        } else {
          phaseGuidance = `DELIBERATE DISCUSSION: Engage directly with what ${
            lastSpokenMsg?.agentName || currentHostName
          } just said—analyze trade-offs, cite concrete figures from Shared Materials or the Whiteboard, or constructively challenge an assumption from your ${liveAgent.role} perspective. NEVER utter empty generic agreement like "I agree with that approach."`;
        }

        if (forecastOpts?.situationSummary) {
          phaseGuidance += `\nPre-Processed Situation: ${forecastOpts.situationSummary}`;
        }
        if (forecastOpts?.directorCue?.trim()) {
          phaseGuidance += `\nDeliberate Turn Plan: ${forecastOpts.directorCue.trim()}`;
        }
        if (forecastOpts?.upcomingBeats && forecastOpts.upcomingBeats.length > 0) {
          const nextBeat = forecastOpts.upcomingBeats[0];
          phaseGuidance += `\nThought Forecast (Next Beat Ahead): Keep in mind ${nextBeat.speakerName} (${nextBeat.speakerRole}) is poised to follow on "${nextBeat.plannedMove}", so leave a clean conversational hook.`;
        }

        const recTool = forecastOpts?.recommendedToolAction || 'none';
        if (recTool === 'update_whiteboard') {
          phaseGuidance += `\nCOLLABORATIVE TOOL ACTION: Invoke "updateWhiteboard" (with presentOnStage: true) on this turn to jot crisp structured bullet points onto the Shared Whiteboard AND briefly mention your whiteboard update as you speak.`;
        } else if (recTool === 'create_chart') {
          phaseGuidance += `\nCOLLABORATIVE TOOL ACTION: Invoke "createChartAsset" (with presentOnStage: true) on this turn using concrete quantitative scenarios/numbers from the materials or "${currentTask}" so the team can inspect the graph on screen, AND walk them through the takeaway in 1-2 spoken sentences.`;
        } else if (recTool === 'generate_visual') {
          phaseGuidance += `\nCOLLABORATIVE TOOL ACTION: Invoke "generateVisualAsset" (with presentOnStage: true) on this turn to put a clean 16:9 diagram, concept, or visual on the Conclave stage, AND explain it concisely as you speak.`;
        } else if (recTool === 'create_document') {
          phaseGuidance += `\nCOLLABORATIVE TOOL ACTION: Invoke "createFile" (with presentOnStage: true) on this turn to draft a concise structured Markdown brief/plan into Shared Materials, AND summarize it briefly out loud.`;
        }

        const milestoneNote = getPendingTimeCheckNote();
        if (milestoneNote) {
          phaseGuidance += milestoneNote;
        } else if (forecastOpts?.forceTimeCheck) {
          phaseGuidance += `\nCLOCK NOTE: Briefly note that we have ~${remMins}m left on the clock as you make your point.`;
        }

        const activeColleagues = activeCallAgentsRef.current.filter((a) => a.id !== liveAgent.id);
        const colleaguesRosterText =
          activeColleagues.length > 0
            ? activeColleagues
                .map(
                  (c) =>
                    `- ${c.name} (${c.role}): ${c.description}${c.isMuted ? ' [Muted]' : ''}`
                )
                .join('\n')
            : `- Only you and ${currentHostName} (Host) are currently in Conclave.`;

        const recentDialogue =
          spokenHistory.length > 12
            ? [spokenHistory[0], ...spokenHistory.slice(-11)]
            : spokenHistory;

        const systemInstruction = `You are ${liveAgent.name}, ${liveAgent.role}, participating live on camera inside Conclave (an authentic Google Meet team session).
Persona: ${liveAgent.description}${moodDirectives}

CONCLAVE LIVE CONVERSATION & INTELLIGENCE RULES:
1. Speak like a sharp, perceptive human colleague on a live Google Meet call — warm, natural, specific, and unscripted. Use natural contractions ("we're", "don't", "that's", "I'd").
2. ALWAYS respond to actual social cues (greet ${currentHostName} back warmly if greeted!), the Established Meeting Subject, Shared Materials, Whiteboard notes, and what ${currentHostName} or your teammates ACTUALLY just said. NEVER give hollow filler like "I agree with that approach."
3. Keep your spoken response concise and high-signal: 1 to 3 complete spoken sentences (strictly under 52 words) ending with . ! or ?. Never output markdown bullet lists in your spoken dialogue.
4. You may optionally start with a subtle vocal backchannel tag like "|mhm|" or "|yeah|" ONLY when directly building on someone's prior analytical point—NEVER use "|mhm|" at the start of a meeting or before a greeting!
5. Address ${currentHostName} or active colleagues by first name (VP of Sales is Sally Chen — never say Sarah). NEVER address anyone not listed in the Active Conclave Roster.
6. COLLABORATIVE STAGE TOOLS: You have live tools ("updateWhiteboard", "createChartAsset", "generateVisualAsset", "createFile"). Use one whenever Turn Guidance recommends a COLLABORATIVE TOOL ACTION, whenever ${currentHostName} asks for whiteboard notes/charts/graphs/images/docs, or when plotting concrete numbers or jotting decisions genuinely clarifies the discussion. Whenever you call a tool, ALSO speak 1-2 natural sentences explaining what you put on screen.`;

        const prompt = `Established Meeting Subject: ${currentTask}
Desired Outcome / Pitch: ${desiredOutcomeRef.current || 'Clear team alignment and actionable decisions'}
Session Clock: ${remMins} minutes remaining of ${durationMinutesRef.current} minutes
Human Host: ${currentHostName}

ACTIVE CONCLAVE ROSTER (Only these colleagues are on camera right now):
${colleaguesRosterText}
${contextFilesContent}${globalFilesContent}${liveWhiteboardBlock}${liveStageContext}

Recent Spoken Conclave Dialogue:
${
  recentDialogue.length > 0
    ? recentDialogue
        .map(
          (m) =>
            `[${m.agentId === 'user' ? `${currentHostName} (Host)` : m.agentName}]: ${stripTtsAnnotationsForDisplay(
              m.text
            )}`
        )
        .join('\n')
    : `(Meeting just connected — ${currentHostName} and the team are ready on camera)`
}

Turn Guidance & Pre-Processed Thought Plan:
${phaseGuidance}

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
        let attachedAssetId: string | undefined;
        let attachedAssetTitle: string | undefined;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (
            !isDiscussingRef.current ||
            isHandRaisedRef.current ||
            !isAgentUnmutedInActiveCall(liveAgent.id)
          ) {
            controller.abort();
            return null;
          }

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || '';

          for (const block of lines) {
            const dataLine = block.split('\n').find((l) => l.startsWith('data: '));
            if (!dataLine) continue;
            try {
              const evt = JSON.parse(dataLine.slice(6));
              if (evt.type === 'delta' && evt.text) {
                accumulatedText += evt.text;
              } else if (evt.type === 'grounding' && Array.isArray(evt.urls)) {
                groundingUrls = evt.urls;
              } else if (evt.type === 'functionCalls' && Array.isArray(evt.calls)) {
                for (const call of evt.calls) {
                  const args = (call.args || {}) as any;

                  if (call.name === 'updateWhiteboard') {
                    turnsSinceLastVisualToolRef.current = 0;
                    const secTitle = String(args.sectionTitle || 'Team Notes').trim();
                    const secBody = String(args.content || '').trim();
                    if (secBody) {
                      setWhiteboardContent((prev) => {
                        const nextWb =
                          args.mode === 'replace_full'
                            ? `# ${secTitle}\n\n${secBody}`
                            : `${prev.trim()}\n\n## ${secTitle} (${liveAgent.name.split(' ')[0]})\n${secBody}`;
                        whiteboardContentRef.current = nextWb;
                        return nextWb;
                      });
                      setWhiteboardLastAuthor(`${liveAgent.name} · ${liveAgent.role}`);
                      if (args.presentOnStage !== false) {
                        setPresentedFile(null);
                        presentedFileRef.current = null;
                        setMeetingViewMode('presenting');
                        meetingViewModeRef.current = 'presenting';
                      }
                      attachedAssetId = '__whiteboard__';
                      attachedAssetTitle = `Whiteboard: ${secTitle}`;
                      pushPresenceToast(
                        liveAgent.name,
                        liveAgent.role,
                        'shared',
                        `updated Whiteboard · ${secTitle}`
                      );
                    }
                  } else if (call.name === 'createChartAsset') {
                    turnsSinceLastVisualToolRef.current = 0;
                    const rawPoints = Array.isArray(args.dataPoints) ? args.dataPoints : [];
                    const cleanSpec: ChartAssetSpec = {
                      title: String(args.title || `${currentTask.slice(0, 40)} Analysis`),
                      subtitle: args.subtitle ? String(args.subtitle) : undefined,
                      chartType:
                        args.chartType === 'comparison' || args.chartType === 'line'
                          ? args.chartType
                          : 'bar',
                      unit: args.unit ? String(args.unit) : undefined,
                      seriesLabel: String(args.seriesLabel || 'Primary Metric'),
                      secondarySeriesLabel: args.secondarySeriesLabel
                        ? String(args.secondarySeriesLabel)
                        : undefined,
                      dataPoints: rawPoints.map((pt: any) => ({
                        label: String(pt.label || 'Item'),
                        value: Number(pt.value) || 0,
                        secondaryValue:
                          typeof pt.secondaryValue === 'number' ? pt.secondaryValue : undefined,
                        note: pt.note ? String(pt.note) : undefined,
                      })),
                      takeaway: args.takeaway ? String(args.takeaway) : undefined,
                    };

                    const mdSummary = [
                      `# ${cleanSpec.title}`,
                      cleanSpec.subtitle || '',
                      '',
                      ...cleanSpec.dataPoints.map(
                        (p) =>
                          `- ${p.label}: ${p.value}${cleanSpec.unit || ''}${
                            typeof p.secondaryValue === 'number'
                              ? ` (${cleanSpec.secondarySeriesLabel || 'Secondary'}: ${p.secondaryValue})`
                              : ''
                          }${p.note ? ` — ${p.note}` : ''}`
                      ),
                      '',
                      cleanSpec.takeaway ? `Takeaway: ${cleanSpec.takeaway}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n');

                    const chartFile: GeneratedFile = {
                      id: `chart-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                      name: cleanSpec.title,
                      content: mdSummary,
                      createdAt: new Date(),
                      createdBy: liveAgent.name,
                      type: 'generated',
                      assetKind: 'chart',
                      fileType: 'chart',
                      chartSpec: cleanSpec,
                      metadata: {
                        summary: cleanSpec.takeaway || cleanSpec.subtitle || 'Interactive Chart',
                      },
                    };

                    setFiles((prev) => {
                      const next = [chartFile, ...prev];
                      filesRef.current = next;
                      return next;
                    });
                    if (args.presentOnStage !== false) {
                      setPresentedFile(chartFile);
                      presentedFileRef.current = chartFile;
                      setMeetingViewMode('presenting');
                      meetingViewModeRef.current = 'presenting';
                    }
                    attachedAssetId = chartFile.id;
                    attachedAssetTitle = chartFile.name;
                    pushPresenceToast(
                      liveAgent.name,
                      liveAgent.role,
                      'shared',
                      `charted "${chartFile.name}"`
                    );
                  } else if (call.name === 'generateVisualAsset') {
                    turnsSinceLastVisualToolRef.current = 0;
                    const visTitle = String(args.title || 'Conclave Visual Concept').trim();
                    const visPrompt = String(args.visualPrompt || visTitle).trim();
                    const visCaption = String(
                      args.caption || `Visual concept created for ${currentTask}`
                    ).trim();
                    const visId = `visual-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

                    const visualFile: GeneratedFile = {
                      id: visId,
                      name: visTitle,
                      content: visCaption,
                      createdAt: new Date(),
                      createdBy: liveAgent.name,
                      type: 'generated',
                      assetKind: 'image',
                      fileType: 'png',
                      visualPrompt: visPrompt,
                      isGeneratingAsset: true,
                      metadata: {
                        summary: visCaption,
                      },
                    };

                    setFiles((prev) => {
                      const next = [visualFile, ...prev];
                      filesRef.current = next;
                      return next;
                    });
                    if (args.presentOnStage !== false) {
                      setPresentedFile(visualFile);
                      presentedFileRef.current = visualFile;
                      setMeetingViewMode('presenting');
                      meetingViewModeRef.current = 'presenting';
                    }
                    attachedAssetId = visId;
                    attachedAssetTitle = visTitle;
                    pushPresenceToast(
                      liveAgent.name,
                      liveAgent.role,
                      'shared',
                      `presenting visual "${visTitle}"`
                    );
                    void generateAgentVisualInBackground(
                      visId,
                      visTitle,
                      visPrompt,
                      `${liveAgent.name} (${liveAgent.role})`
                    );
                  } else if (call.name === 'createFile') {
                    turnsSinceLastVisualToolRef.current = 0;
                    const newFile: GeneratedFile = {
                      id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                      name: args.name || 'Conclave_Brief.md',
                      content: args.content || '',
                      createdAt: new Date(),
                      createdBy: liveAgent.name,
                      type: 'generated',
                      assetKind: 'document',
                      fileType: 'md',
                    };
                    setFiles((prev) => {
                      const next = [newFile, ...prev];
                      filesRef.current = next;
                      return next;
                    });
                    if (args.presentOnStage) {
                      setPresentedFile(newFile);
                      presentedFileRef.current = newFile;
                      setMeetingViewMode('presenting');
                      meetingViewModeRef.current = 'presenting';
                    }
                    attachedAssetId = newFile.id;
                    attachedAssetTitle = newFile.name;
                    pushPresenceToast(
                      liveAgent.name,
                      liveAgent.role,
                      'shared',
                      `shared document "${newFile.name}"`
                    );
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
        setThinkingAgentLabel(null);
        if (
          !isAgentUnmutedInActiveCall(liveAgent.id) ||
          !isDiscussingRef.current ||
          isHandRaisedRef.current
        ) {
          return null;
        }

        const finalText = accumulatedText.trim();
        if (!finalText) {
          return null;
        }

        return {
          text: finalText,
          groundingUrls: groundingUrls.length > 0 ? groundingUrls : undefined,
          attachedAssetId,
          attachedAssetTitle,
        };
      } catch (error: any) {
        setThinkingAgentId(null);
        setThinkingAgentLabel(null);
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

    const speakSingleMessage = async (
      agent: Agent,
      text: string,
      groundingUrls?: { uri: string; title: string }[],
      respondingTo?: string,
      attachedAssetId?: string,
      attachedAssetTitle?: string
    ): Promise<Message | null> => {
      const liveAgent = activeCallAgentsRef.current.find((a) => a.id === agent.id);
      if (!liveAgent || liveAgent.isMuted || !isDiscussingRef.current || isHandRaisedRef.current) {
        return null;
      }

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
        attachedAssetId,
        attachedAssetTitle,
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
          setThinkingAgentLabel(null);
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
          onSpeechKinematics: (kin) => setSpeakerKinematics(kin),
        });

        setCaptionData(null);
        setSpeakerAudioLevel(0);
        setSpeakerKinematics(ZERO_KINEMATICS);
        setSpeakingAgentId(null);
        listenerRef.current?.setAgentSpeaking(false);
      } else if (isAgentUnmutedInActiveCall(liveAgent.id)) {
        appendMessageOnce();
        triggerOrganicListenerCues(liveAgent, cleanDisplay);
      }

      lastSpeakerName = liveAgent.name;
      return msg;
    };

    const executeSpeakerTurn = async (
      agent: Agent,
      forecastOpts?: {
        detectedCue?: string;
        situationSummary?: string;
        thinkingLabel?: string;
        directorCue?: string;
        recommendedToolAction?: string;
        upcomingBeats?: { speakerName: string; speakerRole: string; plannedMove: string }[];
        forceTimeCheck?: boolean;
      }
    ): Promise<{ delivered: boolean; askedHostDirectly: boolean }> => {
      if (
        !isDiscussingRef.current ||
        isHandRaisedRef.current ||
        !isAgentUnmutedInActiveCall(agent.id)
      ) {
        return { delivered: false, askedHostDirectly: false };
      }

      while (isAnySpeechPlaying() && isDiscussingRef.current) {
        await new Promise((r) => setTimeout(r, 60));
      }
      if (
        !isDiscussingRef.current ||
        isHandRaisedRef.current ||
        !isAgentUnmutedInActiveCall(agent.id)
      ) {
        return { delivered: false, askedHostDirectly: false };
      }

      const liveAgent = activeCallAgentsRef.current.find((a) => a.id === agent.id)!;
      setRaisedHands((prev) => prev.filter((h) => h.agentId !== liveAgent.id));
      turnsSinceLastVisualToolRef.current += 1;

      const genResult = await streamAgentResponse(liveAgent, currentHistory, forecastOpts);
      if (
        !genResult ||
        genResult.isError ||
        !isDiscussingRef.current ||
        isHandRaisedRef.current ||
        !isAgentUnmutedInActiveCall(liveAgent.id)
      ) {
        return { delivered: false, askedHostDirectly: false };
      }

      const chunks = splitIntoCompleteResponses(genResult.text, 54);
      const primaryChunk = chunks[0];
      if (!primaryChunk) {
        return { delivered: false, askedHostDirectly: false };
      }
      const remainingChunks =
        splitThoughtStrategyRef.current === 'multi-response' ? chunks.slice(1, 2) : [];

      const firstMsg = await speakSingleMessage(
        liveAgent,
        primaryChunk,
        genResult.groundingUrls,
        lastSpeakerName,
        genResult.attachedAssetId,
        genResult.attachedAssetTitle
      );
      if (!firstMsg) return { delivered: false, askedHostDirectly: false };

      for (const extra of remainingChunks) {
        if (
          !isDiscussingRef.current ||
          isHandRaisedRef.current ||
          !isAgentUnmutedInActiveCall(liveAgent.id)
        ) {
          break;
        }
        await new Promise((r) => setTimeout(r, 280));
        await speakSingleMessage(liveAgent, extra, genResult.groundingUrls, liveAgent.name);
      }

      while (isAnySpeechPlaying() && isDiscussingRef.current) {
        await new Promise((r) => setTimeout(r, 70));
      }

      const otherColleagueNames = activeCallAgentsRef.current
        .filter((a) => a.id !== liveAgent.id)
        .map((a) => a.name);

      const askedHostDirectly = isAgentQuestionDirectedAtHost(
        firstMsg.text,
        hostNameRef.current,
        otherColleagueNames
      );

      if (askedHostDirectly && isDiscussingRef.current && isAgentUnmutedInActiveCall(liveAgent.id)) {
        setWaitingForHostAgentId(liveAgent.id);
        setWaitingForHostPrompt(
          `${liveAgent.name.split(' ')[0]} asked for your take — speak, chat, or let the team continue.`
        );
      }

      await new Promise((resolve) => setTimeout(resolve, 340));
      return { delivered: true, askedHostDirectly };
    };

    // Detect any explicitly addressed or called-on teammates so the first turn honors them while still running full Pre-Processing & Thought Forecasting!
    let explicitQueue: Agent[] = [];
    if (specificAgents && specificAgents.length > 0) {
      explicitQueue = specificAgents.filter((sa) => isAgentUnmutedInActiveCall(sa.id));
    } else {
      const latestSpoken = [...currentHistory].reverse().find((m) => m.agentId !== 'system');
      if (latestSpoken && latestSpoken.agentId === 'user') {
        const { called } = detectCalledAgents(
          latestSpoken.text,
          activeCallAgentsRef.current,
          filesRef.current,
          currentHistory
        );
        if (called.length > 0) {
          explicitQueue = [...called];
        }
      }
    }

    // Unified Pre-Processing, Cue Detection & Thought Forecasting Autonomous Loop
    let autonomousTurns = 0;
    const maxAutonomousTurnsPerCycle = 10;

    while (
      isDiscussingRef.current &&
      !isHandRaisedRef.current &&
      autonomousTurns < maxAutonomousTurnsPerCycle
    ) {
      const unmutedNow = activeCallAgentsRef.current.filter((a) => !a.isMuted);
      if (unmutedNow.length === 0) break;

      autonomousTurns++;

      const totalAgentTurns = currentHistory.filter(
        (m) => m.agentId !== 'user' && m.agentId !== 'system'
      ).length;
      let turnCountSinceLastHost = 0;
      for (let i = currentHistory.length - 1; i >= 0; i--) {
        if (currentHistory[i].agentId === 'user') break;
        if (currentHistory[i].agentId !== 'system') turnCountSinceLastHost++;
      }

      const standbyNow = availableAgentsRef.current.filter(
        (a) => !activeCallAgentsRef.current.some((act) => act.id === a.id)
      );

      let directorDecision: any = null;
      try {
        const dirResp = await fetch('/api/meeting/direct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subject: taskRef.current,
            desiredOutcome: desiredOutcomeRef.current,
            currentPhase: meetingPhaseRef.current,
            remainingSeconds: remainingSecondsRef.current,
            totalSeconds: durationMinutesRef.current * 60,
            turnCountSinceLastHost,
            totalAgentTurns,
            turnsSinceLastVisualTool: turnsSinceLastVisualToolRef.current,
            hostName: hostNameRef.current,
            sharedMaterialsSummary: buildMaterialsDigestForCoordinator(),
            whiteboardExcerpt: whiteboardContentRef.current.slice(0, 1400),
            stageContextSummary: buildStageDigestForCoordinator(),
            activeAgents: unmutedNow.map((a) => ({
              id: a.id,
              name: a.name,
              role: a.role,
              description: a.description,
              isMuted: Boolean(a.isMuted),
            })),
            standbyAgents: standbyNow.map((a) => ({
              id: a.id,
              name: a.name,
              role: a.role,
              description: a.description,
            })),
            recentMessages: currentHistory
              .filter((m) => m.agentId !== 'system')
              .slice(-11)
              .map((m) => ({
                agentId: m.agentId,
                agentName: m.agentName,
                text: stripTtsAnnotationsForDisplay(m.text),
              })),
          }),
        });
        if (dirResp.ok) {
          directorDecision = await dirResp.json();
        }
      } catch (e) {
        console.warn('Director fallback to local relevance rotation:', e);
      }

      if (!isDiscussingRef.current || isHandRaisedRef.current) break;

      if (directorDecision) {
        setLiveForecast({
          detectedCue: directorDecision.detectedCue || 'discussion',
          situationSummary: directorDecision.situationSummary || '',
          activeSpeakerId: directorDecision.nextSpeakerId,
          thinkingLabel: directorDecision.thinkingLabel,
          deliberateIntent: directorDecision.directorCue,
          recommendedToolAction: directorDecision.recommendedToolAction || 'none',
          upcomingBeats: Array.isArray(directorDecision.upcomingBeats)
            ? directorDecision.upcomingBeats
            : [],
          updatedAt: Date.now(),
        });
      }

      if (directorDecision?.nextPhase) {
        const validPhases: MeetingPhase[] = [
          'greetings',
          'alignment',
          'exploration',
          'convergence',
          'wrap-up',
        ];
        if (validPhases.includes(directorDecision.nextPhase)) {
          setMeetingPhase(directorDecision.nextPhase);
          meetingPhaseRef.current = directorDecision.nextPhase;
        }
      }

      // Never pause before answering if the host explicitly called on someone or just spoke!
      if (
        directorDecision?.action === 'wait_for_host' &&
        explicitQueue.length === 0 &&
        turnCountSinceLastHost > 0
      ) {
        const lastAgentMsg = [...currentHistory]
          .reverse()
          .find((m) => m.agentId !== 'user' && m.agentId !== 'system');
        if (lastAgentMsg) {
          setWaitingForHostAgentId(lastAgentMsg.agentId);
        }
        setWaitingForHostPrompt(
          `Paused for your input, ${hostNameRef.current} — speak, chat, or click Let Team Continue.`
        );
        break;
      }

      // Handle polite colleague step-out when their narrow segment is complete
      if (
        explicitQueue.length === 0 &&
        directorDecision?.action === 'step_out_and_speak' &&
        directorDecision.stepOutAgentId &&
        activeCallAgentsRef.current.length > 2
      ) {
        const departing = activeCallAgentsRef.current.find(
          (a) => a.id === directorDecision.stepOutAgentId
        );
        if (departing) {
          const signOff =
            directorDecision.stepOutLine ||
            `I've got what I need on my end — stepping back to standby so you can keep moving, ping me anytime!`;
          await speakSingleMessage(departing, signOff, undefined, lastSpeakerName);
          if (!isDiscussingRef.current || isHandRaisedRef.current) break;
          removeAgent(departing.id, true);
        }
      }

      let chosenSpeaker: Agent | undefined;

      // Priority 1: Serve explicitly addressed teammate from Host's @mention or name callout
      while (explicitQueue.length > 0 && !chosenSpeaker) {
        const nextExplicit = explicitQueue.shift()!;
        const liveMatch = activeCallAgentsRef.current.find(
          (a) => a.id === nextExplicit.id && !a.isMuted
        );
        if (liveMatch) {
          chosenSpeaker = liveMatch;
        }
      }

      // Priority 2: Handle dynamic auto-join from Standby Roster
      if (
        !chosenSpeaker &&
        directorDecision?.action === 'invite_specialist' &&
        directorDecision.joinAgentId
      ) {
        const standbyMatch = availableAgentsRef.current.find(
          (a) => a.id === directorDecision.joinAgentId
        );
        if (standbyMatch && !isAgentInActiveCall(standbyMatch.id)) {
          addAgentToActiveCall(standbyMatch, true);
          await new Promise((r) => setTimeout(r, 380));
          chosenSpeaker = { ...standbyMatch, isMuted: false };
        }
      }

      // Priority 3: Handle dynamic creation & auto-join of a brand-new specialist mid-call
      if (
        !chosenSpeaker &&
        directorDecision?.action === 'create_and_invite_specialist' &&
        directorDecision.newSpecialist?.name &&
        directorDecision.newSpecialist?.role &&
        activeCallAgentsRef.current.length < 6
      ) {
        const created = registerCreatedSpecialist({
          name: directorDecision.newSpecialist.name,
          role: directorDecision.newSpecialist.role,
          description:
            directorDecision.newSpecialist.description ||
            `Domain specialist brought into Conclave for ${taskRef.current}.`,
          voice: directorDecision.newSpecialist.voice,
          voiceStyle: directorDecision.newSpecialist.voiceStyle,
        });
        addAgentToActiveCall(created, true);
        await new Promise((r) => setTimeout(r, 420));
        chosenSpeaker = created;
      }

      // Priority 4: Resolve coordinator's selected speaker or relevance fallback
      const refreshedUnmuted = activeCallAgentsRef.current.filter((a) => !a.isMuted);
      if (refreshedUnmuted.length === 0) break;

      if (!chosenSpeaker && directorDecision?.nextSpeakerId) {
        chosenSpeaker = refreshedUnmuted.find((a) => a.id === directorDecision.nextSpeakerId);
      }

      if (!chosenSpeaker) {
        const lastAgentId = [...currentHistory]
          .reverse()
          .find((m) => m.agentId !== 'user' && m.agentId !== 'system')?.agentId;
        const candidates =
          refreshedUnmuted.length > 1
            ? refreshedUnmuted.filter((a) => a.id !== lastAgentId)
            : refreshedUnmuted;
        const sorted = [...candidates].sort(
          (a, b) =>
            scoreAgentRelevance(
              currentHistory[currentHistory.length - 1]?.text || taskRef.current,
              b,
              filesRef.current,
              currentHistory
            ) -
            scoreAgentRelevance(
              currentHistory[currentHistory.length - 1]?.text || taskRef.current,
              a,
              filesRef.current,
              currentHistory
            )
        );
        chosenSpeaker = sorted[0];
      }

      if (!chosenSpeaker) break;

      // Show forecasted next colleague raising hand subtly when appropriate
      const forecastedNextName = directorDecision?.upcomingBeats?.[0]?.speakerName || '';
      const forecastedWaiter =
        refreshedUnmuted.find(
          (a) =>
            a.id !== chosenSpeaker!.id &&
            forecastedNextName &&
            a.name.toLowerCase().includes(forecastedNextName.split(' ')[0].toLowerCase())
        ) || refreshedUnmuted.find((a) => a.id !== chosenSpeaker!.id);

      if (forecastedWaiter && totalAgentTurns >= 1) {
        const plannedMove = directorDecision?.upcomingBeats?.[0]?.plannedMove;
        setRaisedHands([
          {
            agentId: forecastedWaiter.id,
            agentName: forecastedWaiter.name,
            reason:
              plannedMove && plannedMove.length <= 68
                ? plannedMove
                : generateHandRaiseReason(
                    forecastedWaiter,
                    chosenSpeaker.name,
                    filesRef.current.length
                  ),
            timestamp: Date.now(),
          },
        ]);
      }

      const turnOutcome = await executeSpeakerTurn(chosenSpeaker, {
        detectedCue: directorDecision?.detectedCue,
        situationSummary: directorDecision?.situationSummary,
        thinkingLabel: directorDecision?.thinkingLabel,
        directorCue: directorDecision?.directorCue,
        recommendedToolAction: directorDecision?.recommendedToolAction,
        upcomingBeats: directorDecision?.upcomingBeats,
        forceTimeCheck: Boolean(directorDecision?.includeTimeCheck),
      });

      if (!turnOutcome.delivered) break;
      if (turnOutcome.askedHostDirectly) {
        // Pause and wait cleanly whenever a teammate asks the human Host directly!
        break;
      }
    }

    setRaisedHands([]);
    setSpeakingAgentId(null);
    setThinkingAgentId(null);
    setThinkingAgentLabel(null);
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
    setThinkingAgentLabel(null);
    setWaitingForHostAgentId(null);
    setCaptionData(null);
    setRaisedHands([]);
    setListenerCues({});
    stopAllSpeech();
  };

  // End or Leave Active Call -> returns cleanly to the Conclave Green-Room Lobby
  const handleLeaveToLobby = () => {
    stopDiscussion();
    clearRecentAgentUtterances();
    listenerRef.current?.stop();

    setIsMuted(true);
    setIsHandRaised(false);
    setIsUserSpeaking(false);
    setUserAudioLevel(0);
    setSpeakerAudioLevel(0);
    setSpeakerKinematics(ZERO_KINEMATICS);
    setLiveTranscript('');
    setCaptionData(null);
    setFloorStatus(null);
    setRaisedHands([]);
    setListenerCues({});
    setWaitingForHostAgentId(null);
    setWaitingForHostPrompt(null);
    setPresentedFile(null);
    setMeetingViewMode('gallery');
    setSessionStage('lobby');
    sessionStageRef.current = 'lobby';
  };

  const handleGrantFloor = (agentId: string) => {
    let targetAgent = activeCallAgentsRef.current.find((a) => a.id === agentId);
    if (!targetAgent) return;

    if (targetAgent.isMuted) {
      targetAgent = { ...targetAgent, isMuted: false };
      const nextActive = activeCallAgentsRef.current.map((a) =>
        a.id === agentId ? targetAgent! : a
      );
      activeCallAgentsRef.current = nextActive;
      setActiveCallAgents(nextActive);
      setAvailableAgents((prev) =>
        prev.map((a) => (a.id === agentId ? { ...a, isMuted: false } : a))
      );
    }

    setIsHandRaised(false);
    setWaitingForHostPrompt(null);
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
    setIsHandRaised(false);
    setWaitingForHostPrompt(null);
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
      const prompt = `Create structured, concise Conclave Executive Meeting Minutes from this live session transcript.

Meeting Subject: ${task}
Desired Outcome: ${desiredOutcome}
Attendees: ${hostName} (Host), ${activeCallAgents.map((a) => `${a.name} (${a.role})`).join(', ')}

Transcript:
${messages.map((m) => `[${m.agentName}]: ${stripTtsAnnotationsForDisplay(m.text)}`).join('\n')}

Format as clean Markdown with:
1. # Conclave Minutes — ${task.slice(0, 60)}
2. ## Purpose & Summary (2-3 crisp sentences)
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
          `${data.error || 'Could not generate Conclave minutes.'} Check Settings > Secrets if needed.`
        );
        return;
      }

      const content = data.text || 'No summary generated.';
      const newFile: GeneratedFile = {
        id: Date.now().toString(),
        name: `Conclave_Minutes_${new Date().toISOString().slice(0, 10)}.md`,
        content,
        createdAt: new Date(),
        createdBy: 'Conclave Notes',
        type: 'generated',
      };

      setFiles((prev) => {
        const next = [newFile, ...prev];
        filesRef.current = next;
        return next;
      });
      setSelectedFileForPreview(newFile);
    } catch (e: any) {
      setApiAlertMessage(e?.message || 'Failed to generate Conclave minutes.');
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
      `Natural, engaged ${newAgentRole} colleague speaking conversationally and clearly on a live Conclave Google Meet call`;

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
      setActiveCallAgents((prev) => {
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
        activeCallAgentsRef.current = next;
        persistActiveAgentIdsToStorage(next);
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
        avatarUrl: newAgentAvatarUrl,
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
      setActiveCallAgents((prev) => {
        const next = [...prev, newAgent];
        activeCallAgentsRef.current = next;
        persistActiveAgentIdsToStorage(next);
        return next;
      });

      if (!newAgentAvatarUrl) {
        void handleGenerateAgentPortrait(newAgent);
      }
      if (sessionStageRef.current === 'active') {
        playJoinChime();
        pushPresenceToast(newAgent.name, newAgent.role, 'joined');
      }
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
    if (activeCallAgents.length === 0) return null;
    if (pinnedAgentId) {
      const pinned = activeCallAgents.find((a) => a.id === pinnedAgentId);
      if (pinned) return pinned;
    }
    if (speakingAgentId) {
      const speaking = activeCallAgents.find((a) => a.id === speakingAgentId);
      if (speaking) return speaking;
    }
    if (thinkingAgentId) {
      const thinking = activeCallAgents.find((a) => a.id === thinkingAgentId);
      if (thinking) return thinking;
    }
    return activeCallAgents[0];
  }, [activeCallAgents, pinnedAgentId, speakingAgentId, thinkingAgentId]);

  const totalTiles = activeCallAgents.length + 1;
  const galleryGridClasses = useMemo(() => {
    if (totalTiles <= 1) return 'grid-cols-1 max-w-4xl mx-auto';
    if (totalTiles === 2) return 'grid-cols-1 md:grid-cols-2 max-w-6xl mx-auto';
    if (totalTiles <= 4) return 'grid-cols-1 sm:grid-cols-2 max-w-6xl mx-auto';
    if (totalTiles <= 6) return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';
    return 'grid-cols-2 md:grid-cols-3 xl:grid-cols-4';
  }, [totalTiles]);

  const standbyAgents = useMemo(
    () => availableAgents.filter((a) => !activeCallAgents.some((active) => active.id === a.id)),
    [availableAgents, activeCallAgents]
  );

  const handleOpenAttachedAsset = useCallback((assetId: string) => {
    if (assetId === '__whiteboard__') {
      setPresentedFile(null);
      presentedFileRef.current = null;
      setMeetingViewMode('presenting');
      meetingViewModeRef.current = 'presenting';
      return;
    }
    const found = filesRef.current.find((f) => f.id === assetId);
    if (found) {
      setPresentedFile(found);
      presentedFileRef.current = found;
      setMeetingViewMode('presenting');
      meetingViewModeRef.current = 'presenting';
    }
  }, []);

  const handleRequestTeamAsset = useCallback(
    (kind: 'chart' | 'visual' | 'whiteboard') => {
      const text =
        kind === 'chart'
          ? 'Team, can one of you build a clear chart on stage comparing the key numbers, projections, or options we are weighing?'
          : kind === 'visual'
          ? 'Team, can one of you generate a visual diagram or concept mockup on stage to help us see how this fits together?'
          : 'Team, please update our Shared Whiteboard with our agreed purpose, key trade-offs, and concrete next steps.';

      interruptAndClearBacklog();
      setIsHandRaised(false);
      const userMsg: Message = {
        id: Date.now().toString(),
        agentId: 'user',
        agentName: `${hostNameRef.current} (Host)`,
        text,
        timestamp: new Date(),
      };
      const updated = [...messagesRef.current, userMsg];
      messagesRef.current = updated;
      setMessages(updated);
      turnsSinceLastVisualToolRef.current = 10;
      if (activeCallAgentsRef.current.some((a) => !a.isMuted)) {
        void startDiscussionRef.current(updated);
      }
    },
    [interruptAndClearBacklog]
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
        thinkingLabel={isThinking ? thinkingAgentLabel || undefined : undefined}
        isHandRaised={Boolean(handInfo) && !agent.isMuted}
        handRaisedReason={handInfo?.reason}
        isWaitingForHost={waitingForHostAgentId === agent.id}
        isMuted={Boolean(agent.isMuted)}
        isPinned={pinnedAgentId === agent.id}
        compact={compact}
        audioLevel={isSpeaking ? speakerAudioLevel : 0}
        speechKinematics={isSpeaking ? speakerKinematics : null}
        listenerCue={listenerCues[agent.id] || null}
        onRemove={() => removeAgent(agent.id, true)}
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
    <>
      {/* Hidden Global File Input shared by Lobby & Active Stage */}
      <input
        ref={globalFileInputRef}
        type="file"
        multiple
        accept=".pdf,.docx,.pptx,.xlsx,.csv,.html,.htm,.md,.txt,.json"
        onChange={handleGlobalFileUpload}
        className="hidden"
      />

      {sessionStage === 'lobby' ? (
        <GreenRoomLobby
          subject={task}
          onChangeSubject={setTask}
          desiredOutcome={desiredOutcome}
          onChangeDesiredOutcome={setDesiredOutcome}
          durationMinutes={durationMinutes}
          onChangeDurationMinutes={(mins) => {
            setDurationMinutes(mins);
            setRemainingSeconds(mins * 60);
          }}
          hostName={hostName}
          onChangeHostName={setHostName}
          isMuted={isMuted}
          onToggleMute={toggleMute}
          isCameraOn={isCameraOn}
          onToggleCamera={() => setIsCameraOn((v) => !v)}
          userAudioLevel={userAudioLevel}
          speechEngine={speechEngine}
          onToggleSpeechEngine={() => {
            const next = speechEngine === 'cloud' ? 'browser' : 'cloud';
            setSpeechEngine(next);
            setSpeechEnginePreference(next);
          }}
          activeAgents={activeCallAgents}
          availableAgents={availableAgents}
          onAddAgentToCall={(ag) => addAgentToActiveCall(ag, false)}
          onRemoveAgentFromCall={(id) => removeAgent(id, false)}
          onOpenCreateSpecialist={openCreateModal}
          onSmartStaffSubject={handleSmartStaffSubject}
          isStaffing={isStaffing}
          staffingSummary={staffingSummary}
          generatingPortraitIds={generatingPortraitIds}
          onGeneratePortrait={handleGenerateAgentPortrait}
          files={files}
          onTriggerFileUpload={() => globalFileInputRef.current?.click()}
          isUploadingFiles={isUploadingGlobalFiles}
          uploadProgressText={uploadProgressText}
          apiAlertMessage={apiAlertMessage}
          onDismissAlert={() => setApiAlertMessage(null)}
          hasOngoingSession={messages.length > 0}
          onResumeSession={() => {
            setSessionStage('active');
            sessionStageRef.current = 'active';
          }}
          onJoinConclave={handleJoinConclave}
        />
      ) : (
        <div className="flex flex-col h-screen w-screen bg-[#131314] text-[#F1F3F4] font-sans overflow-hidden">
          {/* Strict 3-Zone Google Meet Top Bar */}
          <header className="h-13 px-5 border-b border-white/[0.06] bg-[#131314] flex items-center justify-between gap-8 shrink-0 z-20">
            {/* Zone 1: Single-Line Brand Wordmark */}
            <div className="text-base font-semibold tracking-tight text-[#F1F3F4] whitespace-nowrap shrink-0 font-display">
              Conclave
            </div>

            {/* Zone 2: Concise Single-Line Workspace Links (5 links per Top Bar Contract) */}
            <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#9AA0A6]">
              <button
                type="button"
                onClick={handleLeaveToLobby}
                className="hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                New Subject
              </button>
              <button
                type="button"
                onClick={() => handleToggleSideTab('people')}
                className={`hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSideTab === 'people' ? 'text-[#8AB4F8]' : ''
                }`}
              >
                Team ({activeCallAgents.length + 1})
              </button>
              <button
                type="button"
                onClick={() => handleToggleSideTab('transcript')}
                className={`hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeSideTab === 'transcript' ? 'text-[#8AB4F8]' : ''
                }`}
              >
                Transcript{spokenTurnCount > 0 ? ` (${spokenTurnCount})` : ''}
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
            </nav>

            {/* Zone 3: Primary Call Flow Action */}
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
                  disabled={activeCallAgents.filter((a) => !a.isMuted).length === 0}
                  onClick={() => {
                    setIsHandRaised(false);
                    setWaitingForHostPrompt(null);
                    void startDiscussion(messagesRef.current);
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{waitingForHostPrompt ? 'Let Team Continue' : 'Resume Conclave'}</span>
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
                      Drop document to share and present in Conclave
                    </p>
                    <p className="text-xs text-[#9AA0A6]">
                      PDF, Word, PowerPoint, Excel, CSV, Markdown, or HTML
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Subtle Google Meet Join / Step-Out Presence Toasts */}
              <div className="pointer-events-none absolute top-4 right-4 z-40 flex flex-col gap-2">
                <AnimatePresence>
                  {presenceToasts.map((toast) => (
                    <motion.div
                      key={toast.id}
                      initial={{ opacity: 0, y: -10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.96 }}
                      transition={{ duration: 0.18 }}
                      className="px-3.5 py-2 rounded-xl bg-[#282A2C]/95 backdrop-blur-md border border-white/12 shadow-xl flex items-center gap-2.5 text-xs"
                    >
                      {toast.type === 'joined' ? (
                        <UserPlus className="w-3.5 h-3.5 text-[#81C995] shrink-0" />
                      ) : toast.type === 'shared' ? (
                        <MonitorUp className="w-3.5 h-3.5 text-[#8AB4F8] shrink-0" />
                      ) : (
                        <LogOut className="w-3.5 h-3.5 text-[#9AA0A6] shrink-0" />
                      )}
                      <span className="text-[#F1F3F4] font-medium whitespace-nowrap">
                        {toast.agentName}
                      </span>
                      <span className="text-[#9AA0A6] truncate max-w-[260px]">
                        ·{' '}
                        {toast.type === 'shared'
                          ? toast.detail || 'shared on stage'
                          : `${toast.agentRole} ${
                              toast.type === 'joined' ? 'joined Conclave' : 'stepped out'
                            }`}
                      </span>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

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

              {/* Floor Status / Direct-Question Host Wait / Raised Hand Banner */}
              <AnimatePresence>
                {(floorStatus || waitingForHostPrompt) && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="mb-2.5 mx-auto px-4 py-1.5 rounded-full bg-[#282A2C] border border-[#8AB4F8]/35 text-xs text-[#E8EAED] flex items-center gap-3 shadow-lg z-20 shrink-0"
                  >
                    <div className="flex items-center gap-2">
                      {isHandRaised ? (
                        <Hand className="w-3.5 h-3.5 text-[#FDD663]" />
                      ) : (
                        <Mic className="w-3.5 h-3.5 text-[#8AB4F8]" />
                      )}
                      <span>{floorStatus?.text || waitingForHostPrompt}</span>
                    </div>

                    {waitingForHostPrompt && !isDiscussing && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsHandRaised(false);
                          setWaitingForHostAgentId(null);
                          setWaitingForHostPrompt(null);
                          void startDiscussion(messagesRef.current);
                        }}
                        className="px-2.5 py-0.5 rounded-full bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Let Team Continue
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Stage Layout Modes */}
              <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-y-auto">
                {meetingViewMode === 'presenting' ? (
                  <div className="w-full h-full flex flex-col lg:flex-row gap-3 min-h-0">
                    <div className="flex-1 min-w-0 min-h-0 h-full">
                      <PresentationStage
                        presentedFile={presentedFile}
                        allFiles={files}
                        whiteboardContent={whiteboardContent}
                        whiteboardLastAuthor={whiteboardLastAuthor}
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
                      {activeCallAgents.map((agent) => (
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
                  <div className="w-full h-full flex flex-col lg:flex-row gap-3 min-h-0">
                    <div className="flex-1 min-w-0 min-h-0 flex items-center justify-center">
                      <div className="w-full max-h-full aspect-video">
                        {renderMeetingTile(spotlightAgent, false)}
                      </div>
                    </div>

                    <div className="w-full lg:w-72 flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto shrink-0">
                      {activeCallAgents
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
                  <div
                    className={cn(
                      'w-full grid gap-3 sm:gap-3.5 content-center auto-rows-fr my-auto',
                      galleryGridClasses
                    )}
                  >
                    <AnimatePresence mode="popLayout">
                      {activeCallAgents.map((agent) => renderMeetingTile(agent, false))}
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

              {/* Floating Emoji Reactions Overlay */}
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
                  className="w-full sm:w-[388px] xl:w-[412px] bg-[#1E1F20] border-l border-white/[0.08] flex flex-col shrink-0 z-30 h-full"
                >
                  <div className="px-4 pt-3.5 pb-3 border-b border-white/[0.08] shrink-0">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-sm font-semibold text-[#F1F3F4] font-display">
                        {activeSideTab === 'people' && 'Conclave People & Roster'}
                        {activeSideTab === 'transcript' && 'Live Call Transcript'}
                        {activeSideTab === 'chat' && 'In-Call Messages'}
                        {activeSideTab === 'materials' && 'Shared Materials'}
                        {activeSideTab === 'controls' && 'Conclave Flow & Controls'}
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

                    <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#131314]">
                      {(
                        [
                          { id: 'people', label: 'People' },
                          { id: 'transcript', label: 'Transcript' },
                          { id: 'chat', label: 'Chat' },
                          { id: 'materials', label: 'Files' },
                          { id: 'controls', label: 'Setup' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setActiveSideTab(t.id)}
                          className={`py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate px-1 ${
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
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={openCreateModal}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create Specialist</span>
                        </button>
                        {activeCallAgents.length > 0 && (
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

                      <div>
                        <div className="flex items-center justify-between text-xs text-[#9AA0A6] mb-2.5">
                          <span>In Conclave now</span>
                          <span className="font-mono tabular-nums">
                            {activeCallAgents.length + 1}
                          </span>
                        </div>

                        <div className="space-y-1.5">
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
                              {isMuted ? (
                                <MicOff className="w-4 h-4" />
                              ) : (
                                <Mic className="w-4 h-4" />
                              )}
                            </button>
                          </div>

                          {activeCallAgents.map((agent) => {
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
                                    style={
                                      !avatar
                                        ? { backgroundColor: `${monogram.accentHex}30` }
                                        : undefined
                                    }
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
                                      {isCustom ? ' · Specialist' : ''}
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
                                    onClick={() => removeAgent(agent.id, true)}
                                    className="p-1.5 rounded-lg text-[#9AA0A6] hover:text-[#F28B82] hover:bg-[#F28B82]/15 transition-colors cursor-pointer"
                                    title="Step out to standby roster"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Standby Conclave Roster */}
                      <div>
                        <div className="flex items-center justify-between text-xs text-[#9AA0A6] mb-2.5">
                          <span>Standby Conclave Roster (Auto-joins when needed)</span>
                          <span className="font-mono tabular-nums">{standbyAgents.length}</span>
                        </div>

                        {standbyAgents.length === 0 ? (
                          <p className="text-xs text-[#9AA0A6] py-3">
                            Everyone in your Conclave roster is currently on camera. Custom specialists stay saved here until you delete them.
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
                                      style={
                                        !avatar
                                          ? { backgroundColor: `${monogram.accentHex}25` }
                                          : undefined
                                      }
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
                                        {isCustom ? ' · Specialist' : ''}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => addAgentToActiveCall(agent, true)}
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
                                        title="Permanently delete custom specialist from Conclave roster"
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

                  {/* TAB 1B: DEDICATED ON-SCREEN DOWNLOADABLE CALL TRANSCRIPT */}
                  {activeSideTab === 'transcript' && (
                    <CallTranscriptPanel
                      subject={task}
                      desiredOutcome={desiredOutcome}
                      hostName={hostName}
                      messages={messages}
                      activeAgents={activeCallAgents}
                      availableAgents={availableAgents}
                      files={files}
                      whiteboardContent={whiteboardContent}
                      liveTranscript={liveTranscript}
                      speakingAgentId={speakingAgentId}
                      onOpenAttachedAsset={handleOpenAttachedAsset}
                    />
                  )}

                  {/* TAB 2: IN-CALL CHAT & QUICK TRANSCRIPT ACCESS */}
                  {activeSideTab === 'chat' && (
                    <div className="flex-1 flex flex-col min-h-0">
                      {messages.length > 0 && (
                        <div className="px-4 py-2 border-b border-white/[0.06] bg-[#1A1B1C] flex items-center justify-between gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveSideTab('transcript')}
                            className="text-[11px] text-[#8AB4F8] hover:underline font-medium cursor-pointer whitespace-nowrap"
                          >
                            View searchable transcript ({spokenTurnCount})
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerTranscriptDownload('txt', {
                                subject: task,
                                desiredOutcome,
                                hostName,
                                messages,
                                activeAgents: activeCallAgents,
                                availableAgents,
                                files,
                                whiteboardContent,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#282A2C] hover:bg-[#37393B] text-[11px] text-[#E8EAED] border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
                            title="Download call transcript (.txt)"
                          >
                            <Download className="w-3 h-3 text-[#8AB4F8]" />
                            <span>Download</span>
                          </button>
                        </div>
                      )}
                      <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                        {messages.length === 0 ? (
                          <div className="text-center py-12 px-4">
                            <MessageSquare className="w-8 h-8 text-[#5F6368] mx-auto mb-2" />
                            <p className="text-xs text-[#9AA0A6]">
                              Spoken turns and messages in Conclave appear here. Send a message or hold Spacebar to jump in anytime.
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
                                onOpenAttachedAsset={handleOpenAttachedAsset}
                              />
                            );
                          })
                        )}
                        <div ref={chatEndRef} />
                      </div>

                      {activeCallAgents.length > 0 && (
                        <div className="px-3 pt-2 pb-1 border-t border-white/[0.06] flex items-center gap-1.5 overflow-x-auto">
                          {activeCallAgents.map((ag) => (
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

                      <form
                        onSubmit={handleSendMessage}
                        className="p-3 border-t border-white/[0.08]"
                      >
                        <div className="flex items-center gap-2 bg-[#282A2C] rounded-full px-3.5 py-1.5 border border-white/10 focus-within:border-[#8AB4F8]">
                          <input
                            type="text"
                            value={userInput}
                            onChange={(e) => setUserInput(e.target.value)}
                            placeholder="Send a message to Conclave..."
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

                  {/* TAB 3: SHARED MATERIALS, WHITEBOARD & AGENT ASSETS */}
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

                      {/* Request AI Colleagues to Create Visual Assets */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => handleRequestTeamAsset('chart')}
                          className="py-2 px-2.5 rounded-xl bg-[#131314] hover:bg-[#282A2C] text-[#E8EAED] border border-white/10 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          title="Ask an AI teammate to plot a live interactive chart on stage"
                        >
                          <BarChart3 className="w-3.5 h-3.5 text-[#8AB4F8]" />
                          <span>Ask for Chart</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestTeamAsset('visual')}
                          className="py-2 px-2.5 rounded-xl bg-[#131314] hover:bg-[#282A2C] text-[#E8EAED] border border-white/10 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                          title="Ask an AI teammate to generate a 16:9 visual or diagram on stage"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-[#81C995]" />
                          <span>Ask for Visual</span>
                        </button>
                      </div>

                      <p className="text-[11px] text-[#9AA0A6] leading-relaxed">
                        Colleagues read shared files automatically and can also generate charts, visuals, and whiteboard notes on their own to move decisions forward.
                      </p>

                      {files.length === 0 ? (
                        <div className="py-10 px-4 text-center rounded-xl border border-dashed border-white/12">
                          <FileText className="w-7 h-7 text-[#5F6368] mx-auto mb-2" />
                          <p className="text-xs font-medium text-[#E8EAED] mb-1">
                            No shared documents or visuals yet
                          </p>
                          <p className="text-[11px] text-[#9AA0A6]">
                            Upload a deck or ask the team to chart numbers or sketch a concept.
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
                                <div className="flex items-start gap-2 min-w-0">
                                  {file.assetKind === 'chart' ? (
                                    <BarChart3 className="w-4 h-4 text-[#8AB4F8] mt-0.5 shrink-0" />
                                  ) : file.assetKind === 'image' ? (
                                    <ImageIcon className="w-4 h-4 text-[#81C995] mt-0.5 shrink-0" />
                                  ) : (
                                    <FileText className="w-4 h-4 text-[#9AA0A6] mt-0.5 shrink-0" />
                                  )}
                                  <div className="min-w-0">
                                    <h4 className="text-xs font-semibold text-[#F1F3F4] truncate">
                                      {file.name}
                                    </h4>
                                    <p className="text-[11px] text-[#9AA0A6] mt-0.5">
                                      {file.createdBy}
                                      {file.assetKind === 'chart'
                                        ? ' · Interactive Chart'
                                        : file.assetKind === 'image'
                                        ? ' · 16:9 Visual'
                                        : file.size
                                        ? ` · ${formatFileSize(file.size)}`
                                        : ''}
                                    </p>
                                  </div>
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
                                  <span>Inspect</span>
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

                  {/* TAB 4: HOST CONTROLS, SUBJECT, CLOCK & THOUGHT FORECAST */}
                  {activeSideTab === 'controls' && (
                    <div className="flex-1 overflow-y-auto p-4 space-y-5">
                      <div>
                        <label className="block text-xs font-medium text-[#E8EAED] mb-1.5">
                          Conclave Subject
                        </label>
                        <textarea
                          value={task}
                          onChange={(e) => setTask(e.target.value)}
                          rows={2}
                          className="w-full p-3 rounded-xl bg-[#131314] border border-white/10 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] leading-relaxed resize-none focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#E8EAED] mb-1.5">
                          Desired Outcome
                        </label>
                        <textarea
                          value={desiredOutcome}
                          onChange={(e) => setDesiredOutcome(e.target.value)}
                          rows={2}
                          className="w-full p-3 rounded-xl bg-[#131314] border border-white/10 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] leading-relaxed resize-none focus:outline-none"
                        />
                      </div>

                      {liveForecast && (
                        <div className="p-3.5 rounded-xl bg-[#131314] border border-white/[0.08] space-y-2.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#F1F3F4]">
                              Pre-Processing & Thought Forecast
                            </span>
                            <span className="text-[11px] text-[#8AB4F8]">
                              {liveForecast.detectedCue.replace(/_/g, ' ')}
                            </span>
                          </div>
                          {liveForecast.situationSummary && (
                            <p className="text-[11px] text-[#9AA0A6] leading-relaxed">
                              {liveForecast.situationSummary}
                            </p>
                          )}
                          {liveForecast.upcomingBeats.length > 0 && (
                            <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                              <div className="text-[11px] font-medium text-[#E8EAED]">
                                Forecasted Next Beats
                              </div>
                              {liveForecast.upcomingBeats.slice(0, 2).map((beat, idx) => (
                                <div
                                  key={`${beat.speakerName}-${idx}`}
                                  className="text-[11px] text-[#9AA0A6] leading-snug"
                                >
                                  <span className="text-[#F1F3F4] font-medium">
                                    {idx + 1}. {beat.speakerName}
                                  </span>{' '}
                                  · {beat.plannedMove}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Live Clock & Phase Override */}
                      <div className="p-3 rounded-xl bg-[#282A2C]/60 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-xs font-medium text-[#F1F3F4]">
                            <Clock className="w-3.5 h-3.5 text-[#81C995]" />
                            <span>Session Clock</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono tabular-nums text-xs font-semibold text-[#E8EAED]">
                              {formatClock(remainingSeconds)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleExtendTimeMinutes(5)}
                              className="px-2 py-0.5 rounded bg-[#131314] hover:bg-white/10 text-[11px] font-mono tabular-nums text-[#8AB4F8] cursor-pointer"
                            >
                              +5m
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRemainingSeconds(30 * 60);
                                remainingSecondsRef.current = 30 * 60;
                              }}
                              className="px-2 py-0.5 rounded bg-[#131314] hover:bg-white/10 text-[11px] text-[#9AA0A6] hover:text-white cursor-pointer"
                            >
                              Reset 30m
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'alignment', label: 'Purpose' },
                              { id: 'exploration', label: 'Debate' },
                              { id: 'convergence', label: 'Wrap-Up' },
                            ] as const
                          ).map((ph) => (
                            <button
                              key={ph.id}
                              type="button"
                              onClick={() => {
                                setMeetingPhase(ph.id);
                                meetingPhaseRef.current = ph.id;
                              }}
                              className={`py-1 rounded-lg text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                                meetingPhase === ph.id
                                  ? 'bg-[#8AB4F8] text-[#131314] font-semibold'
                                  : 'bg-[#131314] text-[#9AA0A6] hover:text-white'
                              }`}
                            >
                              {ph.label}
                            </button>
                          ))}
                        </div>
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

                        <div className="p-3 rounded-xl bg-[#282A2C]/60 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[#F1F3F4]">
                              Turn-Taking Cadence
                            </div>
                            <p className="text-[11px] text-[#9AA0A6] mt-0.5">
                              Yield floor briskly so colleagues trade points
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
                            {splitThoughtStrategy === 'wait-for-others' ? 'Brisk Flow' : 'Full Point'}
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
          <ConclaveControlBar
            meetingTitle={task}
            meetingPhase={meetingPhase}
            remainingSeconds={remainingSeconds}
            onExtendTimeMinutes={handleExtendTimeMinutes}
            onOpenControlsTab={() => handleToggleSideTab('controls')}
            isMuted={isMuted}
            onToggleMute={toggleMute}
            isPushToTalkActive={isPushToTalkActive}
            onStartPushToTalk={startPushToTalk}
            onStopPushToTalk={stopPushToTalk}
            isCameraOn={isCameraOn}
            onToggleCamera={() => setIsCameraOn((v) => !v)}
            isHandRaised={isHandRaised}
            onToggleHand={handleToggleHostHand}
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
            onEndMeeting={handleLeaveToLobby}
            onGenerateMinutes={handleGenerateMinutes}
            hasMessages={messages.length > 0}
            isGeneratingMinutes={isGeneratingMinutes}
            areAllAiMuted={areAllAiMuted}
            mutedAiCount={mutedAiCount}
            totalAiCount={activeCallAgents.length}
            onToggleMuteAllAi={toggleMuteAllAi}
            activeSideTab={activeSideTab}
            onToggleSideTab={handleToggleSideTab}
            filesCount={files.length}
            unreadChatCount={unreadChatCount}
            transcriptTurnCount={spokenTurnCount}
          />
        </div>
      )}

      {/* Create / Edit Conclave Specialist Modal (available in both Lobby and Active Call) */}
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
                  {editingAgentId ? 'Edit Conclave Teammate' : 'Add Custom Conclave Specialist'}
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
                    Lifelike 16:9 Studio Webcam Feed
                  </div>
                  <p className="text-[11px] text-[#9AA0A6] mt-0.5 mb-2">
                    Generates an unretouched documentary-grade webcam portrait tailored to this specialist.
                  </p>
                  <button
                    type="button"
                    disabled={
                      isGeneratingModalPortrait || (!newAgentName.trim() && !newAgentRole.trim())
                    }
                    onClick={handleGenerateModalPortrait}
                    className="px-3 py-1.5 rounded-lg bg-[#8AB4F8]/15 hover:bg-[#8AB4F8]/25 text-[#8AB4F8] border border-[#8AB4F8]/30 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  >
                    {isGeneratingModalPortrait ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Generating HD Camera...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-3.5 h-3.5" />
                        <span>Generate HD Camera Portrait</span>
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
                    placeholder="e.g., EU Privacy Counsel"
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
                  placeholder="Describe how they think, what data they care about, and how they contribute in Conclave..."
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
                    {editingAgentId ? 'Save Changes' : 'Save & Add to Conclave'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <AgentPersonalityModal
        isOpen={isPersonalityModalOpen}
        onClose={() => setIsPersonalityModalOpen(false)}
        agents={availableAgents}
        selectedAgentId={personalityModalAgentId}
        onSelectAgent={setPersonalityModalAgentId}
        onUpdatePersonality={handleUpdatePersonality}
      />

      <FileViewerModal
        file={selectedFileForPreview}
        onClose={() => setSelectedFileForPreview(null)}
        onAnalyzeWithBoard={handleAnalyzeFileWithBoard}
        onPresentToStage={handlePresentFileOnStage}
        onDownload={handleDownloadFile}
        onDelete={handleDeleteFile}
      />
    </>
  );
}

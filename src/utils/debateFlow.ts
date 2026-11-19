import { Message } from '../types';
import { SequenceInfo } from '../components/DebateMessageItem';

const CUSTOM_AGENT_PALETTES: SequenceInfo['currentAgentColor'][] = [
  {
    hex: '#ec4899', // pink-500
    border: 'border-pink-500',
    glow: 'shadow-pink-500/20',
    gradient: 'from-pink-500 to-rose-400',
    text: 'text-pink-400',
    bg: 'bg-pink-500/10',
  },
  {
    hex: '#06b6d4', // cyan-500
    border: 'border-cyan-500',
    glow: 'shadow-cyan-500/20',
    gradient: 'from-cyan-500 to-sky-400',
    text: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
  },
  {
    hex: '#f59e0b', // amber-500
    border: 'border-amber-500',
    glow: 'shadow-amber-500/20',
    gradient: 'from-amber-500 to-yellow-400',
    text: 'text-amber-400',
    bg: 'bg-amber-500/10',
  },
  {
    hex: '#14b8a6', // teal-500
    border: 'border-teal-500',
    glow: 'shadow-teal-500/20',
    gradient: 'from-teal-500 to-emerald-400',
    text: 'text-teal-400',
    bg: 'bg-teal-500/10',
  },
  {
    hex: '#6366f1', // indigo-500
    border: 'border-indigo-500',
    glow: 'shadow-indigo-500/20',
    gradient: 'from-indigo-500 to-violet-400',
    text: 'text-indigo-400',
    bg: 'bg-indigo-500/10',
  },
];

function hashAgentId(agentId: string): number {
  let hash = 0;
  for (let i = 0; i < agentId.length; i++) {
    hash = (hash * 31 + agentId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function getAgentColorHex(agentId?: string): string {
  switch (agentId) {
    case 'sales-expert':
      return '#10b981'; // emerald-500
    case 'tholons-agent':
      return '#3b82f6'; // blue-500
    case 'deloitte-si':
      return '#a855f7'; // purple-500
    case 'marketing-guru':
      return '#f97316'; // orange-500
    case 'tech-lead':
      return '#94a3b8'; // slate-400
    default:
      if (!agentId || agentId === 'user' || agentId === 'system') return '#6366f1';
      return CUSTOM_AGENT_PALETTES[hashAgentId(agentId) % CUSTOM_AGENT_PALETTES.length].hex;
  }
}

export function getAgentColorInfo(agentId?: string): SequenceInfo['currentAgentColor'] {
  const hex = getAgentColorHex(agentId);
  switch (agentId) {
    case 'sales-expert':
      return {
        hex,
        border: 'border-emerald-500',
        glow: 'shadow-emerald-500/20',
        gradient: 'from-emerald-500 to-teal-400',
        text: 'text-emerald-400',
        bg: 'bg-emerald-500/10',
      };
    case 'tholons-agent':
      return {
        hex,
        border: 'border-blue-500',
        glow: 'shadow-blue-500/20',
        gradient: 'from-blue-500 to-cyan-400',
        text: 'text-blue-400',
        bg: 'bg-blue-500/10',
      };
    case 'deloitte-si':
      return {
        hex,
        border: 'border-purple-500',
        glow: 'shadow-purple-500/20',
        gradient: 'from-purple-500 to-indigo-400',
        text: 'text-purple-400',
        bg: 'bg-purple-500/10',
      };
    case 'marketing-guru':
      return {
        hex,
        border: 'border-orange-500',
        glow: 'shadow-orange-500/20',
        gradient: 'from-orange-500 to-amber-400',
        text: 'text-orange-400',
        bg: 'bg-orange-500/10',
      };
    case 'tech-lead':
      return {
        hex,
        border: 'border-slate-400',
        glow: 'shadow-slate-400/20',
        gradient: 'from-slate-400 to-slate-200',
        text: 'text-slate-300',
        bg: 'bg-slate-500/10',
      };
    default:
      if (!agentId || agentId === 'user' || agentId === 'system') {
        return CUSTOM_AGENT_PALETTES[4];
      }
      return CUSTOM_AGENT_PALETTES[hashAgentId(agentId) % CUSTOM_AGENT_PALETTES.length];
  }
}

/**
 * Computes debate sequence indicators for every message in the chat log.
 * Connects continuous sequences of agent messages with thread lines and metadata.
 */
export function computeDebateFlowMap(messages: Message[]): Map<string, SequenceInfo> {
  const map = new Map<string, SequenceInfo>();
  if (!messages || messages.length === 0) return map;

  // Group continuous runs of agent messages
  let currentRun: { index: number; msg: Message }[] = [];

  const processRun = (run: { index: number; msg: Message }[]) => {
    if (run.length === 0) return;

    // Check if previous message before the run was a user message (the prompt)
    const prevMsg = run[0].index > 0 ? messages[run[0].index - 1] : null;
    const promptSpeaker = prevMsg?.agentId === 'user' ? prevMsg.agentName || 'You' : undefined;

    const sequenceId = run[0].msg.roundId || `seq-${run[0].msg.id}`;
    const isDebateFlow = run.length >= 2;

    run.forEach((item, pos) => {
      const isFirst = pos === 0;
      const isLast = pos === run.length - 1;
      const prevAgentId = pos > 0 ? run[pos - 1].msg.agentId : undefined;
      const previousAgentColor = prevAgentId ? getAgentColorHex(prevAgentId) : undefined;

      // Responding to: previous speaker in the sequence or user prompt if first
      let respondingTo = item.msg.respondingTo;
      if (!respondingTo) {
        if (pos > 0) {
          respondingTo = run[pos - 1].msg.agentName;
        } else if (promptSpeaker) {
          respondingTo = promptSpeaker;
        }
      }

      const seqInfo: SequenceInfo = {
        sequenceId,
        isDebateFlow,
        isFirstInSequence: isFirst,
        isLastInSequence: isLast,
        sequenceIndex: item.msg.sequenceIndex || pos + 1,
        totalInSequence: run.length,
        respondingTo,
        previousAgentColor,
        currentAgentColor: getAgentColorInfo(item.msg.agentId),
      };

      map.set(item.msg.id, seqInfo);
    });
  };

  messages.forEach((msg, idx) => {
    const isAgent = msg.agentId !== 'user' && msg.agentId !== 'system';

    if (isAgent) {
      // If previous item exists and belongs to a different explicit roundId, flush
      if (
        currentRun.length > 0 &&
        msg.roundId &&
        currentRun[currentRun.length - 1].msg.roundId &&
        msg.roundId !== currentRun[currentRun.length - 1].msg.roundId
      ) {
        processRun(currentRun);
        currentRun = [];
      }
      currentRun.push({ index: idx, msg });
    } else {
      if (currentRun.length > 0) {
        processRun(currentRun);
        currentRun = [];
      }
      // Non-agent item default sequence info
      map.set(msg.id, {
        sequenceId: `msg-${msg.id}`,
        isDebateFlow: false,
        isFirstInSequence: true,
        isLastInSequence: true,
        sequenceIndex: 1,
        totalInSequence: 1,
        currentAgentColor: getAgentColorInfo(msg.agentId),
      });
    }
  });

  if (currentRun.length > 0) {
    processRun(currentRun);
  }

  return map;
}

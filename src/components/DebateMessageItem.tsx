import React from 'react';
import { motion } from 'motion/react';
import { CornerDownRight, Sparkles, ExternalLink, GitCommit } from 'lucide-react';
import { Message, Agent } from '../types';

export interface SequenceInfo {
  sequenceId: string;
  isDebateFlow: boolean;
  isFirstInSequence: boolean;
  isLastInSequence: boolean;
  sequenceIndex: number;
  totalInSequence: number;
  respondingTo?: string;
  previousAgentColor?: string;
  currentAgentColor: {
    hex: string;
    border: string;
    glow: string;
    gradient: string;
    text: string;
    bg: string;
  };
}

interface DebateMessageItemProps {
  message: Message;
  agent?: Agent;
  sequenceInfo: SequenceInfo;
  isCurrentlySpeaking: boolean;
  isCurrentlyThinking: boolean;
  isHoveredSequence: boolean;
  onHoverSequence: (sequenceId: string | null) => void;
}

export const DebateMessageItem: React.FC<DebateMessageItemProps> = ({
  message,
  agent,
  sequenceInfo,
  isCurrentlySpeaking,
  isCurrentlyThinking,
  isHoveredSequence,
  onHoverSequence,
}) => {
  const isUser = message.agentId === 'user';
  const isSystem = message.agentId === 'system';

  if (isSystem) {
    return (
      <div className="flex justify-center my-2">
        <span className="px-3 py-1 bg-white/5 text-indigo-300 text-xs rounded-full font-medium border border-white/5 shadow-sm">
          {message.text}
        </span>
      </div>
    );
  }

  const {
    isDebateFlow,
    isFirstInSequence,
    isLastInSequence,
    sequenceIndex,
    totalInSequence,
    respondingTo,
    currentAgentColor,
    sequenceId,
  } = sequenceInfo;

  return (
    <div
      className="relative group"
      onMouseEnter={() => isDebateFlow && onHoverSequence(sequenceId)}
      onMouseLeave={() => isDebateFlow && onHoverSequence(null)}
    >
      {/* Sequence Header when starting a multi-agent debate sequence */}
      {isDebateFlow && isFirstInSequence && (
        <div className="flex items-center gap-2.5 my-3 px-2">
          <div className="h-px flex-1 bg-gradient-to-r from-transparent via-indigo-500/30 to-slate-800" />
          <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-indigo-500/30 shadow-sm">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500" />
            </span>
            <span className="text-[10px] font-bold tracking-wider uppercase text-indigo-300">
              Debate Flow Sequence
            </span>
            <span className="text-[10px] font-medium text-slate-400">
              • {totalInSequence} Agent Perspectives
            </span>
          </div>
          <div className="h-px flex-1 bg-gradient-to-l from-transparent via-indigo-500/30 to-slate-800" />
        </div>
      )}

      <div
        className={`flex gap-3 text-xs leading-relaxed max-w-3xl relative ${
          isUser ? 'ml-auto flex-row-reverse' : ''
        }`}
      >
        {/* Thread Line Column (for agents in debate sequence) */}
        {!isUser && (
          <div className="relative flex flex-col items-center shrink-0 w-8">
            {/* Upper Thread Line (connects from previous message down to this node) */}
            {isDebateFlow && !isFirstInSequence && (
              <div
                className={`absolute top-0 -mt-3 w-[2.5px] h-6 transition-all duration-300 ${
                  isHoveredSequence
                    ? 'w-[3.5px] opacity-100 shadow-[0_0_8px_rgba(99,102,241,0.8)]'
                    : 'opacity-70'
                }`}
                style={{
                  background: `linear-gradient(to bottom, ${sequenceInfo.previousAgentColor || '#6366f1'}, ${currentAgentColor.hex})`,
                }}
              />
            )}

            {/* Lower Thread Line (connects down to the next message in debate sequence) */}
            {isDebateFlow && !isLastInSequence && (
              <div
                className={`absolute top-7 bottom-0 -mb-3 w-[2.5px] transition-all duration-300 ${
                  isHoveredSequence
                    ? 'w-[3.5px] opacity-100 shadow-[0_0_8px_rgba(99,102,241,0.8)]'
                    : 'opacity-70'
                }`}
                style={{
                  backgroundColor: currentAgentColor.hex,
                }}
              >
                {/* Animated Color Pulse Traveling Down the Debate Thread */}
                <motion.div
                  className="absolute left-0 right-0 w-full h-6 rounded-full"
                  style={{
                    background: `linear-gradient(to bottom, transparent, #ffffff, ${currentAgentColor.hex}, transparent)`,
                    filter: 'drop-shadow(0 0 5px rgba(255,255,255,0.9))',
                  }}
                  animate={{
                    top: ['-24px', '100%'],
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{
                    repeat: Infinity,
                    duration: isCurrentlySpeaking ? 1.4 : 2.6,
                    ease: 'linear',
                  }}
                />
              </div>
            )}

            {/* Avatar Node */}
            <div className="relative z-10 my-0.5">
              {/* Outer Pulse Halo when agent is speaking */}
              {isCurrentlySpeaking && (
                <motion.div
                  animate={{
                    scale: [1, 1.45, 1],
                    opacity: [0.3, 0.7, 0.3],
                  }}
                  transition={{ repeat: Infinity, duration: 1.5 }}
                  className="absolute -inset-1 rounded-full bg-emerald-500/40 blur-xs"
                />
              )}

              {/* Debate Node Ring */}
              {isDebateFlow && (
                <div
                  className={`absolute -inset-1 rounded-full border-2 transition-all duration-300 pointer-events-none ${
                    isHoveredSequence || isCurrentlySpeaking
                      ? 'scale-110 opacity-100'
                      : 'scale-95 opacity-50'
                  }`}
                  style={{ borderColor: currentAgentColor.hex }}
                />
              )}

              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white font-bold text-[10px] shadow-sm transition-transform duration-200 ${
                  isUser
                    ? 'bg-indigo-600'
                    : agent
                    ? `${agent.bgColor} ${agent.color}`
                    : 'bg-slate-700'
                } ${isCurrentlySpeaking ? 'ring-2 ring-emerald-400 scale-105' : ''}`}
              >
                {agent ? <agent.icon className="w-3.5 h-3.5" /> : 'AI'}
              </div>
            </div>
          </div>
        )}

        {/* User avatar when user is speaking */}
        {isUser && (
          <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white font-bold text-[10px] bg-indigo-600">
            You
          </div>
        )}

        {/* Message Content Bubble */}
        <div className={`flex flex-col flex-1 min-w-0 ${isUser ? 'items-end' : 'items-start'}`}>
          {/* Header row: Speaker Name & Timestamp */}
          <div className="flex items-baseline gap-2 mb-0.5">
            <span className="font-semibold text-slate-300">{message.agentName}</span>
            <span className="text-[10px] text-slate-500">
              {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>

          {/* Debate Flow Context Pill (Shows who this agent is addressing/countering) */}
          {isDebateFlow && !isUser && (
            <div
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium mb-1 border transition-all ${
                isHoveredSequence
                  ? 'bg-slate-800 border-indigo-500/40 text-slate-200'
                  : 'bg-slate-900/80 border-slate-800 text-slate-400'
              }`}
            >
              <GitCommit className="w-3 h-3 text-indigo-400" />
              <span className="font-bold text-indigo-300">Turn {sequenceIndex}</span>
              {respondingTo && (
                <>
                  <CornerDownRight className="w-2.5 h-2.5 text-slate-500" />
                  <span className="text-slate-300 truncate max-w-[200px]">
                    Addressing {respondingTo.replace(/\s*\(.*?\)/, '')}
                  </span>
                </>
              )}
            </div>
          )}

          {/* Text Bubble */}
          <div
            className={`p-3 rounded-2xl relative transition-all duration-300 ${
              isUser
                ? 'bg-indigo-600 text-white rounded-tr-none shadow-sm'
                : 'bg-slate-800 text-slate-200 rounded-tl-none border border-slate-700/60 shadow-sm'
            } ${
              isHoveredSequence && !isUser
                ? 'border-indigo-500/60 ring-1 ring-indigo-500/30 bg-slate-800/95'
                : ''
            } ${
              isCurrentlySpeaking && !isUser
                ? 'border-emerald-500/60 ring-2 ring-emerald-500/20'
                : ''
            }`}
          >
            {/* Circuit elbow connector from thread spine to bubble on first or connected message */}
            {isDebateFlow && !isUser && (
              <div
                className="absolute -left-2 top-3 w-2 h-0.5 pointer-events-none opacity-60"
                style={{ backgroundColor: currentAgentColor.hex }}
              />
            )}

            <div className="leading-relaxed break-words whitespace-pre-wrap">{message.text}</div>

            {/* Grounding Source Citations */}
            {message.groundingUrls && message.groundingUrls.length > 0 && (
              <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
                {message.groundingUrls.map((u, i) => (
                  <a
                    key={i}
                    href={u.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-[10px] text-blue-300 hover:text-blue-200 underline truncate max-w-[220px] bg-blue-950/40 px-2 py-0.5 rounded border border-blue-500/20"
                  >
                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">{u.title || u.uri}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

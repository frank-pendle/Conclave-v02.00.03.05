import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mic, MicOff, Sparkles, Volume2, X, Hand, Sliders, HelpCircle } from 'lucide-react';
import { Agent, ParticipantStatus } from '../types';
import { AgentFace } from './AgentFace';

interface MeetingTileProps {
  agent: Agent;
  status: ParticipantStatus;
  isSpeaking: boolean;
  isThinking: boolean;
  isHandRaised?: boolean;
  handRaisedReason?: string;
  isWaitingForHost?: boolean;
  isMuted?: boolean;
  audioLevel?: number;
  onRemove?: () => void;
  onToggleMute?: () => void;
  onDirectMention?: (agentName: string) => void;
  onGrantFloor?: () => void;
  onPromptToSpeak?: () => void;
  onEditPersonality?: (agent: Agent) => void;
}

export const MeetingTile: React.FC<MeetingTileProps> = ({
  agent,
  status,
  isSpeaking,
  isThinking,
  isHandRaised = false,
  handRaisedReason,
  isWaitingForHost = false,
  isMuted = false,
  audioLevel = 0,
  onRemove,
  onToggleMute,
  onDirectMention,
  onGrantFloor,
  onPromptToSpeak,
  onEditPersonality,
}) => {
  const effectiveMuted = isMuted || Boolean(agent.isMuted);
  const hasHandRaised = !effectiveMuted && (isHandRaised || status === 'hand-raised');

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.8 }}
      className={`relative group rounded-2xl overflow-hidden bg-slate-950 border-2 transition-all duration-300 shadow-md aspect-[3/4] flex flex-col justify-between p-2.5 sm:p-3 select-none ${
        effectiveMuted
          ? 'border-red-500/40 bg-slate-950/90 opacity-90 shadow-slate-950/50'
          : isSpeaking
          ? 'border-emerald-500 ring-4 ring-emerald-500/25 shadow-emerald-500/15 shadow-xl'
          : hasHandRaised
          ? 'border-amber-400 ring-4 ring-amber-400/30 shadow-amber-500/20 shadow-xl'
          : isThinking
          ? 'border-indigo-400/90 shadow-indigo-500/20 shadow-xl'
          : 'border-slate-800 hover:border-slate-700 shadow-slate-950/50'
      }`}
    >
      {/* Subtle pulse effect around the card border when agent is thinking/analyzing */}
      <AnimatePresence>
        {isThinking && !effectiveMuted && (
          <>
            {/* Outer breathing halo glow */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{
                opacity: [0.3, 0.85, 0.3],
                scale: [1, 1.018, 1],
                boxShadow: [
                  '0 0 0 2px rgba(129, 140, 248, 0.35), 0 0 14px 2px rgba(99, 102, 241, 0.3)',
                  '0 0 0 4px rgba(129, 140, 248, 0.75), 0 0 24px 6px rgba(99, 102, 241, 0.55)',
                  '0 0 0 2px rgba(129, 140, 248, 0.35), 0 0 14px 2px rgba(99, 102, 241, 0.3)',
                ],
              }}
              exit={{ opacity: 0 }}
              transition={{
                repeat: Infinity,
                duration: 2.0,
                ease: 'easeInOut',
              }}
              className="absolute -inset-[2px] rounded-2xl pointer-events-none z-30"
            />

            {/* Subtle traveling border light sweep */}
            <motion.div
              animate={{
                opacity: [0.25, 0.65, 0.25],
              }}
              transition={{
                repeat: Infinity,
                duration: 2.0,
                ease: 'easeInOut',
              }}
              className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-indigo-300/40 pointer-events-none z-30"
            />
          </>
        )}
      </AnimatePresence>
      {/* Top Header Controls & Status Badges */}
      <div className="flex items-center justify-between z-20 gap-1.5 h-6 mb-1.5 shrink-0">
        <div className="flex items-center gap-1.5 overflow-hidden flex-1 min-w-0">
          <span className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-black/60 text-slate-200 backdrop-blur-sm border border-white/10 shrink-0 truncate max-w-[100px]">
            {agent.role.split(' ')[0]}
          </span>
          <span className="text-[9px] sm:text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/10 text-slate-300 backdrop-blur-sm shrink-0">
            {agent.voice}
          </span>
          {agent.mood && onEditPersonality && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onEditPersonality(agent);
              }}
              className="text-[9px] font-medium px-1.5 py-0.5 rounded bg-black/40 hover:bg-indigo-900/60 text-indigo-300 hover:text-indigo-200 border border-indigo-500/20 backdrop-blur-sm hidden sm:inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
              title="Click to tune personality during meeting"
            >
              <span>
                {agent.mood.temperament >= 65 ? '⚡ Aggressive' : agent.mood.temperament <= 35 ? '🕊️ Diplomatic' : '⚖️ Balanced'}
              </span>
              <Sliders className="w-2 h-2 opacity-60" />
            </button>
          )}
        </div>

        {/* Top Right Actions */}
        <div className="flex items-center gap-1 shrink-0">
          {onToggleMute && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleMute();
              }}
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-all backdrop-blur-sm border ${
                effectiveMuted
                  ? 'bg-red-600 hover:bg-red-500 text-white border-red-400 shadow-sm shadow-red-600/30'
                  : 'bg-slate-900/80 hover:bg-red-600/80 text-emerald-400 hover:text-white border-white/10'
              }`}
              title={effectiveMuted ? `Unmute ${agent.name}` : `Mute ${agent.name}`}
            >
              {effectiveMuted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
            </button>
          )}
          {onEditPersonality && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onEditPersonality(agent);
              }}
              className="w-6 h-6 bg-slate-900/80 hover:bg-indigo-600 text-slate-400 hover:text-white rounded-full flex items-center justify-center transition-all backdrop-blur-sm border border-white/10"
              title={`Tune ${agent.name}'s personality`}
            >
              <Sliders className="w-3 h-3" />
            </button>
          )}
          {onRemove && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              className="w-6 h-6 bg-black/60 hover:bg-red-600 text-white/60 hover:text-white rounded-full flex items-center justify-center transition-all backdrop-blur-sm border border-white/10"
              title="Remove from meeting"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Main Video Area: Animated Agent Face & Webcam Stream */}
      <div className="relative flex-1 w-full rounded-xl overflow-hidden bg-slate-900 border border-white/5 flex items-center justify-center shadow-inner">
        {/* Animated Face Avatar */}
        <AgentFace
          agent={agent}
          isSpeaking={isSpeaking && !effectiveMuted}
          isThinking={isThinking && !effectiveMuted}
          isHandRaised={hasHandRaised}
          audioLevel={effectiveMuted ? 0 : audioLevel}
        />

        {/* Floating Top Status Pills inside Video Feed */}
        <div className="absolute top-2 left-2 z-20 flex flex-col gap-1 items-start pointer-events-none">
          <AnimatePresence>
            {effectiveMuted && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8, x: -6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600/95 text-white font-bold text-[9px] uppercase tracking-wider shadow-lg shadow-red-600/30 border border-red-400/50"
              >
                <MicOff className="w-2.5 h-2.5" />
                <span>Muted</span>
              </motion.div>
            )}

            {isSpeaking && !effectiveMuted && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8, x: -6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-bold text-[9px] uppercase tracking-wider shadow-lg shadow-emerald-500/25"
              >
                <Volume2 className="w-2.5 h-2.5 animate-pulse" />
                <span>Speaking</span>
              </motion.div>
            )}

            {isWaitingForHost && !isSpeaking && !effectiveMuted && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8, x: -6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold text-[9px] uppercase tracking-wider shadow-lg shadow-amber-500/30 border border-amber-300 animate-pulse"
              >
                <HelpCircle className="w-2.5 h-2.5 fill-current" />
                <span>Waiting for Host</span>
              </motion.div>
            )}

            {hasHandRaised && !isSpeaking && !isWaitingForHost && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8, x: -6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-bold text-[9px] uppercase tracking-wider shadow-lg shadow-amber-500/30 border border-amber-300 animate-pulse"
              >
                <Hand className="w-2.5 h-2.5 fill-current animate-bounce" />
                <span>Hand Raised</span>
              </motion.div>
            )}

            {isThinking && !isSpeaking && !hasHandRaised && !effectiveMuted && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8, x: -6 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-600/90 text-white font-bold text-[9px] uppercase tracking-wider shadow-lg shadow-indigo-500/30 border border-indigo-400/40 backdrop-blur-md"
              >
                <Sparkles className="w-2.5 h-2.5 text-indigo-200 animate-spin" />
                <span>Analyzing</span>
                <span className="flex gap-0.5 ml-0.5 items-center">
                  <motion.span
                    animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] }}
                    transition={{ repeat: Infinity, duration: 1.2, delay: 0 }}
                    className="w-1 h-1 rounded-full bg-indigo-200"
                  />
                  <motion.span
                    animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] }}
                    transition={{ repeat: Infinity, duration: 1.2, delay: 0.3 }}
                    className="w-1 h-1 rounded-full bg-indigo-200"
                  />
                  <motion.span
                    animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.2, 0.8] }}
                    transition={{ repeat: Infinity, duration: 1.2, delay: 0.6 }}
                    className="w-1 h-1 rounded-full bg-indigo-200"
                  />
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Analyzing Overlay when Agent is Thinking */}
        {isThinking && !isSpeaking && !hasHandRaised && !effectiveMuted && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute bottom-2 inset-x-2 z-20 px-2.5 py-1 bg-indigo-950/90 border border-indigo-500/50 rounded-md text-indigo-200 text-[10px] font-medium flex items-center justify-between shadow-xl backdrop-blur-md"
          >
            <span className="truncate">Analyzing conversation & preparing response...</span>
            <motion.div
              animate={{ opacity: [0.3, 1, 0.3], scale: [0.9, 1.2, 0.9] }}
              transition={{ repeat: Infinity, duration: 1.6 }}
              className="w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0 ml-1.5"
            />
          </motion.div>
        )}

        {/* Floating Hand Raised Indicator Badge */}
        {hasHandRaised && (
          <motion.div
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: [0, 15, -10, 8, 0] }}
            transition={{ rotate: { repeat: Infinity, duration: 2.2, ease: 'easeInOut' } }}
            className="absolute top-2 right-2 z-20 w-7 h-7 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/40 border-2 border-slate-900"
            title={`${agent.name} has raised their hand to speak`}
          >
            <Hand className="w-3.5 h-3.5 fill-current" />
          </motion.div>
        )}

        {/* Hand Raised Reason Caption overlay at bottom of video feed */}
        {hasHandRaised && handRaisedReason && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute bottom-2 inset-x-2 z-20 px-2 py-1 bg-amber-950/90 border border-amber-500/60 rounded-md text-amber-200 text-[10px] font-medium flex items-center gap-1.5 shadow-xl backdrop-blur-md text-left truncate"
            title={handRaisedReason}
          >
            <Hand className="w-3 h-3 text-amber-400 shrink-0" />
            <span className="truncate">{handRaisedReason}</span>
          </motion.div>
        )}
      </div>

      {/* Bottom Zoom-style Namebar & Action Bar (Fully inside card boundaries) */}
      <div className="flex items-center justify-between z-20 pt-1.5 mt-1 border-t border-white/5 gap-1.5 h-8 shrink-0">
        {/* Name with Interactive Microphone Mute/Unmute Toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMute?.();
          }}
          className={`flex items-center gap-1.5 px-2 py-1 rounded-md backdrop-blur-md border min-w-0 flex-1 text-left transition-colors ${
            effectiveMuted
              ? 'bg-red-950/70 border-red-500/40 hover:bg-red-900/70'
              : 'bg-black/60 border-white/5 hover:bg-white/10'
          }`}
          title={effectiveMuted ? `Unmute ${agent.name}` : `Mute ${agent.name}`}
        >
          <div
            className={`p-0.5 rounded-full shrink-0 ${
              effectiveMuted
                ? 'text-red-400 bg-red-950/80'
                : isSpeaking
                ? 'text-emerald-400 bg-emerald-950/80'
                : 'text-emerald-400/80'
            }`}
          >
            {effectiveMuted ? (
              <MicOff className="w-3 h-3" />
            ) : isSpeaking ? (
              <Mic className="w-3 h-3 animate-pulse" />
            ) : (
              <Mic className="w-3 h-3" />
            )}
          </div>
          <span className={`font-semibold text-xs truncate ${effectiveMuted ? 'text-red-200 line-through decoration-red-400/60' : 'text-slate-100'}`}>
            {agent.name}
          </span>
        </button>

        {/* Contextual Action Buttons */}
        <div className="flex items-center gap-1 shrink-0">
          {onToggleMute && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onToggleMute();
              }}
              className={`px-1.5 py-1 rounded text-[9px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all border shrink-0 ${
                effectiveMuted
                  ? 'bg-red-500/20 hover:bg-red-500/30 text-red-300 border-red-500/40'
                  : 'bg-white/5 hover:bg-red-500/15 text-slate-300 hover:text-red-300 border-white/10 hover:border-red-500/30'
              }`}
              title={effectiveMuted ? `Unmute ${agent.name}` : `Mute ${agent.name}`}
            >
              {effectiveMuted ? <MicOff className="w-2.5 h-2.5" /> : <Mic className="w-2.5 h-2.5" />}
              <span>{effectiveMuted ? 'Unmute' : 'Mute'}</span>
            </button>
          )}

          {hasHandRaised && onGrantFloor ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onGrantFloor();
              }}
              className="px-2 py-1 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 transition-all shadow-md shadow-amber-400/25 shrink-0"
              title={`Call on ${agent.name} to speak`}
            >
              <Hand className="w-2.5 h-2.5 fill-current" />
              <span>Call On</span>
            </button>
          ) : onPromptToSpeak && !isSpeaking ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onPromptToSpeak();
              }}
              className="text-[10px] font-medium text-slate-400 hover:text-amber-300 bg-white/5 hover:bg-amber-500/10 hover:border-amber-500/30 border border-transparent px-1.5 py-1 rounded transition-colors flex items-center gap-1 shrink-0"
              title={`Ask ${agent.name} to chime in`}
            >
              <Hand className="w-2.5 h-2.5" />
              <span>Ask</span>
            </button>
          ) : null}

          {onDirectMention && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDirectMention(agent.name);
              }}
              className="text-[10px] font-medium text-slate-400 hover:text-indigo-300 bg-white/5 hover:bg-white/10 px-1.5 py-1 rounded transition-colors shrink-0"
              title={`Ask @${agent.name} directly`}
            >
              @{agent.name.split(' ')[0]}
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};

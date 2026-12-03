import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mic,
  MicOff,
  Pin,
  Hand,
  Sliders,
  X,
  MessageSquarePlus,
} from 'lucide-react';
import { Agent, ParticipantStatus, ListenerCue, SpeechKinematics } from '../types';
import { AgentFace } from './AgentFace';

interface MeetingTileProps {
  agent: Agent;
  roster?: Agent[];
  status: ParticipantStatus;
  isSpeaking: boolean;
  isThinking: boolean;
  isHandRaised?: boolean;
  handRaisedReason?: string;
  isWaitingForHost?: boolean;
  isMuted?: boolean;
  isPinned?: boolean;
  compact?: boolean;
  audioLevel?: number;
  speechKinematics?: SpeechKinematics | null;
  listenerCue?: ListenerCue | null;
  onRemove?: () => void;
  onToggleMute?: () => void;
  onTogglePin?: () => void;
  onDirectMention?: (agentName: string) => void;
  onGrantFloor?: () => void;
  onPromptToSpeak?: () => void;
  onEditPersonality?: (agent: Agent) => void;
  onGeneratePortrait?: (agent: Agent) => Promise<void>;
  isGeneratingPortrait?: boolean;
  thinkingLabel?: string;
}

export const MeetingTile: React.FC<MeetingTileProps> = ({
  agent,
  roster,
  status,
  isSpeaking,
  isThinking,
  isHandRaised = false,
  handRaisedReason,
  isWaitingForHost = false,
  isMuted = false,
  isPinned = false,
  compact = false,
  audioLevel = 0,
  speechKinematics = null,
  listenerCue = null,
  onRemove,
  onToggleMute,
  onTogglePin,
  onDirectMention,
  onGrantFloor,
  onPromptToSpeak,
  onEditPersonality,
  onGeneratePortrait,
  isGeneratingPortrait = false,
  thinkingLabel,
}) => {
  const effectiveMuted = isMuted || Boolean(agent.isMuted);
  const hasHandRaised = !effectiveMuted && (isHandRaised || status === 'hand-raised');
  const clampedLevel = Math.max(0, Math.min(1, speechKinematics?.rms ?? audioLevel));
  const lowBand = Math.max(0, Math.min(1, speechKinematics?.lowMid ?? clampedLevel));
  const highBand = Math.max(0, Math.min(1, speechKinematics?.highFreq ?? clampedLevel));

  // Google Meet 3-bar active voice equalizer driven by real multi-band frequency energy
  const eq1 = isSpeaking ? Math.max(4, Math.round(4 + lowBand * 12)) : 4;
  const eq2 = isSpeaking ? Math.max(6, Math.round(6 + clampedLevel * 14)) : 4;
  const eq3 = isSpeaking ? Math.max(4, Math.round(4 + highBand * 11)) : 4;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`relative group rounded-2xl overflow-hidden bg-[#1E1F20] transition-shadow duration-150 select-none w-full h-full min-h-0 aspect-video ${
        isSpeaking && !effectiveMuted
          ? 'ring-[2.5px] ring-[#8AB4F8] shadow-[0_8px_30px_rgba(138,180,248,0.18)]'
          : hasHandRaised
          ? 'ring-2 ring-[#FDD663] shadow-[0_6px_24px_rgba(253,214,99,0.14)]'
          : isThinking && !effectiveMuted
          ? 'ring-[1.5px] ring-[#8AB4F8]/60'
          : 'border border-white/[0.08] hover:border-white/[0.16]'
      }`}
    >
      {/* Main Widescreen 16:9 Video Stream */}
      <AgentFace
        agent={agent}
        roster={roster}
        isSpeaking={isSpeaking && !effectiveMuted}
        isThinking={isThinking && !effectiveMuted}
        isHandRaised={hasHandRaised}
        isMuted={effectiveMuted}
        audioLevel={effectiveMuted ? 0 : clampedLevel}
        speechKinematics={effectiveMuted ? null : speechKinematics}
        listenerCue={listenerCue}
        onGeneratePortrait={onGeneratePortrait}
        isGeneratingPortrait={isGeneratingPortrait}
      />

      {/* Top-Right Status Indicator: Google Meet Voice Equalizer or Muted Mic */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
        {effectiveMuted ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute?.();
            }}
            className="w-7 h-7 rounded-full bg-[#131314]/80 hover:bg-[#F28B82]/25 text-[#F28B82] border border-white/10 flex items-center justify-center transition-colors cursor-pointer"
            title={`Unmute ${agent.name}`}
          >
            <MicOff className="w-3.5 h-3.5" />
          </button>
        ) : isSpeaking ? (
          <div
            className="w-7 h-7 rounded-full bg-[#8AB4F8] text-[#131314] flex items-center justify-center gap-[2px] shadow-md"
            title={`${agent.name} is speaking`}
          >
            <span
              className="w-[2.5px] rounded-full bg-[#131314] transition-all duration-75"
              style={{ height: `${eq1}px` }}
            />
            <span
              className="w-[2.5px] rounded-full bg-[#131314] transition-all duration-75"
              style={{ height: `${eq2}px` }}
            />
            <span
              className="w-[2.5px] rounded-full bg-[#131314] transition-all duration-75"
              style={{ height: `${eq3}px` }}
            />
          </div>
        ) : null}
      </div>

      {/* Center Hover Action Pill Bar (Google Meet Tile Overlay Controls) */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 flex items-center gap-1 bg-[#131314]/85 backdrop-blur-md px-2 py-1 rounded-full border border-white/12 shadow-xl">
        {onToggleMute && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
            }}
            className={`p-1.5 rounded-full transition-colors cursor-pointer ${
              effectiveMuted
                ? 'bg-[#F28B82]/20 text-[#F28B82] hover:bg-[#F28B82]/35'
                : 'text-[#E8EAED] hover:bg-white/10'
            }`}
            title={effectiveMuted ? `Unmute ${agent.name}` : `Mute ${agent.name}`}
          >
            {effectiveMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
        )}

        {onTogglePin && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin();
            }}
            className={`p-1.5 rounded-full transition-colors cursor-pointer ${
              isPinned
                ? 'bg-[#8AB4F8]/25 text-[#8AB4F8]'
                : 'text-[#E8EAED] hover:bg-white/10'
            }`}
            title={isPinned ? 'Unpin from spotlight' : `Pin ${agent.name} to stage`}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>
        )}

        {onPromptToSpeak && !isSpeaking && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (hasHandRaised && onGrantFloor) {
                onGrantFloor();
              } else {
                onPromptToSpeak();
              }
            }}
            className="p-1.5 rounded-full text-[#E8EAED] hover:text-[#FDD663] hover:bg-white/10 transition-colors cursor-pointer"
            title={`Invite ${agent.name.split(' ')[0]} to weigh in`}
          >
            <Hand className="w-3.5 h-3.5" />
          </button>
        )}

        {onDirectMention && !compact && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDirectMention(agent.name);
            }}
            className="p-1.5 rounded-full text-[#E8EAED] hover:text-[#8AB4F8] hover:bg-white/10 transition-colors cursor-pointer"
            title={`Message @${agent.name.split(' ')[0]} in chat`}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
          </button>
        )}

        {onEditPersonality && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditPersonality(agent);
            }}
            className="p-1.5 rounded-full text-[#E8EAED] hover:text-[#8AB4F8] hover:bg-white/10 transition-colors cursor-pointer"
            title={`Tune ${agent.name.split(' ')[0]}'s temperament & voice`}
          >
            <Sliders className="w-3.5 h-3.5" />
          </button>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            className="p-1.5 rounded-full text-[#9AA0A6] hover:text-[#F28B82] hover:bg-[#F28B82]/15 transition-colors cursor-pointer"
            title="Remove from active call (stays in roster)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Raised Hand / Thinking / Waiting Contextual Prompt */}
      <AnimatePresence>
        {hasHandRaised && !isSpeaking && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            className="absolute bottom-11 left-3 right-3 z-20 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#131314]/90 backdrop-blur-md border border-[#FDD663]/40 shadow-lg"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Hand className="w-3.5 h-3.5 text-[#FDD663] shrink-0" />
              <span className="text-xs text-[#FDD663] font-medium truncate">
                {handRaisedReason || 'Wants to jump in'}
              </span>
            </div>
            {onGrantFloor && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onGrantFloor();
                }}
                className="px-2.5 py-1 rounded-lg bg-[#FDD663] hover:bg-[#fde082] text-[#131314] text-[11px] font-semibold shrink-0 transition-colors cursor-pointer whitespace-nowrap"
              >
                Call On
              </button>
            )}
          </motion.div>
        )}

        {isThinking && !isSpeaking && !hasHandRaised && !effectiveMuted && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute bottom-11 left-3 z-20 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#131314]/85 backdrop-blur-md border border-[#8AB4F8]/30 text-[11px] text-[#8AB4F8]"
          >
            <span className="flex gap-1">
              <span className="w-1 h-1 rounded-full bg-[#8AB4F8] animate-bounce" />
              <span className="w-1 h-1 rounded-full bg-[#8AB4F8] animate-bounce [animation-delay:120ms]" />
              <span className="w-1 h-1 rounded-full bg-[#8AB4F8] animate-bounce [animation-delay:240ms]" />
            </span>
            <span className="font-medium truncate max-w-[230px]">
              {thinkingLabel || 'Preparing point...'}
            </span>
          </motion.div>
        )}

        {isWaitingForHost && !isSpeaking && !effectiveMuted && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute bottom-11 left-3 z-20 px-2.5 py-1 rounded-lg bg-[#131314]/85 backdrop-blur-md border border-[#81C995]/35 text-[11px] text-[#81C995] font-medium"
          >
            Listening for your answer
          </motion.div>
        )}
      </AnimatePresence>

      {/* Authentic Google Meet Clean Unboxed Lower-Third Nameplate (Name - Persona) */}
      <div className="absolute bottom-2.5 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        <div
          className="flex items-center gap-1.5 min-w-0 flex-1"
          title={agent.role ? `${agent.name} - ${agent.role}` : agent.name}
        >
          {isPinned && <Pin className="w-3 h-3 text-[#8AB4F8] shrink-0" />}
          <span
            className={`text-xs sm:text-[13px] tracking-tight truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] ${
              effectiveMuted ? 'text-[#9AA0A6]' : 'text-[#F1F3F4]'
            }`}
          >
            <span className="font-medium">{agent.name}</span>
            {agent.role && (
              <span className={effectiveMuted ? 'text-[#9AA0A6] font-normal' : 'text-[#D2D6DC] font-normal'}>
                {' - '}
                {agent.role}
              </span>
            )}
          </span>
        </div>

        {/* Always-accessible quick Mute toggle on bottom right (occupies width only when muted or hovered) */}
        {onToggleMute && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
            }}
            className={`pointer-events-auto px-2 py-0.5 rounded-md text-[11px] font-medium items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
              effectiveMuted
                ? 'flex bg-[#F28B82]/20 text-[#F28B82] border border-[#F28B82]/30'
                : 'hidden group-hover:flex bg-black/65 hover:bg-black/85 text-[#E8EAED] border border-white/10'
            }`}
            title={effectiveMuted ? `Unmute ${agent.name}` : `Mute ${agent.name}`}
          >
            {effectiveMuted ? (
              <>
                <MicOff className="w-3 h-3" />
                <span>Muted</span>
              </>
            ) : (
              <>
                <Mic className="w-3 h-3 text-[#81C995]" />
                <span>Mute</span>
              </>
            )}
          </button>
        )}
      </div>
    </motion.div>
  );
};

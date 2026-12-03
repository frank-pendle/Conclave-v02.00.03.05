import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Camera, Loader2 } from 'lucide-react';
import { Agent, ListenerCue } from '../types';
import { getUniqueAvatarForAgent, getAgentMonogramProfile } from '../utils/avatars';

interface AgentFaceProps {
  agent: Agent;
  roster?: Agent[];
  isSpeaking: boolean;
  isThinking?: boolean;
  isHandRaised?: boolean;
  isMuted?: boolean;
  audioLevel?: number; // 0 to 1 real RMS envelope
  listenerCue?: ListenerCue | null;
  onGeneratePortrait?: (agent: Agent) => Promise<void>;
  isGeneratingPortrait?: boolean;
}

export const AgentFace: React.FC<AgentFaceProps> = ({
  agent,
  roster,
  isSpeaking,
  isThinking = false,
  isMuted = false,
  audioLevel = 0,
  listenerCue = null,
  onGeneratePortrait,
  isGeneratingPortrait = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const avatarImage = !imgError ? getUniqueAvatarForAgent(agent, roster) : undefined;
  const monogram = getAgentMonogramProfile(agent);

  const clampedLevel = Math.max(0, Math.min(1, audioLevel));
  const isNodding = !isSpeaking && !isMuted && (listenerCue?.cue === 'nodding' || listenerCue?.cue === 'agreeing');

  // Subtle organic camera presence: real webcam breathing + audio-reactive speaking cadence + listener head nods
  const activeScale = isSpeaking ? 1.015 + clampedLevel * 0.024 : 1.01;
  const activeY = isSpeaking ? -clampedLevel * 3.5 : 0;

  return (
    <div
      id={`agent-webcam-${agent.id}`}
      className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#1E1F20] select-none"
    >
      {avatarImage ? (
        <motion.div
          animate={
            isSpeaking
              ? {
                  scale: activeScale,
                  y: activeY,
                }
              : isNodding
              ? {
                  y: [0, 3.5, -1, 3, 0],
                  scale: [1.01, 1.018, 1.01, 1.016, 1.01],
                  transition: { duration: 1.4, repeat: Infinity, ease: 'easeInOut' },
                }
              : isThinking
              ? {
                  scale: [1.01, 1.022, 1.01],
                  x: [0, -2, 1.5, 0],
                  transition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' },
                }
              : {
                  // Subtle resting life-breathing so teammates never look like frozen JPEGs
                  scale: [1.005, 1.014, 1.005],
                  y: [0, -1.2, 0],
                  transition: { duration: 5.5, repeat: Infinity, ease: 'easeInOut' },
                }
          }
          transition={
            isSpeaking
              ? { type: 'spring', stiffness: 320, damping: 24, mass: 0.5 }
              : undefined
          }
          className="relative w-full h-full will-change-transform"
        >
          <img
            src={avatarImage}
            alt={`${agent.name} — ${agent.role}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover object-[center_22%] transition-opacity duration-300 ${
              isMuted ? 'brightness-[0.78] saturate-[0.85]' : 'brightness-[0.98] contrast-[1.02]'
            }`}
            loading="eager"
          />

          {/* Natural studio ambient light shift when speaking */}
          {isSpeaking && (
            <div
              className="absolute inset-0 pointer-events-none transition-opacity duration-75"
              style={{
                background: `radial-gradient(circle at 50% 38%, rgba(138,180,248,${0.05 + clampedLevel * 0.14}), transparent 68%)`,
              }}
            />
          )}
        </motion.div>
      ) : (
        /* Authentic Google Meet Studio Monogram Camera-Off / Custom Portrait Slot */
        <div
          className={`relative w-full h-full flex flex-col items-center justify-center bg-gradient-to-br ${monogram.gradientClass}`}
        >
          {isSpeaking && (
            <>
              <motion.div
                animate={{
                  scale: 1 + clampedLevel * 0.65,
                  opacity: 0.18 + clampedLevel * 0.35,
                }}
                transition={{ duration: 0.08 }}
                className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full pointer-events-none"
                style={{ backgroundColor: monogram.accentHex }}
              />
              <motion.div
                animate={{
                  scale: 1 + clampedLevel * 0.35,
                  opacity: 0.25 + clampedLevel * 0.4,
                }}
                transition={{ duration: 0.08 }}
                className="absolute w-20 h-20 sm:w-24 sm:h-24 rounded-full pointer-events-none"
                style={{ backgroundColor: monogram.accentHex }}
              />
            </>
          )}

          <div
            className="relative z-10 w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center text-xl sm:text-2xl font-semibold text-white shadow-lg border border-white/15"
            style={{ backgroundColor: `${monogram.accentHex}30` }}
          >
            {monogram.initials}
          </div>

          {onGeneratePortrait && (
            <button
              type="button"
              disabled={isGeneratingPortrait}
              onClick={(e) => {
                e.stopPropagation();
                onGeneratePortrait(agent);
              }}
              className="relative z-20 mt-3 px-3 py-1.5 rounded-lg bg-black/50 hover:bg-black/75 text-[#E8EAED] text-[11px] font-medium border border-white/15 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {isGeneratingPortrait ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8AB4F8]" />
                  <span>Generating Camera...</span>
                </>
              ) : (
                <>
                  <Camera className="w-3.5 h-3.5 text-[#8AB4F8]" />
                  <span>Generate Studio Camera</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Measured Bottom Scrim for 4.5:1 Legibility Across All Frames */}
      <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />

      {/* Subtle Non-Verbal Listener Reaction Cue */}
      <AnimatePresence>
        {listenerCue && !isSpeaking && !isMuted && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.95 }}
            transition={{ duration: 0.18 }}
            className="absolute top-3 left-3 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#131314]/80 backdrop-blur-md border border-white/10 text-xs text-[#E8EAED] pointer-events-none shadow-lg"
          >
            {listenerCue.emoji && <span className="text-sm leading-none">{listenerCue.emoji}</span>}
            <span className="text-[11px] font-medium text-[#E8EAED] whitespace-nowrap">
              {listenerCue.label}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

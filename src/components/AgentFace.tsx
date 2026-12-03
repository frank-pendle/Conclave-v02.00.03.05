import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Camera, Loader2 } from 'lucide-react';
import { Agent, ListenerCue, SpeechKinematics } from '../types';
import { getUniqueAvatarForAgent, getAgentMonogramProfile } from '../utils/avatars';

interface AgentFaceProps {
  agent: Agent;
  roster?: Agent[];
  isSpeaking: boolean;
  isThinking?: boolean;
  isHandRaised?: boolean;
  isMuted?: boolean;
  audioLevel?: number; // 0 to 1 real RMS envelope
  speechKinematics?: SpeechKinematics | null;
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
  speechKinematics = null,
  listenerCue = null,
  onGeneratePortrait,
  isGeneratingPortrait = false,
}) => {
  const [imgError, setImgError] = useState(false);

  // Reset error state if a fresh portrait URL arrives (e.g. from gemini-nano-banana-2.1)
  useEffect(() => {
    setImgError(false);
  }, [agent.avatarUrl]);

  const avatarImage = !imgError ? getUniqueAvatarForAgent(agent, roster) : undefined;
  const monogram = getAgentMonogramProfile(agent);

  const clampedLevel = Math.max(0, Math.min(1, speechKinematics?.rms ?? audioLevel));
  const lowMid = Math.max(0, Math.min(1, speechKinematics?.lowMid ?? clampedLevel * 0.85));
  const highFreq = Math.max(0, Math.min(1, speechKinematics?.highFreq ?? clampedLevel * 0.55));
  const phase = speechKinematics?.cadencePhase ?? 0;

  const isNodding =
    !isSpeaking && !isMuted && (listenerCue?.cue === 'nodding' || listenerCue?.cue === 'agreeing');
  const isWeighing = !isSpeaking && !isMuted && listenerCue?.cue === 'countering';

  // Deterministic per-person resting phase offset so colleagues never breathe in robotic unison
  const personaPhaseSeed = ((agent.id.charCodeAt(0) || 7) + (agent.name.charCodeAt(0) || 13)) % 5;
  const restingDuration = 5.1 + personaPhaseSeed * 0.45;

  // Lifelike multi-band webcam kinematics while speaking:
  // - lowMid vocal chest resonance drives subtle posture scale & vertical syllable cadence
  // - highFreq consonant articulation + cadencePhase drive natural conversational micro-head sway & tilt
  const speakingScale = 1.018 + lowMid * 0.02 + highFreq * 0.008;
  const speakingY = -(lowMid * 3.1 + clampedLevel * 1.4);
  const speakingX = Math.sin(phase * 1.7 + personaPhaseSeed) * (0.9 + lowMid * 1.6);
  const speakingRotate = Math.cos(phase * 2.3 + personaPhaseSeed) * (0.22 + highFreq * 0.52);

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
                  scale: speakingScale,
                  y: speakingY,
                  x: speakingX,
                  rotate: speakingRotate,
                }
              : isNodding
              ? {
                  y: [0, 4.2, -0.8, 3.4, 0],
                  rotate: [0, 0.45, -0.2, 0.35, 0],
                  scale: [1.012, 1.02, 1.012, 1.018, 1.012],
                  transition: { duration: 1.35, repeat: Infinity, ease: 'easeInOut' },
                }
              : isWeighing || isThinking
              ? {
                  scale: [1.012, 1.022, 1.014, 1.012],
                  x: [0, -2.2, 1.6, 0],
                  rotate: [0, -0.55, 0.35, 0],
                  transition: { duration: 3.1, repeat: Infinity, ease: 'easeInOut' },
                }
              : {
                  // Organic individual resting breathing & micro-gaze presence
                  scale: [1.008, 1.016, 1.011, 1.008],
                  y: [0, -1.3, -0.4, 0],
                  x: [0, 0.6, -0.5, 0],
                  rotate: [0, 0.16, -0.14, 0],
                  transition: {
                    duration: restingDuration,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  },
                }
          }
          transition={
            isSpeaking
              ? { type: 'spring', stiffness: 310, damping: 25, mass: 0.48 }
              : undefined
          }
          className="relative w-full h-full will-change-transform"
        >
          <img
            src={avatarImage}
            alt={`${agent.name} — ${agent.role}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover object-[center_21%] transition-opacity duration-300 ${
              isMuted
                ? 'brightness-[0.78] saturate-[0.86]'
                : 'brightness-[0.99] contrast-[1.03] saturate-[1.02]'
            }`}
            loading="eager"
          />

          {/* Subtle natural laptop monitor illumination & optical depth vignette */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse at 50% 44%, transparent 56%, rgba(12, 13, 15, 0.32) 100%)',
            }}
          />

          {/* Dynamic screen-light reflection on face/shoulders modulated by multi-band speech energy */}
          {isSpeaking && (
            <div
              className="absolute inset-0 pointer-events-none transition-opacity duration-75"
              style={{
                background: `radial-gradient(circle at 50% 36%, rgba(154, 193, 252, ${
                  0.04 + lowMid * 0.1 + highFreq * 0.06
                }), transparent 66%)`,
              }}
            />
          )}
        </motion.div>
      ) : (
        /* Authentic Google Meet Studio Monogram / Live Camera Initialization Slot */
        <div
          className={`relative w-full h-full flex flex-col items-center justify-center bg-gradient-to-br ${monogram.gradientClass}`}
        >
          {isSpeaking && (
            <>
              <motion.div
                animate={{
                  scale: 1 + clampedLevel * 0.68,
                  opacity: 0.18 + lowMid * 0.36,
                }}
                transition={{ duration: 0.07 }}
                className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full pointer-events-none"
                style={{ backgroundColor: monogram.accentHex }}
              />
              <motion.div
                animate={{
                  scale: 1 + clampedLevel * 0.36,
                  opacity: 0.25 + highFreq * 0.4,
                }}
                transition={{ duration: 0.07 }}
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

          {isGeneratingPortrait ? (
            <div className="relative z-20 mt-3 px-3 py-1.5 rounded-lg bg-black/55 text-[#E8EAED] text-[11px] font-medium border border-white/12 flex items-center gap-1.5 whitespace-nowrap">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8AB4F8]" />
              <span>Connecting HD camera...</span>
            </div>
          ) : (
            onGeneratePortrait && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onGeneratePortrait(agent);
                }}
                className="relative z-20 mt-3 px-3 py-1.5 rounded-lg bg-black/50 hover:bg-black/75 text-[#E8EAED] text-[11px] font-medium border border-white/15 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-[#8AB4F8]" />
                <span>Turn On HD Camera</span>
              </button>
            )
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

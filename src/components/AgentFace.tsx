import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Wifi, Sparkles, Mic, Hand } from 'lucide-react';
import { Agent } from '../types';

interface AgentFaceProps {
  agent: Agent;
  isSpeaking: boolean;
  isThinking?: boolean;
  isHandRaised?: boolean;
  audioLevel?: number; // 0 to 1
  size?: 'sm' | 'md' | 'lg' | 'full';
}

import { getUniqueAvatarForAgent } from '../utils/avatars';

export const AgentFace: React.FC<AgentFaceProps> = ({
  agent,
  isSpeaking,
  isThinking = false,
  isHandRaised = false,
  audioLevel = 0,
}) => {
  // Resolve guaranteed unique executive portrait
  const avatarImage = getUniqueAvatarForAgent(agent);

  // Realistic audio visualizer bar levels based on audioLevel
  const clampedLevel = Math.max(0, Math.min(1, audioLevel));
  const barHeights = [
    isSpeaking ? Math.max(15, clampedLevel * 85 + Math.random() * 20) : 10,
    isSpeaking ? Math.max(25, clampedLevel * 95 + Math.random() * 25) : 12,
    isSpeaking ? Math.max(35, clampedLevel * 100 + Math.random() * 30) : 15,
    isSpeaking ? Math.max(20, clampedLevel * 90 + Math.random() * 20) : 10,
    isSpeaking ? Math.max(12, clampedLevel * 70 + Math.random() * 15) : 8,
  ];

  return (
    <div
      id={`agent-webcam-${agent.id}`}
      className="relative w-full h-full flex items-center justify-center overflow-hidden bg-slate-950 select-none group"
    >
      {/* 1. Photorealistic Executive Video Stream */}
      <motion.div
        animate={
          isSpeaking
            ? {
                scale: [1, 1.018, 1],
                y: [0, -1.5, 0],
                transition: {
                  repeat: Infinity,
                  duration: 1.8,
                  ease: 'easeInOut',
                },
              }
            : isThinking
            ? {
                scale: [1, 1.008, 1],
                transition: {
                  repeat: Infinity,
                  duration: 2.2,
                  ease: 'easeInOut',
                },
              }
            : { scale: 1, y: 0 }
        }
        className="relative w-full h-full"
      >
        <img
          src={avatarImage}
          alt={`${agent.name} - ${agent.role}`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-top filter contrast-[1.04] brightness-[0.96] transition-transform duration-700"
          loading="eager"
        />

        {/* Cinematic Studio Webcam Lighting Vignette */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/40 pointer-events-none" />

        {/* Active Speaker Border Glow / Vignette */}
        <AnimatePresence>
          {isSpeaking && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 ring-2 ring-emerald-400/90 shadow-[inset_0_0_24px_rgba(52,211,153,0.35)] pointer-events-none z-10"
            />
          )}
        </AnimatePresence>

        {/* Cognitive Thinking Overlay */}
        <AnimatePresence>
          {isThinking && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-indigo-950/40 backdrop-blur-[1px] pointer-events-none z-10 flex items-center justify-center"
            >
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/80 border border-indigo-400/40 text-indigo-300 text-[11px] font-medium tracking-wide shadow-2xl">
                <Sparkles className="w-3.5 h-3.5 animate-spin text-indigo-400" />
                <span>Formulating perspective...</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Hand Raised Banner */}
        <AnimatePresence>
          {isHandRaised && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none"
            >
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 font-bold text-[10px] uppercase tracking-wider shadow-lg shadow-amber-400/30">
                <Hand className="w-3 h-3 fill-slate-950 animate-bounce" />
                <span>Floor Requested</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* 2. Professional Executive Webcam HUD (Lower Third) */}
      <div className="absolute bottom-0 inset-x-0 p-2.5 z-20 flex items-end justify-between pointer-events-none bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-6">
        {/* Nameplate */}
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5">
            <span className="text-xs sm:text-sm font-semibold text-white drop-shadow-md tracking-tight">
              {agent.name}
            </span>
            {isSpeaking && (
              <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-emerald-500/90 text-slate-950 text-[9px] font-black uppercase tracking-wider">
                Live
              </span>
            )}
          </div>
          <span className="text-[10px] text-slate-300 drop-shadow font-medium tracking-wide">
            {agent.role}
          </span>
        </div>

        {/* Audio Spectrum EQ (when speaking) / HD feed status */}
        <div className="flex items-center gap-2">
          {isSpeaking ? (
            <div className="flex items-end gap-0.5 h-4 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-sm border border-emerald-500/30">
              <Mic className="w-2.5 h-2.5 text-emerald-400 mr-0.5" />
              {barHeights.map((h, i) => (
                <div
                  key={i}
                  className="w-1 rounded-t bg-emerald-400 transition-all duration-75"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/40 backdrop-blur-sm text-[9px] text-slate-400 border border-white/5">
              <Wifi className="w-2.5 h-2.5 text-emerald-400" />
              <span>HD 1080p</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

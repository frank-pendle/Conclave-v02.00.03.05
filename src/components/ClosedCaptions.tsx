import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Film, Sliders } from 'lucide-react';

interface ClosedCaptionsProps {
  speakerName: string | null;
  text: string | null;
  visible: boolean;
}

export const ClosedCaptions: React.FC<ClosedCaptionsProps> = ({
  speakerName,
  text,
  visible,
}) => {
  // Cinema subtitle aesthetic: 'yellow' (classic 35mm theatrical) or 'white' (prestige streaming)
  const [subtitleStyle, setSubtitleStyle] = useState<'yellow' | 'white'>('yellow');
  const [showScrim, setShowScrim] = useState(true);

  if (!visible || !text) return null;

  const textColorClass =
    subtitleStyle === 'yellow'
      ? 'text-[#FFE600]' // Authentic 35mm theatrical subtitle yellow
      : 'text-white';

  const cueColorClass =
    subtitleStyle === 'yellow'
      ? 'text-amber-300'
      : 'text-cyan-300';

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="absolute bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 max-w-3xl w-11/12 z-30 pointer-events-auto flex flex-col items-center"
      >
        {/* Subtle Movie Subtitle Mode Switcher (visible on hover) */}
        <div className="opacity-0 hover:opacity-100 transition-opacity duration-200 mb-1 flex items-center gap-1 bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10 text-[10px] text-slate-300">
          <Film className="w-3 h-3 text-amber-400" />
          <span className="font-semibold uppercase tracking-wider text-[9px] mr-1">Cinema Subtitles:</span>
          <button
            onClick={() => setSubtitleStyle('yellow')}
            className={`px-1.5 py-0.5 rounded font-bold transition-all ${
              subtitleStyle === 'yellow'
                ? 'bg-amber-400 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            35mm Gold
          </button>
          <button
            onClick={() => setSubtitleStyle('white')}
            className={`px-1.5 py-0.5 rounded font-bold transition-all ${
              subtitleStyle === 'white'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Studio White
          </button>
          <div className="w-px h-3 bg-white/20 mx-1" />
          <button
            onClick={() => setShowScrim((prev) => !prev)}
            className="text-[9px] text-slate-400 hover:text-white flex items-center gap-0.5"
            title="Toggle letterbox contrast bar"
          >
            <Sliders className="w-2.5 h-2.5" />
            {showScrim ? 'Letterbox' : 'Floating'}
          </button>
        </div>

        {/* Theatrical Subtitle Card */}
        <div
          className={`text-center transition-all duration-200 ${
            showScrim
              ? 'bg-black/80 backdrop-blur-md px-6 py-3.5 rounded-lg border border-white/10 shadow-[0_12px_40px_rgba(0,0,0,0.85)]'
              : 'px-4 py-2'
          }`}
        >
          {speakerName && (
            <div
              className={`text-xs sm:text-sm font-bold uppercase tracking-widest ${cueColorClass} mb-0.5`}
              style={{
                textShadow:
                  '0 1px 2px #000, 0 2px 4px #000, 0 0 10px #000, 1px 1px 0 #000, -1px -1px 0 #000',
              }}
            >
              [{speakerName.toUpperCase()}]
            </div>
          )}
          <p
            className={`text-base sm:text-lg md:text-xl font-bold tracking-wide ${textColorClass} leading-snug select-text`}
            style={{
              textShadow:
                '0 1px 2px #000, 0 2px 6px #000, 0 0 12px #000, 0 0 24px rgba(0,0,0,0.95), 1.5px 1.5px 0 #000, -1.5px -1.5px 0 #000',
            }}
          >
            {text}
          </p>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { stripTtsAnnotationsForDisplay } from '../utils/speech';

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
  const cleanText = text ? stripTtsAnnotationsForDisplay(text) : '';
  if (!visible || !cleanText) return null;

  const initials = (speakerName || 'Speaker')
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 6 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-3xl mx-auto px-4 z-30 pointer-events-none"
      >
        <div className="bg-[#131314]/92 backdrop-blur-md px-4 py-3 rounded-2xl border border-white/10 shadow-[0_8px_32px_rgba(0,0,0,0.65)] flex items-start gap-3">
          <div className="w-7 h-7 rounded-full bg-[#8AB4F8]/20 border border-[#8AB4F8]/35 text-[#8AB4F8] text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            {speakerName && (
              <div className="text-xs font-semibold text-[#8AB4F8] tracking-tight mb-0.5">
                {speakerName}
              </div>
            )}
            <p className="text-sm sm:text-[15px] text-[#F1F3F4] leading-relaxed font-normal">
              {cleanText}
            </p>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
};

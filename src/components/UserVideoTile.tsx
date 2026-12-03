import React, { useRef, useEffect } from 'react';
import { motion } from 'motion/react';
import { Mic, MicOff, Hand, Radio } from 'lucide-react';

interface UserVideoTileProps {
  isMuted: boolean;
  isCameraOn: boolean;
  isHandRaised: boolean;
  isUserSpeaking: boolean;
  audioLevel: number; // 0 to 1
  liveTranscript?: string;
  userName?: string;
  isPushToTalkActive?: boolean;
  compact?: boolean;
  onToggleMute?: () => void;
}

export const UserVideoTile: React.FC<UserVideoTileProps> = ({
  isMuted,
  isCameraOn,
  isHandRaised,
  isUserSpeaking,
  audioLevel,
  liveTranscript,
  userName = 'You',
  isPushToTalkActive = false,
  compact = false,
  onToggleMute,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    if (isCameraOn) {
      navigator.mediaDevices
        ?.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } } })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
          }
        })
        .catch((err) => {
          console.warn('Camera permission denied or unavailable:', err);
        });
    } else if (videoRef.current && videoRef.current.srcObject) {
      const s = videoRef.current.srcObject as MediaStream;
      s.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }

    return () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isCameraOn]);

  const initials = userName
    .replace(/\(.*?\)/g, '')
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'YO';

  const clamped = Math.max(0, Math.min(1, audioLevel));

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.18 }}
      className={`relative group rounded-2xl overflow-hidden bg-[#1E1F20] transition-shadow duration-150 select-none w-full h-full min-h-0 aspect-video ${
        isUserSpeaking || isPushToTalkActive
          ? 'ring-[2.5px] ring-[#8AB4F8] shadow-[0_8px_30px_rgba(138,180,248,0.18)]'
          : isHandRaised
          ? 'ring-2 ring-[#FDD663]'
          : 'border border-white/[0.08] hover:border-white/[0.16]'
      }`}
    >
      {/* Camera Feed or Google Meet Monogram */}
      <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#1E1F20]">
        {isCameraOn ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover -scale-x-100"
          />
        ) : (
          <div className="relative flex flex-col items-center justify-center w-full h-full bg-gradient-to-br from-[#202938] via-[#1B1F26] to-[#161719]">
            {!isMuted && clamped > 0.04 && (
              <>
                <motion.div
                  animate={{
                    scale: 1 + clamped * 0.75,
                    opacity: 0.16 + clamped * 0.35,
                  }}
                  transition={{ duration: 0.08 }}
                  className="absolute w-24 h-24 rounded-full bg-[#8AB4F8] pointer-events-none"
                />
                <motion.div
                  animate={{
                    scale: 1 + clamped * 0.4,
                    opacity: 0.22 + clamped * 0.4,
                  }}
                  transition={{ duration: 0.08 }}
                  className="absolute w-20 h-20 rounded-full bg-[#8AB4F8] pointer-events-none"
                />
              </>
            )}

            <div className="relative z-10 w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#8AB4F8]/20 border border-[#8AB4F8]/35 flex items-center justify-center text-white text-xl sm:text-2xl font-semibold shadow-lg">
              {initials}
            </div>
          </div>
        )}

        {/* Measured Bottom Contrast Scrim */}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/85 via-black/35 to-transparent pointer-events-none" />
      </div>

      {/* Top Right Mic / Equalizer Indicator */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
        {isHandRaised && (
          <div className="w-7 h-7 rounded-full bg-[#FDD663] text-[#131314] flex items-center justify-center shadow-md">
            <Hand className="w-3.5 h-3.5 fill-current" />
          </div>
        )}
        {isPushToTalkActive && (
          <div className="px-2.5 py-1 rounded-full bg-[#8AB4F8] text-[#131314] text-[11px] font-semibold flex items-center gap-1 shadow-md">
            <Radio className="w-3 h-3" />
            <span>PTT</span>
          </div>
        )}
        {isMuted ? (
          <button
            type="button"
            onClick={onToggleMute}
            className="w-7 h-7 rounded-full bg-[#131314]/80 hover:bg-[#F28B82]/25 text-[#F28B82] border border-white/10 flex items-center justify-center transition-colors cursor-pointer"
            title="Unmute microphone"
          >
            <MicOff className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleMute}
            className="w-7 h-7 rounded-full bg-[#8AB4F8] text-[#131314] flex items-center justify-center gap-[2px] shadow-md cursor-pointer"
            title="Mute microphone"
          >
            <span
              className="w-[2.5px] rounded-full bg-[#131314] transition-all duration-75"
              style={{ height: `${Math.max(4, Math.round(4 + clamped * 11))}px` }}
            />
            <span
              className="w-[2.5px] rounded-full bg-[#131314] transition-all duration-75"
              style={{ height: `${Math.max(5, Math.round(5 + clamped * 14))}px` }}
            />
            <span
              className="w-[2.5px] rounded-full bg-[#131314] transition-all duration-75"
              style={{ height: `${Math.max(4, Math.round(4 + clamped * 9))}px` }}
            />
          </button>
        )}
      </div>

      {/* Live Speech Preview */}
      {liveTranscript && (
        <div className="absolute bottom-10 left-3 right-3 z-20 bg-[#131314]/88 backdrop-blur-md px-3 py-1.5 rounded-xl border border-[#8AB4F8]/30 text-xs text-[#F1F3F4] line-clamp-2 shadow-lg">
          {liveTranscript}
        </div>
      )}

      {/* Clean Unboxed Lower-Third Nameplate */}
      <div className="absolute bottom-2.5 left-3 right-3 z-20 flex items-center justify-between pointer-events-none">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs sm:text-[13px] font-medium text-[#F1F3F4] truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            {userName}
          </span>
          {!compact && (
            <>
              <span className="text-white/40 text-xs" aria-hidden="true">
                ·
              </span>
              <span className="text-[11px] sm:text-xs text-[#9AA0A6] truncate">
                Host
              </span>
            </>
          )}
        </div>
      </div>
    </motion.div>
  );
};

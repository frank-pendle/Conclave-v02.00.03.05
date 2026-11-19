import React, { useRef, useEffect } from 'react';
import { motion } from 'motion/react';
import { Mic, MicOff, Video, VideoOff, Hand, Radio, ShieldCheck } from 'lucide-react';

interface UserVideoTileProps {
  isMuted: boolean;
  isCameraOn: boolean;
  isHandRaised: boolean;
  isUserSpeaking: boolean;
  audioLevel: number; // 0 to 1
  liveTranscript?: string;
  userName?: string;
  isPushToTalkActive?: boolean;
  isEchoShieldActive?: boolean;
}

export const UserVideoTile: React.FC<UserVideoTileProps> = ({
  isMuted,
  isCameraOn,
  isHandRaised,
  isUserSpeaking,
  audioLevel,
  liveTranscript,
  userName = 'You (Host)',
  isPushToTalkActive = false,
  isEchoShieldActive = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let stream: MediaStream | null = null;
    if (isCameraOn) {
      navigator.mediaDevices
        ?.getUserMedia({ video: true })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
          }
        })
        .catch((err) => {
          console.warn('Camera permission denied or unavailable:', err);
        });
    } else {
      if (videoRef.current && videoRef.current.srcObject) {
        const s = videoRef.current.srcObject as MediaStream;
        s.getTracks().forEach((t) => t.stop());
        videoRef.current.srcObject = null;
      }
    }

    return () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isCameraOn]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`relative group rounded-2xl overflow-hidden bg-slate-950 border-2 transition-all duration-300 shadow-md aspect-[3/4] flex flex-col justify-between p-2.5 sm:p-3 select-none ${
        isUserSpeaking
          ? 'border-emerald-500 ring-4 ring-emerald-500/25 shadow-emerald-500/15 shadow-xl'
          : 'border-slate-800 shadow-slate-950/50'
      }`}
    >
      {/* Top badges */}
      <div className="flex items-center justify-between z-20 gap-1.5 h-6 mb-1.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] sm:text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-indigo-600/90 text-white backdrop-blur-sm border border-indigo-400/20">
            Host
          </span>
          {isPushToTalkActive && (
            <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded bg-amber-400 text-slate-950 shadow-md shadow-amber-400/30 animate-pulse">
              <Radio className="w-2.5 h-2.5 animate-spin" /> PTT
            </span>
          )}
          {isHandRaised && !isPushToTalkActive && (
            <span className="flex items-center gap-1 text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500 text-slate-950 animate-bounce">
              <Hand className="w-2.5 h-2.5" /> Hand Raised
            </span>
          )}
          {isEchoShieldActive && !isMuted && !isUserSpeaking && (
            <span
              className="flex items-center gap-1 text-[9px] font-semibold px-2 py-0.5 rounded bg-emerald-950/85 text-emerald-300 border border-emerald-500/30"
              title="Acoustic Echo Shield active: microphone isolates and ignores agent speech from speakers"
            >
              <ShieldCheck className="w-2.5 h-2.5 text-emerald-400" />
              <span className="hidden sm:inline">Echo Shield</span>
            </span>
          )}
        </div>

        {isUserSpeaking && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-slate-950 font-bold text-[9px] uppercase tracking-wider shadow-md"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-ping" />
            Speaking
          </motion.div>
        )}
      </div>

      {/* Center Camera Feed or Avatar */}
      <div className="relative flex-1 w-full rounded-xl overflow-hidden bg-slate-900 border border-white/5 flex items-center justify-center shadow-inner">
        {isCameraOn ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover -scale-x-100"
          />
        ) : (
          <div className="relative flex flex-col items-center justify-center w-full h-full bg-gradient-to-b from-indigo-950/40 via-slate-900 to-slate-950">
            {/* Live Audio Level Rings */}
            {!isMuted && audioLevel > 0.05 && (
              <motion.div
                animate={{
                  scale: 1 + audioLevel * 0.4,
                  opacity: 0.3 + audioLevel * 0.4,
                }}
                className="absolute w-24 h-24 rounded-full bg-emerald-500/25 blur-md pointer-events-none"
              />
            )}

            <div
              className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-tr from-indigo-700 to-violet-500 flex items-center justify-center text-white text-xl sm:text-2xl font-bold shadow-lg ring-4 transition-all duration-200 ${
                !isMuted && audioLevel > 0.08 ? 'ring-emerald-400 scale-105 shadow-emerald-500/20' : 'ring-white/10'
              }`}
            >
              HOST
            </div>
          </div>
        )}

        {/* Real-time speech transcript overlay on user's tile */}
        {liveTranscript && (
          <div className="absolute bottom-2 inset-x-2 z-20 bg-black/80 backdrop-blur-md p-2 rounded-lg border border-white/15 text-[11px] text-white max-h-16 overflow-y-auto shadow-xl">
            <span className="text-emerald-400 font-semibold mr-1">Live:</span>
            {liveTranscript}
          </div>
        )}

        {/* Studio Vignette */}
        <div className="absolute inset-0 pointer-events-none ring-1 ring-inset ring-white/10 shadow-[inset_0_0_35px_rgba(0,0,0,0.6)]" />
      </div>

      {/* Bottom Namebar */}
      <div className="flex items-center justify-between z-20 pt-1.5 mt-1 border-t border-white/5 gap-1.5 h-8 shrink-0">
        <div className="flex items-center gap-1.5 bg-black/60 px-2 py-1 rounded-md backdrop-blur-md border border-white/5 min-w-0 flex-1">
          <div className={`p-0.5 rounded-full shrink-0 ${isMuted ? 'text-red-400 bg-red-950/80' : 'text-emerald-400 bg-emerald-950/80'}`}>
            {isMuted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3 animate-pulse" />}
          </div>
          <span className="font-semibold text-xs text-slate-100 truncate">{userName}</span>
        </div>

        {/* Live Audio Level Meter */}
        {!isMuted && (
          <div className="flex items-center gap-0.5 bg-black/60 px-2 py-1 rounded-md backdrop-blur-md border border-white/5 shrink-0">
            <span
              className="w-1 bg-emerald-400 rounded-full transition-all duration-75"
              style={{ height: `${Math.max(4, audioLevel * 14)}px` }}
            />
            <span
              className="w-1 bg-emerald-400 rounded-full transition-all duration-75"
              style={{ height: `${Math.max(4, audioLevel * 18)}px` }}
            />
            <span
              className="w-1 bg-emerald-400 rounded-full transition-all duration-75"
              style={{ height: `${Math.max(4, audioLevel * 10)}px` }}
            />
          </div>
        )}
      </div>
    </motion.div>
  );
};

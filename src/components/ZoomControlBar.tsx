import React from 'react';
import { 
  Mic, 
  MicOff, 
  Video, 
  VideoOff, 
  Hand, 
  Subtitles, 
  LayoutGrid, 
  Maximize2, 
  CircleDot, 
  PhoneOff, 
  FileCheck2,
  Volume2,
  VolumeX,
  Radio,
  Sliders,
  Key,
  Zap,
  Cpu,
  MessageSquare
} from 'lucide-react';
import { MeetingViewMode } from '../types';

interface ZoomControlBarProps {
  isMuted: boolean;
  onToggleMute: () => void;
  isPushToTalkActive: boolean;
  onStartPushToTalk: () => void;
  onStopPushToTalk: () => void;
  isCameraOn: boolean;
  onToggleCamera: () => void;
  isHandRaised: boolean;
  onToggleHand: () => void;
  viewMode: MeetingViewMode;
  onChangeViewMode: (mode: MeetingViewMode) => void;
  showCaptions: boolean;
  onToggleCaptions: () => void;
  audioLevel: number;
  autoListen: boolean;
  onToggleAutoListen: () => void;
  ttsEnabled: boolean;
  onToggleTTS: () => void;
  speechEngine?: 'cloud' | 'browser';
  onToggleSpeechEngine?: () => void;
  splitThoughtStrategy?: 'wait-for-others' | 'multi-response';
  onToggleSplitThoughtStrategy?: () => void;
  onEndMeeting: () => void;
  onGenerateMinutes: () => void;
  hasMessages: boolean;
  isGeneratingMinutes?: boolean;
  onOpenPersonalities?: () => void;
  onOpenApiKeyModal?: () => void;
  hasQuotaWarning?: boolean;
  areAllAiMuted?: boolean;
  mutedAiCount?: number;
  totalAiCount?: number;
  onToggleMuteAllAi?: () => void;
}

export const ZoomControlBar: React.FC<ZoomControlBarProps> = ({
  isMuted,
  onToggleMute,
  isPushToTalkActive,
  onStartPushToTalk,
  onStopPushToTalk,
  isCameraOn,
  onToggleCamera,
  isHandRaised,
  onToggleHand,
  viewMode,
  onChangeViewMode,
  showCaptions,
  onToggleCaptions,
  audioLevel,
  autoListen,
  onToggleAutoListen,
  ttsEnabled,
  onToggleTTS,
  speechEngine = 'cloud',
  onToggleSpeechEngine,
  splitThoughtStrategy = 'wait-for-others',
  onToggleSplitThoughtStrategy,
  onEndMeeting,
  onGenerateMinutes,
  hasMessages,
  isGeneratingMinutes,
  onOpenPersonalities,
  onOpenApiKeyModal,
  hasQuotaWarning = false,
  areAllAiMuted = false,
  mutedAiCount = 0,
  totalAiCount = 0,
  onToggleMuteAllAi,
}) => {
  return (
    <div className="bg-slate-950/95 border-t border-white/10 px-4 py-2.5 flex items-center justify-between shadow-2xl backdrop-blur-md z-30">
      
      {/* Left controls: Audio & Video */}
      <div className="flex items-center gap-1.5 sm:gap-2.5">
        {/* Mic toggle */}
        <button
          onClick={onToggleMute}
          className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all min-w-[54px] ${
            isMuted
              ? 'bg-red-500/20 text-red-400 hover:bg-red-500/30 border border-red-500/30'
              : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 border border-emerald-500/30'
          }`}
          title={isMuted ? 'Unmute microphone permanently' : 'Mute microphone'}
        >
          <div className="relative">
            {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5 animate-pulse" />}
            {!isMuted && audioLevel > 0.1 && (
              <span
                className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"
              />
            )}
          </div>
          <span className="text-[10px] font-semibold tracking-tight mt-1">
            {isMuted ? 'Unmute' : 'Mute'}
          </span>
        </button>

        {/* Push-to-Talk Button (Hold Spacebar) */}
        <button
          onMouseDown={(e) => { e.preventDefault(); onStartPushToTalk(); }}
          onMouseUp={(e) => { e.preventDefault(); onStopPushToTalk(); }}
          onMouseLeave={() => { if (isPushToTalkActive) onStopPushToTalk(); }}
          onTouchStart={(e) => { e.preventDefault(); onStartPushToTalk(); }}
          onTouchEnd={(e) => { e.preventDefault(); onStopPushToTalk(); }}
          className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all min-w-[70px] select-none ${
            isPushToTalkActive
              ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/40 ring-2 ring-amber-300 scale-105'
              : 'bg-white/5 text-slate-200 hover:bg-white/10 hover:text-white border border-white/10 hover:border-amber-500/40'
          }`}
          title="Push to Talk: Hold Spacebar or hold this button to speak"
        >
          <div className="relative flex items-center justify-center">
            <Radio className={`w-5 h-5 ${isPushToTalkActive ? 'animate-pulse text-slate-950' : 'text-amber-400'}`} />
            {isPushToTalkActive && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
            )}
          </div>
          <span className="text-[10px] font-semibold tracking-tight mt-1 whitespace-nowrap">
            {isPushToTalkActive ? 'Talking...' : 'Hold Space'}
          </span>
        </button>

        {/* Video toggle */}
        <button
          onClick={onToggleCamera}
          className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all min-w-[54px] ${
            !isCameraOn
              ? 'bg-white/5 text-slate-400 hover:bg-white/10 border border-white/10'
              : 'bg-indigo-500/20 text-indigo-400 hover:bg-indigo-500/30 border border-indigo-500/30'
          }`}
          title={isCameraOn ? 'Stop Camera' : 'Start Camera'}
        >
          {isCameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
          <span className="text-[10px] font-semibold tracking-tight mt-1">
            {isCameraOn ? 'Stop Video' : 'Start Video'}
          </span>
        </button>

        {/* Hands-free Meeting Mode toggle */}
        <button
          onClick={onToggleAutoListen}
          className={`hidden xl:flex flex-col items-center justify-center p-2 rounded-xl transition-all min-w-[64px] ${
            autoListen
              ? 'bg-purple-500/20 text-purple-300 hover:bg-purple-500/30 border border-purple-500/30 ring-2 ring-purple-500/20'
              : 'bg-white/5 text-slate-400 hover:bg-white/10 border border-white/10'
          }`}
          title="Hands-Free Meeting Mode: Agents automatically listen when you speak and respond naturally."
        >
          <CircleDot className={`w-5 h-5 ${autoListen ? 'animate-spin' : ''}`} />
          <span className="text-[10px] font-semibold tracking-tight mt-1">
            {autoListen ? 'Auto-Listen ON' : 'Auto-Listen'}
          </span>
        </button>
      </div>

      {/* Center controls: Meeting interaction */}
      <div className="flex items-center gap-1.5 sm:gap-3">
        {/* Mute All AI Participants Button */}
        {onToggleMuteAllAi && (
          <button
            onClick={onToggleMuteAllAi}
            disabled={totalAiCount === 0}
            className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all border disabled:opacity-40 ${
              areAllAiMuted
                ? 'bg-red-500/25 hover:bg-red-500/35 text-red-300 border-red-500/50 shadow-sm shadow-red-500/20'
                : mutedAiCount > 0
                ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40'
                : 'bg-white/5 hover:bg-red-500/15 text-slate-200 hover:text-red-300 border-white/10 hover:border-red-500/30'
            }`}
            title={
              areAllAiMuted
                ? 'Unmute all AI participants on the active call'
                : 'Mute all AI participants on the active call'
            }
          >
            {areAllAiMuted ? (
              <MicOff className="w-4 h-4 sm:w-5 sm:h-5 text-red-400" />
            ) : (
              <Mic className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400" />
            )}
            <span className="text-[10px] font-semibold tracking-tight mt-1 whitespace-nowrap">
              {areAllAiMuted
                ? 'Unmute All AI'
                : mutedAiCount > 0
                ? `Mute All AI (${mutedAiCount}/${totalAiCount})`
                : 'Mute All AI'}
            </span>
          </button>
        )}

        {/* Agent Personalities Tuner */}
        {onOpenPersonalities && (
          <button
            onClick={onOpenPersonalities}
            className="flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-200 border border-indigo-500/30"
            title="Tune agent personalities, temperament, and voices during meeting"
          >
            <Sliders className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
            <span className="text-[10px] font-semibold tracking-tight mt-1">Personalities</span>
          </button>
        )}

        {/* Raise Hand */}
        <button
          onClick={onToggleHand}
          className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all ${
            isHandRaised
              ? 'bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20'
              : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
          }`}
          title="Raise hand to speak"
        >
          <Hand className="w-4 h-4 sm:w-5 sm:h-5" />
          <span className="text-[10px] font-semibold tracking-tight mt-1">
            {isHandRaised ? 'Hand Raised' : 'Raise Hand'}
          </span>
        </button>

        {/* Captions CC */}
        <button
          onClick={onToggleCaptions}
          className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all ${
            showCaptions
              ? 'bg-indigo-600 text-white font-semibold'
              : 'bg-white/5 text-slate-400 hover:bg-white/10 border border-white/10'
          }`}
          title="Toggle live closed captions"
        >
          <Subtitles className="w-4 h-4 sm:w-5 sm:h-5" />
          <span className="text-[10px] font-semibold tracking-tight mt-1">Captions</span>
        </button>

        {/* TTS Toggle */}
        <button
          onClick={onToggleTTS}
          className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all ${
            ttsEnabled
              ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
              : 'bg-white/5 text-slate-400 hover:bg-white/10 border border-white/10'
          }`}
          title="Toggle Voice Output (Agent Speech)"
        >
          {ttsEnabled ? <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" /> : <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />}
          <span className="text-[10px] font-semibold tracking-tight mt-1">
            {ttsEnabled ? 'Voice ON' : 'Voice Muted'}
          </span>
        </button>

        {/* Speech Engine Toggle (Cloud Gemini Neural vs Instant Browser Voices) */}
        {onToggleSpeechEngine && (
          <button
            onClick={onToggleSpeechEngine}
            className={`flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all ${
              speechEngine === 'browser'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                : 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40'
            }`}
            title={`Speech Engine: ${speechEngine === 'browser' ? 'Browser Instant Voice (<80ms latency)' : 'Gemini Cloud Neural TTS (High fidelity)'}. Click to switch.`}
          >
            {speechEngine === 'browser' ? (
              <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
            ) : (
              <Cpu className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
            )}
            <span className="text-[10px] font-semibold tracking-tight mt-1">
              {speechEngine === 'browser' ? 'Instant Voice' : 'Cloud Neural'}
            </span>
          </button>
        )}

        {/* Thought Flow Pacing Toggle (>50 Words: Wait for others vs Multi-response) */}
        {onToggleSplitThoughtStrategy && (
          <button
            onClick={onToggleSplitThoughtStrategy}
            className={`hidden md:flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all ${
              splitThoughtStrategy === 'wait-for-others'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
            }`}
            title={
              splitThoughtStrategy === 'wait-for-others'
                ? 'Pacing: When an executive has more to say (>50 words), they wait for colleagues, then complete their thought. Click to switch to consecutive multi-response.'
                : 'Pacing: When an executive has more to say (>50 words), they deliver it in more than one complete response consecutively. Click to switch to waiting for colleagues.'
            }
          >
            <MessageSquare className={`w-4 h-4 sm:w-5 sm:h-5 ${splitThoughtStrategy === 'wait-for-others' ? 'text-emerald-400' : 'text-cyan-400'}`} />
            <span className="text-[10px] font-semibold tracking-tight mt-1 whitespace-nowrap">
              {splitThoughtStrategy === 'wait-for-others' ? 'Wait & Complete' : 'Multi-Response'}
            </span>
          </button>
        )}

        {/* Meeting Minutes */}
        <button
          onClick={onGenerateMinutes}
          disabled={!hasMessages || isGeneratingMinutes}
          className="hidden lg:flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all bg-white/5 hover:bg-white/10 text-slate-300 disabled:opacity-40 border border-white/10"
          title="Summarize meeting notes and action items"
        >
          <FileCheck2 className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
          <span className="text-[10px] font-semibold tracking-tight mt-1">
            {isGeneratingMinutes ? 'Summarizing...' : 'Meeting Notes'}
          </span>
        </button>

        {/* API Key & Quota Settings */}
        {onOpenApiKeyModal && (
          <button
            onClick={onOpenApiKeyModal}
            className={`hidden md:flex flex-col items-center justify-center px-3 py-1.5 rounded-xl transition-all border ${
              hasQuotaWarning
                ? 'bg-red-500/20 text-red-300 border-red-500/40 animate-pulse'
                : 'bg-white/5 hover:bg-white/10 text-slate-300 border-white/10'
            }`}
            title="Switch API Key / Quota Settings"
          >
            <Key className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
            <span className="text-[10px] font-semibold tracking-tight mt-1">
              {hasQuotaWarning ? 'Quota Alert' : 'API Key'}
            </span>
          </button>
        )}
      </div>

      {/* Right controls: View Modes & Leave */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Layout Mode Switcher */}
        <div className="flex items-center bg-white/5 p-1 rounded-xl border border-white/10">
          <button
            onClick={() => onChangeViewMode('gallery')}
            className={`p-1.5 rounded-lg text-xs transition-colors ${
              viewMode === 'gallery'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Gallery Grid View (Zoom style)"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => onChangeViewMode('speaker')}
            className={`p-1.5 rounded-lg text-xs transition-colors ${
              viewMode === 'speaker'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Speaker Spotlight View"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => onChangeViewMode('table')}
            className={`p-1.5 rounded-lg text-xs transition-colors ${
              viewMode === 'table'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            title="Conclave Arena Table View"
          >
            <CircleDot className="w-4 h-4" />
          </button>
        </div>

        {/* End / Reset Meeting */}
        <button
          onClick={onEndMeeting}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs transition-all shadow-md shadow-red-600/20"
          title="End or reset current meeting"
        >
          <PhoneOff className="w-4 h-4" />
          <span className="hidden sm:inline">End Meeting</span>
        </button>
      </div>
    </div>
  );
};

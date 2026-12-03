import React, { useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Hand,
  Subtitles,
  LayoutGrid,
  Maximize2,
  MonitorUp,
  PhoneOff,
  Smile,
  Users,
  MessageSquare,
  FolderOpen,
  Sliders,
  Radio,
  Volume2,
  VolumeX,
  FileCheck2,
  FileText,
  Headphones,
  Clock,
} from 'lucide-react';
import { MeetingPhase, MeetingViewMode, SidePanelTab } from '../types';

export interface ConclaveControlBarProps {
  meetingTitle: string;
  meetingPhase: MeetingPhase;
  remainingSeconds: number;
  onExtendTimeMinutes: (mins: number) => void;
  onOpenControlsTab: () => void;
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
  onSendReaction: (emoji: string) => void;
  onTogglePresent: () => void;
  isPresenting: boolean;
  onEndMeeting: () => void;
  onGenerateMinutes: () => void;
  hasMessages: boolean;
  isGeneratingMinutes?: boolean;
  areAllAiMuted?: boolean;
  mutedAiCount?: number;
  totalAiCount?: number;
  onToggleMuteAllAi?: () => void;
  activeSideTab: SidePanelTab;
  onToggleSideTab: (tab: Exclude<SidePanelTab, null>) => void;
  filesCount: number;
  unreadChatCount?: number;
  transcriptTurnCount?: number;
}

const QUICK_REACTIONS = ['👍', '👏', '💡', '🎯', '🤔', '🔥'];

function formatCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatPhaseLabel(phase: MeetingPhase): string {
  switch (phase) {
    case 'greetings':
      return 'Greetings';
    case 'alignment':
      return 'Purpose & Pitch';
    case 'exploration':
      return 'Discussion';
    case 'convergence':
      return 'Convergence';
    case 'wrap-up':
      return 'Wrap-Up';
    case 'adjourned':
      return 'Adjourned';
    default:
      return 'In Call';
  }
}

export const ConclaveControlBar: React.FC<ConclaveControlBarProps> = ({
  meetingTitle,
  meetingPhase,
  remainingSeconds,
  onExtendTimeMinutes,
  onOpenControlsTab,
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
  onSendReaction,
  onTogglePresent,
  isPresenting,
  onEndMeeting,
  onGenerateMinutes,
  hasMessages,
  isGeneratingMinutes = false,
  areAllAiMuted = false,
  mutedAiCount = 0,
  totalAiCount = 0,
  onToggleMuteAllAi,
  activeSideTab,
  onToggleSideTab,
  filesCount,
  unreadChatCount = 0,
  transcriptTurnCount = 0,
}) => {
  const [showReactionTray, setShowReactionTray] = useState(false);

  const isLowTime = remainingSeconds <= 300 && remainingSeconds > 0;
  const isTimeUp = remainingSeconds <= 0;

  return (
    <footer className="relative h-[72px] bg-[#131314] border-t border-white/[0.06] px-4 sm:px-6 flex items-center justify-between gap-4 z-30 shrink-0 select-none">
      {/* Floating Emoji Reaction Picker */}
      {showReactionTray && (
        <div className="absolute bottom-[78px] left-1/2 -translate-x-1/2 bg-[#282A2C] border border-white/12 rounded-full px-3 py-1.5 flex items-center gap-1.5 shadow-2xl z-40">
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onSendReaction(emoji);
              }}
              className="w-9 h-9 rounded-full hover:bg-white/12 flex items-center justify-center text-lg transition-transform hover:scale-115 active:scale-95 cursor-pointer"
              title={`Send ${emoji} reaction`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Left Zone: Conclave 30-Minute Countdown Clock, Phase & Subject */}
      <div className="hidden lg:flex items-center gap-2.5 min-w-0 max-w-[360px]">
        <div className="flex items-center gap-1.5 shrink-0">
          <Clock
            className={`w-3.5 h-3.5 ${
              isTimeUp ? 'text-[#F28B82]' : isLowTime ? 'text-[#FDD663]' : 'text-[#81C995]'
            }`}
          />
          <span
            className={`font-mono tabular-nums text-xs font-semibold whitespace-nowrap ${
              isTimeUp ? 'text-[#F28B82]' : isLowTime ? 'text-[#FDD663]' : 'text-[#E8EAED]'
            }`}
            title="Remaining Conclave session duration"
          >
            {formatCountdown(remainingSeconds)}
          </span>
          <button
            type="button"
            onClick={() => onExtendTimeMinutes(5)}
            className="px-1.5 py-0.5 rounded bg-[#282A2C] hover:bg-[#37393B] text-[10px] font-mono tabular-nums text-[#9AA0A6] hover:text-[#F1F3F4] transition-colors cursor-pointer whitespace-nowrap"
            title="Add 5 minutes to the Conclave session"
          >
            +5m
          </button>
        </div>

        <span className="text-white/25 text-xs shrink-0" aria-hidden="true">
          ·
        </span>

        <span className="text-xs text-[#8AB4F8] font-medium whitespace-nowrap shrink-0">
          {formatPhaseLabel(meetingPhase)}
        </span>

        <span className="text-white/25 text-xs shrink-0" aria-hidden="true">
          ·
        </span>

        <button
          type="button"
          onClick={onOpenControlsTab}
          className="text-xs font-medium text-[#9AA0A6] hover:text-[#F1F3F4] truncate transition-colors cursor-pointer text-left"
          title="Click to adjust meeting subject, flow, or voice settings"
        >
          {meetingTitle}
        </button>
      </div>

      {/* Center Zone: Primary Google Meet Call Controls */}
      <div className="flex items-center justify-center gap-1.5 sm:gap-2 mx-auto lg:mx-0">
        {/* Microphone Toggle */}
        <button
          type="button"
          onClick={onToggleMute}
          className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            isMuted
              ? 'bg-[#EA4335] hover:bg-[#d93025] text-white'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title={isMuted ? 'Turn on microphone' : 'Turn off microphone'}
        >
          {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          {!isMuted && audioLevel > 0.08 && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#8AB4F8]" />
          )}
        </button>

        {/* Camera Toggle */}
        <button
          type="button"
          onClick={onToggleCamera}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            !isCameraOn
              ? 'bg-[#EA4335]/90 hover:bg-[#EA4335] text-white'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title={isCameraOn ? 'Turn off camera' : 'Turn on camera'}
        >
          {isCameraOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
        </button>

        {/* Push-to-Talk (Hold Spacebar) */}
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            onStartPushToTalk();
          }}
          onMouseUp={(e) => {
            e.preventDefault();
            onStopPushToTalk();
          }}
          onMouseLeave={() => {
            if (isPushToTalkActive) onStopPushToTalk();
          }}
          onTouchStart={(e) => {
            e.preventDefault();
            onStartPushToTalk();
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            onStopPushToTalk();
          }}
          className={`h-11 px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            isPushToTalkActive
              ? 'bg-[#8AB4F8] text-[#131314] font-semibold shadow-lg'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title="Hold Spacebar or hold this button for instant Push-to-Talk barge-in"
        >
          <Radio className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">{isPushToTalkActive ? 'Listening...' : 'Hold Space'}</span>
        </button>

        {/* Hands-Free Auto-Listen */}
        <button
          type="button"
          onClick={onToggleAutoListen}
          className={`hidden md:flex w-11 h-11 rounded-full items-center justify-center transition-colors cursor-pointer ${
            autoListen
              ? 'bg-[#8AB4F8] text-[#131314]'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title={autoListen ? 'Hands-Free Auto-Listen is ON' : 'Enable Hands-Free Auto-Listen'}
        >
          <Headphones className="w-5 h-5" />
        </button>

        {/* Closed Captions (CC) */}
        <button
          type="button"
          onClick={onToggleCaptions}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            showCaptions
              ? 'bg-[#8AB4F8] text-[#131314]'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title={showCaptions ? 'Hide captions' : 'Turn on live captions'}
        >
          <Subtitles className="w-5 h-5" />
        </button>

        {/* Emoji Reactions */}
        <button
          type="button"
          onClick={() => setShowReactionTray((v) => !v)}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            showReactionTray
              ? 'bg-[#8AB4F8] text-[#131314]'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title="Send a live reaction"
        >
          <Smile className="w-5 h-5" />
        </button>

        {/* Present Document / Whiteboard to Stage */}
        <button
          type="button"
          onClick={onTogglePresent}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            isPresenting
              ? 'bg-[#8AB4F8] text-[#131314]'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title={isPresenting ? 'Stop presenting on stage' : 'Present document or shared whiteboard'}
        >
          <MonitorUp className="w-5 h-5" />
        </button>

        {/* Raise Hand (Immediately pauses AI floor so you can speak) */}
        <button
          type="button"
          onClick={onToggleHand}
          className={`hidden sm:flex w-11 h-11 rounded-full items-center justify-center transition-colors cursor-pointer ${
            isHandRaised
              ? 'bg-[#FDD663] text-[#131314]'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title={isHandRaised ? 'Lower hand' : 'Raise hand to pause AI floor and speak'}
        >
          <Hand className="w-5 h-5" />
        </button>

        {/* Agent Voice Audio Output Toggle */}
        <button
          type="button"
          onClick={onToggleTTS}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
            !ttsEnabled
              ? 'bg-[#F28B82]/25 text-[#F28B82] border border-[#F28B82]/40'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title={ttsEnabled ? 'Mute speaker output' : 'Unmute speaker output'}
        >
          {ttsEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
        </button>

        {/* Mute All AI Participants */}
        {onToggleMuteAllAi && (
          <button
            type="button"
            disabled={totalAiCount === 0}
            onClick={onToggleMuteAllAi}
            className={`hidden md:flex h-11 px-3.5 rounded-full text-xs font-medium items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap ${
              areAllAiMuted
                ? 'bg-[#F28B82]/20 text-[#F28B82] border border-[#F28B82]/40'
                : mutedAiCount > 0
                ? 'bg-[#FDD663]/20 text-[#FDD663] border border-[#FDD663]/40'
                : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
            }`}
            title={areAllAiMuted ? 'Unmute all AI teammates' : 'Mute all AI teammates'}
          >
            {areAllAiMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#81C995]" />}
            <span>
              {areAllAiMuted
                ? 'Unmute AI'
                : mutedAiCount > 0
                ? `AI (${totalAiCount - mutedAiCount}/${totalAiCount})`
                : 'Mute AI'}
            </span>
          </button>
        )}

        {/* Live On-Screen & Downloadable Call Transcript */}
        <button
          type="button"
          onClick={() => onToggleSideTab('transcript')}
          className={`hidden sm:flex h-11 px-3.5 rounded-full text-xs font-medium items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
            activeSideTab === 'transcript'
              ? 'bg-[#8AB4F8] text-[#131314] font-semibold'
              : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
          }`}
          title={
            activeSideTab === 'transcript'
              ? 'Hide on-screen call transcript'
              : 'Show live downloadable call transcript on screen'
          }
        >
          <FileText
            className={`w-4 h-4 shrink-0 ${
              activeSideTab === 'transcript' ? 'text-[#131314]' : 'text-[#8AB4F8]'
            }`}
          />
          <span>Transcript</span>
        </button>

        {/* Executive Conclave Minutes */}
        <button
          type="button"
          disabled={!hasMessages || isGeneratingMinutes}
          onClick={onGenerateMinutes}
          className="hidden xl:flex h-11 px-3.5 rounded-full bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10 text-xs font-medium items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
          title="Generate structured Conclave meeting minutes & action items"
        >
          <FileCheck2 className="w-4 h-4 text-[#8AB4F8]" />
          <span>{isGeneratingMinutes ? 'Writing...' : 'Minutes'}</span>
        </button>

        {/* Red Google Meet Leave / Return to Conclave Lobby Capsule */}
        <button
          type="button"
          onClick={onEndMeeting}
          className="h-11 px-5 rounded-full bg-[#EA4335] hover:bg-[#d93025] text-white font-semibold text-xs flex items-center gap-2 transition-colors shadow-md cursor-pointer whitespace-nowrap ml-1"
          title="End call and return to Conclave Green-Room Lobby"
        >
          <PhoneOff className="w-4 h-4" />
          <span className="hidden sm:inline">Leave</span>
        </button>
      </div>

      {/* Right Zone: Layout Switcher & Unified Side Drawer Tabs */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {/* Stage Layout Toggle */}
        <div className="hidden sm:flex items-center bg-[#202124] p-1 rounded-full border border-white/[0.08] mr-1">
          <button
            type="button"
            onClick={() => onChangeViewMode('gallery')}
            className={`p-2 rounded-full transition-colors cursor-pointer ${
              viewMode === 'gallery' ? 'bg-[#8AB4F8]/20 text-[#8AB4F8]' : 'text-[#9AA0A6] hover:text-white'
            }`}
            title="Tiled Gallery Grid"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('speaker')}
            className={`p-2 rounded-full transition-colors cursor-pointer ${
              viewMode === 'speaker' ? 'bg-[#8AB4F8]/20 text-[#8AB4F8]' : 'text-[#9AA0A6] hover:text-white'
            }`}
            title="Active Speaker Spotlight"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeViewMode('presenting')}
            className={`p-2 rounded-full transition-colors cursor-pointer ${
              viewMode === 'presenting' ? 'bg-[#8AB4F8]/20 text-[#8AB4F8]' : 'text-[#9AA0A6] hover:text-white'
            }`}
            title="Presentation Stage"
          >
            <MonitorUp className="w-4 h-4" />
          </button>
        </div>

        {/* People / Conclave Roster Tab */}
        <button
          type="button"
          onClick={() => onToggleSideTab('people')}
          className={`relative p-2.5 rounded-full transition-colors cursor-pointer ${
            activeSideTab === 'people'
              ? 'bg-[#8AB4F8]/20 text-[#8AB4F8]'
              : 'text-[#E8EAED] hover:bg-white/[0.08]'
          }`}
          title="People & Conclave Roster"
        >
          <Users className="w-5 h-5" />
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#282A2C] border border-white/15 text-[10px] font-mono tabular-nums text-[#E8EAED] flex items-center justify-center">
            {totalAiCount + 1}
          </span>
        </button>

        {/* Live Call Transcript Drawer Tab */}
        <button
          type="button"
          onClick={() => onToggleSideTab('transcript')}
          className={`relative p-2.5 rounded-full transition-colors cursor-pointer ${
            activeSideTab === 'transcript'
              ? 'bg-[#8AB4F8]/20 text-[#8AB4F8]'
              : 'text-[#E8EAED] hover:bg-white/[0.08]'
          }`}
          title="Live on-screen & downloadable call transcript"
        >
          <FileText className="w-5 h-5" />
          {transcriptTurnCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#282A2C] border border-white/15 text-[10px] font-mono tabular-nums text-[#8AB4F8] flex items-center justify-center">
              {transcriptTurnCount}
            </span>
          )}
        </button>

        {/* In-Call Chat Tab */}
        <button
          type="button"
          onClick={() => onToggleSideTab('chat')}
          className={`relative p-2.5 rounded-full transition-colors cursor-pointer ${
            activeSideTab === 'chat'
              ? 'bg-[#8AB4F8]/20 text-[#8AB4F8]'
              : 'text-[#E8EAED] hover:bg-white/[0.08]'
          }`}
          title="In-call messages"
        >
          <MessageSquare className="w-5 h-5" />
          {unreadChatCount > 0 && activeSideTab !== 'chat' && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#8AB4F8]" />
          )}
        </button>

        {/* Shared Materials Tab */}
        <button
          type="button"
          onClick={() => onToggleSideTab('materials')}
          className={`relative p-2.5 rounded-full transition-colors cursor-pointer ${
            activeSideTab === 'materials'
              ? 'bg-[#8AB4F8]/20 text-[#8AB4F8]'
              : 'text-[#E8EAED] hover:bg-white/[0.08]'
          }`}
          title="Shared documents & files"
        >
          <FolderOpen className="w-5 h-5" />
          {filesCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#8AB4F8] text-[#131314] text-[10px] font-mono tabular-nums font-semibold flex items-center justify-center">
              {filesCount}
            </span>
          )}
        </button>

        {/* Host Controls & AI Settings Tab */}
        <button
          type="button"
          onClick={() => onToggleSideTab('controls')}
          className={`p-2.5 rounded-full transition-colors cursor-pointer ${
            activeSideTab === 'controls'
              ? 'bg-[#8AB4F8]/20 text-[#8AB4F8]'
              : 'text-[#E8EAED] hover:bg-white/[0.08]'
          }`}
          title="Host controls, flow & voice settings"
        >
          <Sliders className="w-5 h-5" />
        </button>
      </div>
    </footer>
  );
};

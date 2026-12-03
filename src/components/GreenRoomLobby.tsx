import React from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Sparkles,
  Users,
  Plus,
  Upload,
  Clock,
  Loader2,
  X,
  ArrowRight,
  Volume2,
  Camera,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import { Agent, GeneratedFile } from '../types';
import { UserVideoTile } from './UserVideoTile';
import { getUniqueAvatarForAgent, getAgentMonogramProfile } from '../utils/avatars';

interface GreenRoomLobbyProps {
  subject: string;
  onChangeSubject: (val: string) => void;
  desiredOutcome: string;
  onChangeDesiredOutcome: (val: string) => void;
  durationMinutes: number;
  onChangeDurationMinutes: (mins: number) => void;
  hostName: string;
  onChangeHostName: (name: string) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  isCameraOn: boolean;
  onToggleCamera: () => void;
  userAudioLevel: number;
  speechEngine: 'cloud' | 'browser';
  onToggleSpeechEngine: () => void;
  activeAgents: Agent[];
  availableAgents: Agent[];
  onAddAgentToCall: (agent: Agent) => void;
  onRemoveAgentFromCall: (agentId: string) => void;
  onOpenCreateSpecialist: () => void;
  onSmartStaffSubject: () => Promise<void>;
  isStaffing: boolean;
  staffingSummary: string | null;
  generatingPortraitIds: Record<string, boolean>;
  onGeneratePortrait: (agent: Agent) => Promise<void>;
  files: GeneratedFile[];
  onTriggerFileUpload: () => void;
  isUploadingFiles: boolean;
  uploadProgressText: string;
  apiAlertMessage: string | null;
  onDismissAlert: () => void;
  hasOngoingSession: boolean;
  onResumeSession: () => void;
  onJoinConclave: () => void;
}

const SUBJECT_PRESETS = [
  {
    label: 'EU Cloud & ARR Expansion',
    subject: 'European Sovereign Cloud Rollout & Q4 Enterprise ARR Acceleration',
    outcome:
      'Align on the 6-week Frankfurt architecture plan, vendor SLA consolidation, and go/no-go commercial milestones.',
  },
  {
    label: 'AI Tier Pricing & Margin',
    subject: 'Usage-Based Enterprise AI Packaging, Gross Margin Floor & Sales Rollout',
    outcome:
      'Decide between seat-plus-consumption vs. committed tier pricing while protecting a 72% gross margin target.',
  },
  {
    label: 'Clinical Health Launch',
    subject: 'Hospital System Diagnostic Platform Launch, HIPAA/FDA Readiness & Field Ramp',
    outcome:
      'Establish clinical compliance sign-off criteria, pilot hospital onboarding capacity, and 90-day launch plan.',
  },
];

const DURATION_OPTIONS = [15, 30, 45, 60];

export const GreenRoomLobby: React.FC<GreenRoomLobbyProps> = ({
  subject,
  onChangeSubject,
  desiredOutcome,
  onChangeDesiredOutcome,
  durationMinutes,
  onChangeDurationMinutes,
  hostName,
  onChangeHostName,
  isMuted,
  onToggleMute,
  isCameraOn,
  onToggleCamera,
  userAudioLevel,
  speechEngine,
  onToggleSpeechEngine,
  activeAgents,
  availableAgents,
  onAddAgentToCall,
  onRemoveAgentFromCall,
  onOpenCreateSpecialist,
  onSmartStaffSubject,
  isStaffing,
  staffingSummary,
  generatingPortraitIds,
  onGeneratePortrait,
  files,
  onTriggerFileUpload,
  isUploadingFiles,
  uploadProgressText,
  apiAlertMessage,
  onDismissAlert,
  hasOngoingSession,
  onResumeSession,
  onJoinConclave,
}) => {
  const standbyAgents = availableAgents.filter(
    (a) => !activeAgents.some((active) => active.id === a.id)
  );

  return (
    <div className="min-h-screen w-screen bg-[#131314] text-[#F1F3F4] font-sans flex flex-col overflow-x-hidden">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="h-14 px-6 border-b border-white/[0.06] bg-[#131314] flex items-center justify-between gap-8 shrink-0">
        <div className="text-lg font-semibold tracking-tight text-[#F1F3F4] whitespace-nowrap shrink-0 font-display">
          Conclave
        </div>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#9AA0A6]">
          <button
            type="button"
            onClick={onOpenCreateSpecialist}
            className="hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            New Specialist
          </button>
          <button
            type="button"
            onClick={onTriggerFileUpload}
            className="hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Shared Materials{files.length > 0 ? ` (${files.length})` : ''}
          </button>
          <button
            type="button"
            onClick={onSmartStaffSubject}
            disabled={isStaffing || !subject.trim()}
            className="hover:text-[#F1F3F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            Match Roster ({availableAgents.length})
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {hasOngoingSession ? (
            <button
              type="button"
              onClick={onResumeSession}
              className="px-4 py-2 rounded-lg bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Return to Active Call
            </button>
          ) : (
            <button
              type="button"
              onClick={onJoinConclave}
              disabled={!subject.trim() || isStaffing}
              className="px-4 py-2 rounded-lg bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Join Conclave
            </button>
          )}
        </div>
      </header>

      {/* Main 1440px Balanced Two-Column Green-Room Stage */}
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-5 sm:px-8 py-6 lg:py-8 flex flex-col justify-center">
        {(apiAlertMessage || isUploadingFiles) && (
          <div className="mb-5 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#282A2C] border border-white/12 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              {isUploadingFiles ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#8AB4F8] shrink-0" />
                  <span className="text-[#E8EAED] truncate">{uploadProgressText}</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-[#FDD663] shrink-0" />
                  <span className="text-[#E8EAED]">{apiAlertMessage}</span>
                </>
              )}
            </div>
            {apiAlertMessage && (
              <button
                type="button"
                onClick={onDismissAlert}
                className="p-1 text-[#9AA0A6] hover:text-white rounded cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
          {/* Left Column (5 cols): Authentic Google Meet Camera & Audio Self-Check */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl bg-[#1E1F20] border border-white/[0.08] p-5 sm:p-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-[#9AA0A6]">
                <span>Camera & microphone check</span>
                <span className="font-mono tabular-nums">
                  {isCameraOn ? 'HD 16:9 Live' : 'Camera Off'} · {isMuted ? 'Mic Muted' : 'Mic Live'}
                </span>
              </div>

              <div className="w-full aspect-video">
                <UserVideoTile
                  isMuted={isMuted}
                  isCameraOn={isCameraOn}
                  isHandRaised={false}
                  isUserSpeaking={!isMuted && userAudioLevel > 0.08}
                  audioLevel={userAudioLevel}
                  userName={hostName || 'You'}
                  onToggleMute={onToggleMute}
                />
              </div>

              {/* Self-Check Hardware Controls */}
              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className={`h-11 px-4 rounded-full text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    isMuted
                      ? 'bg-[#EA4335] hover:bg-[#d93025] text-white'
                      : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
                  }`}
                >
                  {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#81C995]" />}
                  <span>{isMuted ? 'Mic Off' : 'Mic On'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleCamera}
                  className={`h-11 px-4 rounded-full text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                    !isCameraOn
                      ? 'bg-[#EA4335]/90 hover:bg-[#EA4335] text-white'
                      : 'bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10'
                  }`}
                >
                  {isCameraOn ? <Video className="w-4 h-4 text-[#81C995]" /> : <VideoOff className="w-4 h-4" />}
                  <span>{isCameraOn ? 'Camera On' : 'Camera Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSpeechEngine}
                  className="h-11 px-3.5 rounded-full bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  title="Switch between Gemini 3.8 Neural Voices and Browser Speech"
                >
                  <Volume2 className="w-4 h-4 text-[#8AB4F8]" />
                  <span>{speechEngine === 'cloud' ? 'Neural Voice' : 'Browser Voice'}</span>
                </button>
              </div>
            </div>

            {/* Host Identity & Pre-Call Briefing Materials */}
            <div className="pt-5 mt-5 border-t border-white/[0.08] space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#9AA0A6] mb-1.5">
                    Your Name in Conclave
                  </label>
                  <input
                    type="text"
                    value={hostName}
                    onChange={(e) => onChangeHostName(e.target.value)}
                    placeholder="Your first name"
                    className="w-full px-3.5 py-2 rounded-xl bg-[#131314] border border-white/10 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#9AA0A6] mb-1.5">
                    Briefing Deck or Docs
                  </label>
                  <button
                    type="button"
                    onClick={onTriggerFileUpload}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#131314] hover:bg-[#282A2C] border border-white/10 text-xs text-[#E8EAED] flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#8AB4F8]" />
                    <span>
                      {files.length > 0 ? `${files.length} file${files.length > 1 ? 's' : ''} attached` : 'Attach Pitch / Docs'}
                    </span>
                  </button>
                </div>
              </div>

              {files.length > 0 && (
                <div className="flex items-center gap-2 text-[11px] text-[#9AA0A6] truncate">
                  <FileText className="w-3.5 h-3.5 text-[#8AB4F8] shrink-0" />
                  <span className="truncate">
                    Ready on stage: {files.map((f) => f.name).join(' · ')}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column (7 cols): Established Meeting Subject, Duration & Smart Conclave Team */}
          <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl bg-[#1E1F20] border border-white/[0.08] p-6 sm:p-7 space-y-6">
            <div className="space-y-5">
              {/* Heading & Duration Selector */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1
                    className="text-xl sm:text-2xl font-semibold text-[#F1F3F4] font-display tracking-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    Ready to join Conclave?
                  </h1>
                  <p className="text-xs text-[#9AA0A6] mt-1">
                    Set your meeting subject — Conclave staffs the right colleagues and creates domain specialists automatically.
                  </p>
                </div>

                {/* Default 30-Minute Meeting Duration Control */}
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#131314] border border-white/[0.08] self-start shrink-0">
                  <Clock className="w-3.5 h-3.5 text-[#8AB4F8] ml-2 mr-1 shrink-0" />
                  {DURATION_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => onChangeDurationMinutes(mins)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-mono tabular-nums font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        durationMinutes === mins
                          ? 'bg-[#8AB4F8] text-[#131314] font-semibold'
                          : 'text-[#9AA0A6] hover:text-[#F1F3F4]'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Established Subject Input + Preset Starters */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-[#E8EAED]">
                    Established Meeting Subject
                  </label>
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {SUBJECT_PRESETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          onChangeSubject(preset.subject);
                          onChangeDesiredOutcome(preset.outcome);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#131314] hover:bg-[#282A2C] text-[11px] text-[#9AA0A6] hover:text-[#E8EAED] border border-white/[0.07] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  type="text"
                  value={subject}
                  onChange={(e) => onChangeSubject(e.target.value)}
                  placeholder="e.g., Q4 Enterprise AI Launch, Pricing Architecture & Regional Rollout"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#131314] border border-white/12 focus:border-[#8AB4F8] text-sm text-[#F1F3F4] placeholder-[#5F6368] focus:outline-none"
                />
              </div>

              {/* Opening Pitch / Desired Outcome */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#E8EAED]">
                  Opening Pitch & Desired Outcome <span className="text-[#9AA0A6] font-normal">(Optional — guides initial alignment)</span>
                </label>
                <textarea
                  rows={2}
                  value={desiredOutcome}
                  onChange={(e) => onChangeDesiredOutcome(e.target.value)}
                  placeholder="Share a quick opening pitch or the concrete decision you want reached before the 30-minute clock ends..."
                  className="w-full px-4 py-2.5 rounded-xl bg-[#131314] border border-white/12 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] placeholder-[#5F6368] leading-relaxed resize-none focus:outline-none"
                />
              </div>

              {/* Assembled Conclave Team Preview */}
              <div className="pt-4 border-t border-white/[0.08] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <Users className="w-4 h-4 text-[#8AB4F8]" />
                    <span className="font-medium text-[#F1F3F4]">
                      Conclave Lineup ({activeAgents.length} AI teammates + You)
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isStaffing || !subject.trim()}
                      onClick={onSmartStaffSubject}
                      className="px-3 py-1.5 rounded-lg bg-[#8AB4F8]/15 hover:bg-[#8AB4F8]/25 text-[#8AB4F8] border border-[#8AB4F8]/30 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                    >
                      {isStaffing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Staffing Conclave...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Assemble Team for Subject</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={onOpenCreateSpecialist}
                      className="px-3 py-1.5 rounded-lg bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10 text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Custom</span>
                    </button>
                  </div>
                </div>

                {staffingSummary && (
                  <p className="text-xs text-[#9AA0A6] leading-relaxed">
                    Purpose: <span className="text-[#E8EAED]">{staffingSummary}</span>
                  </p>
                )}

                {/* 16:9 Lifelike Webcam Preview Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {activeAgents.map((agent) => {
                    const avatar = getUniqueAvatarForAgent(agent, availableAgents);
                    const monogram = getAgentMonogramProfile(agent);
                    const isGenerating = Boolean(generatingPortraitIds[agent.id]);

                    return (
                      <div
                        key={agent.id}
                        className="group relative aspect-video rounded-xl overflow-hidden bg-[#131314] border border-white/[0.08]"
                      >
                        {avatar ? (
                          <img
                            src={avatar}
                            alt={`${agent.name} — ${agent.role}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-[center_20%]"
                          />
                        ) : (
                          <div
                            className={`w-full h-full flex flex-col items-center justify-center bg-gradient-to-br ${monogram.gradientClass}`}
                          >
                            <span className="text-sm font-semibold text-white">
                              {monogram.initials}
                            </span>
                            {isGenerating ? (
                              <span className="mt-1 text-[10px] text-[#8AB4F8] flex items-center gap-1">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                HD Camera...
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onGeneratePortrait(agent)}
                                className="mt-1 px-2 py-0.5 rounded bg-black/50 hover:bg-black/75 text-[10px] text-[#E8EAED] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <Camera className="w-2.5 h-2.5 text-[#8AB4F8]" />
                                <span>HD Cam</span>
                              </button>
                            )}
                          </div>
                        )}

                        <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none" />

                        <button
                          type="button"
                          onClick={() => onRemoveAgentFromCall(agent.id)}
                          className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/60 text-[#9AA0A6] hover:text-[#F28B82] opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          title={`Move ${agent.name} to standby`}
                        >
                          <X className="w-3 h-3" />
                        </button>

                        <div
                          className="absolute bottom-2 left-2.5 right-2.5 pointer-events-none"
                          title={`${agent.name} - ${agent.role}`}
                        >
                          <div className="text-[11px] text-[#F1F3F4] truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                            <span className="font-medium">{agent.name}</span>
                            {agent.role && (
                              <span className="text-[#D2D6DC] font-normal">
                                {' - '}
                                {agent.role}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Standby Colleagues Available to Auto-Join or Add */}
                {standbyAgents.length > 0 && (
                  <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-[#9AA0A6] mr-1">
                      Standby (auto-joins if needed):
                    </span>
                    {standbyAgents.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onAddAgentToCall(st)}
                        className="px-2.5 py-1 rounded-lg bg-[#131314] hover:bg-[#282A2C] text-[11px] text-[#E8EAED] border border-white/[0.07] transition-colors cursor-pointer whitespace-nowrap"
                        title={`Add ${st.name} (${st.role}) to starting call`}
                      >
                        + {st.name.split(' ')[0]} · {st.role}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Primary Join Conclave Action Bar */}
            <div className="pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#9AA0A6]">
                Starts with quick greetings & purpose alignment · <span className="font-mono tabular-nums text-[#E8EAED]">{durationMinutes}:00</span> session clock
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {hasOngoingSession && (
                  <button
                    type="button"
                    onClick={onResumeSession}
                    className="px-4 py-2.5 rounded-full bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Resume Current Call
                  </button>
                )}

                <button
                  type="button"
                  disabled={!subject.trim() || isStaffing}
                  onClick={onJoinConclave}
                  className="px-6 py-2.5 rounded-full bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-lg cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <span>Join Conclave</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

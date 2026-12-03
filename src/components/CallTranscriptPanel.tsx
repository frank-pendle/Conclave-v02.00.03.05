import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Download,
  Copy,
  Check,
  Search,
  X,
  ArrowDown,
  MonitorUp,
  ExternalLink,
  FileText,
  Mic,
} from 'lucide-react';
import { Agent, GeneratedFile, Message } from '../types';
import { stripTtsAnnotationsForDisplay } from '../utils/speech';

export interface CallTranscriptPanelProps {
  subject: string;
  desiredOutcome?: string;
  hostName: string;
  messages: Message[];
  activeAgents: Agent[];
  availableAgents: Agent[];
  files?: GeneratedFile[];
  whiteboardContent?: string;
  liveTranscript?: string;
  speakingAgentId?: string | null;
  onOpenAttachedAsset?: (assetId: string) => void;
}

function formatClockTimestamp(dateInput: Date | string | number): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function resolveSpeakerDisplay(
  msg: Message,
  hostName: string,
  availableAgents: Agent[]
): { name: string; persona: string; fullLabel: string } {
  if (msg.agentId === 'user') {
    const cleanHost = (msg.agentName && msg.agentName !== 'You' ? msg.agentName : hostName) || 'Host';
    return {
      name: cleanHost,
      persona: 'Host',
      fullLabel: `${cleanHost} - Host`,
    };
  }

  if (msg.agentId === 'system') {
    return {
      name: 'Conclave Session',
      persona: 'Note',
      fullLabel: 'Conclave Session',
    };
  }

  const matchedAgent =
    availableAgents.find((a) => a.id === msg.agentId) ||
    availableAgents.find((a) => a.name.toLowerCase() === (msg.agentName || '').toLowerCase());

  const name = matchedAgent?.name || msg.agentName || 'Teammate';
  const persona = matchedAgent?.role || '';
  return {
    name,
    persona,
    fullLabel: persona ? `${name} - ${persona}` : name,
  };
}

export function buildCallTranscriptText(params: {
  format: 'txt' | 'md';
  subject: string;
  desiredOutcome?: string;
  hostName: string;
  messages: Message[];
  activeAgents: Agent[];
  availableAgents: Agent[];
  files?: GeneratedFile[];
  whiteboardContent?: string;
}): string {
  const {
    format,
    subject,
    desiredOutcome,
    hostName,
    messages,
    activeAgents,
    availableAgents,
    files = [],
    whiteboardContent = '',
  } = params;

  const exportedAt = new Date().toLocaleString();
  const participantLines = [
    `${hostName || 'You'} - Host`,
    ...activeAgents.map((a) => (a.role ? `${a.name} - ${a.role}` : a.name)),
  ];

  const spokenTurns = messages.filter((m) => m.agentId !== 'system' && m.text.trim().length > 0);

  if (format === 'md') {
    const header = [
      `# Conclave Call Transcript`,
      ``,
      `- **Subject:** ${subject || 'General Discussion'}`,
      ...(desiredOutcome?.trim() ? [`- **Desired Outcome:** ${desiredOutcome.trim()}`] : []),
      `- **Exported:** ${exportedAt}`,
      `- **Participants:** ${participantLines.join(' · ')}`,
      `- **Spoken Turns:** ${spokenTurns.length}`,
      ``,
      `---`,
      ``,
      `## Chronological Call Transcript`,
      ``,
    ];

    const body =
      messages.length === 0
        ? [`_No spoken turns recorded yet._`]
        : messages.map((m) => {
            const ts = formatClockTimestamp(m.timestamp);
            const cleanText = stripTtsAnnotationsForDisplay(m.text).trim();
            if (m.agentId === 'system') {
              return `> **[${ts}] Session Note:** ${cleanText}\n`;
            }
            const speaker = resolveSpeakerDisplay(m, hostName, availableAgents);
            const assetLine = m.attachedAssetTitle
              ? `\n  _Shared on stage: ${m.attachedAssetTitle}_`
              : '';
            return `**[${ts}] ${speaker.fullLabel}**\n${cleanText}${assetLine}\n`;
          });

    const extras: string[] = [];
    if (files.length > 0) {
      extras.push(
        `---`,
        ``,
        `## Shared Materials & Stage Assets`,
        ``,
        ...files.map((f) => `- **${f.name}** (${f.createdBy})`)
      );
    }
    if (whiteboardContent.trim()) {
      extras.push(
        ``,
        `---`,
        ``,
        `## Shared Whiteboard Snapshot`,
        ``,
        whiteboardContent.trim()
      );
    }

    return [...header, ...body, ...extras].join('\n');
  }

  // Plain-text (.txt) transcript
  const divider = '========================================================================';
  const subDivider = '------------------------------------------------------------------------';
  const lines: string[] = [
    `CONCLAVE CALL TRANSCRIPT`,
    divider,
    `Subject:         ${subject || 'General Discussion'}`,
    ...(desiredOutcome?.trim() ? [`Desired Outcome: ${desiredOutcome.trim()}`] : []),
    `Exported:        ${exportedAt}`,
    `Spoken Turns:    ${spokenTurns.length}`,
    `Participants:    ${participantLines.join(', ')}`,
    divider,
    ``,
  ];

  if (messages.length === 0) {
    lines.push('No spoken turns recorded yet.');
  } else {
    for (const m of messages) {
      const ts = formatClockTimestamp(m.timestamp);
      const cleanText = stripTtsAnnotationsForDisplay(m.text).trim();
      if (m.agentId === 'system') {
        lines.push(`[${ts}] --- ${cleanText} ---`, ``);
        continue;
      }
      const speaker = resolveSpeakerDisplay(m, hostName, availableAgents);
      lines.push(`[${ts}] ${speaker.fullLabel}:`);
      lines.push(cleanText);
      if (m.attachedAssetTitle) {
        lines.push(`  [Shared on stage: ${m.attachedAssetTitle}]`);
      }
      lines.push(``);
    }
  }

  if (files.length > 0) {
    lines.push(subDivider, `SHARED MATERIALS & STAGE ASSETS:`, ...files.map((f) => `- ${f.name} (${f.createdBy})`), ``);
  }

  if (whiteboardContent.trim()) {
    lines.push(subDivider, `SHARED WHITEBOARD SNAPSHOT:`, whiteboardContent.trim(), ``);
  }

  return lines.join('\n');
}

export function triggerTranscriptDownload(
  format: 'txt' | 'md',
  params: Omit<Parameters<typeof buildCallTranscriptText>[0], 'format'>
): void {
  const content = buildCallTranscriptText({ ...params, format });
  const mime = format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
  const safeSubject = (params.subject || 'session')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `Conclave_Transcript_${safeSubject || 'call'}_${dateStamp}.${format}`;

  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const CallTranscriptPanel: React.FC<CallTranscriptPanelProps> = ({
  subject,
  desiredOutcome,
  hostName,
  messages,
  activeAgents,
  availableAgents,
  files = [],
  whiteboardContent = '',
  liveTranscript = '',
  speakingAgentId,
  onOpenAttachedAsset,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState<string>('all');
  const [includeSystemNotes, setIncludeSystemNotes] = useState<boolean>(false);
  const [copied, setCopied] = useState(false);
  const [isAutoScrollPinned, setIsAutoScrollPinned] = useState(true);
  const [hasUnseenBelow, setHasUnseenBelow] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef<number>(messages.length);

  // Build unique speaker options present in the call or transcript
  const speakerOptions = useMemo(() => {
    const map = new Map<string, string>();
    map.set('user', `${hostName || 'You'} - Host`);
    for (const ag of activeAgents) {
      map.set(ag.id, ag.role ? `${ag.name} - ${ag.role}` : ag.name);
    }
    for (const m of messages) {
      if (m.agentId !== 'system' && m.agentId !== 'user' && !map.has(String(m.agentId))) {
        const sp = resolveSpeakerDisplay(m, hostName, availableAgents);
        map.set(String(m.agentId), sp.fullLabel);
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [activeAgents, availableAgents, hostName, messages]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return messages.filter((m) => {
      if (m.agentId === 'system' && !includeSystemNotes) return false;
      if (speakerFilter !== 'all' && String(m.agentId) !== speakerFilter) return false;
      const clean = stripTtsAnnotationsForDisplay(m.text);
      if (!clean.trim() && !m.isStreaming) return false;
      if (!q) return true;
      const sp = resolveSpeakerDisplay(m, hostName, availableAgents);
      return (
        clean.toLowerCase().includes(q) ||
        sp.fullLabel.toLowerCase().includes(q) ||
        (m.attachedAssetTitle || '').toLowerCase().includes(q)
      );
    });
  }, [messages, includeSystemNotes, speakerFilter, searchQuery, hostName, availableAgents]);

  const spokenTurnCount = useMemo(
    () => messages.filter((m) => m.agentId !== 'system' && stripTtsAnnotationsForDisplay(m.text).trim().length > 0).length,
    [messages]
  );

  const totalWords = useMemo(() => {
    return messages
      .filter((m) => m.agentId !== 'system')
      .reduce((acc, m) => {
        const clean = stripTtsAnnotationsForDisplay(m.text).trim();
        if (!clean) return acc;
        return acc + clean.split(/\s+/).length;
      }, 0);
  }, [messages]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom <= 72;
    setIsAutoScrollPinned(atBottom);
    if (atBottom) {
      setHasUnseenBelow(false);
    }
  };

  useEffect(() => {
    const isFiltering = Boolean(searchQuery.trim()) || speakerFilter !== 'all';
    if (isFiltering) return;

    if (isAutoScrollPinned) {
      bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
      setHasUnseenBelow(false);
    } else if (messages.length > prevMsgCountRef.current) {
      setHasUnseenBelow(true);
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, liveTranscript, isAutoScrollPinned, searchQuery, speakerFilter]);

  const jumpToLatest = () => {
    setIsAutoScrollPinned(true);
    setHasUnseenBelow(false);
    bottomAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleCopyTranscript = async () => {
    try {
      const content = buildCallTranscriptText({
        format: 'txt',
        subject,
        desiredOutcome,
        hostName,
        messages,
        activeAgents,
        availableAgents,
        files,
        whiteboardContent,
      });
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('Clipboard copy failed:', err);
    }
  };

  const handleDownload = (format: 'txt' | 'md') => {
    triggerTranscriptDownload(format, {
      subject,
      desiredOutcome,
      hostName,
      messages,
      activeAgents,
      availableAgents,
      files,
      whiteboardContent,
    });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#1E1F20]">
      {/* Download & Summary Action Strip */}
      <div className="px-4 py-3 border-b border-white/[0.08] space-y-2.5 shrink-0 bg-[#1A1B1C]">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#9AA0A6]">
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            <span className="font-mono tabular-nums text-[#E8EAED] font-medium">
              {spokenTurnCount}
            </span>
            <span>{spokenTurnCount === 1 ? 'turn' : 'turns'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#E8EAED] font-medium">
              {totalWords.toLocaleString()}
            </span>
            <span>words</span>
          </div>

          <button
            type="button"
            onClick={() => setIncludeSystemNotes((v) => !v)}
            className={`text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
              includeSystemNotes ? 'text-[#8AB4F8] font-medium' : 'text-[#9AA0A6] hover:text-[#E8EAED]'
            }`}
            title="Show or hide session join/stage notes in transcript view"
          >
            {includeSystemNotes ? 'Hide notes' : 'Show notes'}
          </button>
        </div>

        {/* Primary Download & Copy Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={messages.length === 0}
            onClick={() => handleDownload('txt')}
            className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            title="Download full timestamped call transcript as a plain text (.txt) file"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Download .txt</span>
          </button>

          <button
            type="button"
            disabled={messages.length === 0}
            onClick={() => handleDownload('md')}
            className="py-1.5 px-2.5 rounded-lg bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            title="Download structured Markdown (.md) transcript with participants & stage assets"
          >
            <FileText className="w-3.5 h-3.5 text-[#8AB4F8] shrink-0" />
            <span>.md</span>
          </button>

          <button
            type="button"
            disabled={messages.length === 0}
            onClick={handleCopyTranscript}
            className="py-1.5 px-2.5 rounded-lg bg-[#282A2C] hover:bg-[#37393B] text-[#E8EAED] border border-white/10 text-xs font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
            title="Copy full call transcript to clipboard"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#81C995] shrink-0" />
                <span className="text-[#81C995]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#9AA0A6] shrink-0" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>

        {/* Search & Speaker Reference Filter */}
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-[#9AA0A6] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search transcript..."
              className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-[#131314] border border-white/10 focus:border-[#8AB4F8] text-xs text-[#F1F3F4] placeholder-[#9AA0A6] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9AA0A6] hover:text-white cursor-pointer"
                title="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <select
            value={speakerFilter}
            onChange={(e) => setSpeakerFilter(e.target.value)}
            className="max-w-[138px] px-2 py-1.5 rounded-lg bg-[#131314] border border-white/10 focus:border-[#8AB4F8] text-xs text-[#E8EAED] focus:outline-none truncate cursor-pointer"
            title="Filter transcript by participant"
          >
            <option value="all">All speakers</option>
            {speakerOptions.map((sp) => (
              <option key={sp.id} value={sp.id}>
                {sp.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Scrollable Live Reference Transcript Feed */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-y-auto px-4 py-3 divide-y divide-white/[0.06]"
      >
        {filteredMessages.length === 0 && !liveTranscript ? (
          <div className="py-12 px-3 text-center">
            <FileText className="w-7 h-7 text-[#5F6368] mx-auto mb-2.5" />
            <p className="text-xs font-medium text-[#E8EAED] mb-1">
              {messages.length === 0
                ? 'Live call transcript will appear here'
                : 'No transcript lines match your filter'}
            </p>
            <p className="text-[11px] text-[#9AA0A6] leading-relaxed">
              {messages.length === 0
                ? 'Every spoken turn from you and your Conclave teammates is recorded with timestamps so you can scroll back or download it anytime.'
                : 'Try clearing the search query or switching back to All speakers.'}
            </p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const cleanText = stripTtsAnnotationsForDisplay(msg.text);
            const timestampStr = formatClockTimestamp(msg.timestamp);

            if (msg.agentId === 'system') {
              return (
                <div key={msg.id} className="py-2.5 text-[11px] text-[#9AA0A6] leading-relaxed">
                  <span className="font-mono tabular-nums text-[#8AB4F8]/80 mr-2">
                    {timestampStr}
                  </span>
                  <span>{cleanText}</span>
                </div>
              );
            }

            const speaker = resolveSpeakerDisplay(msg, hostName, availableAgents);
            const isHost = msg.agentId === 'user';
            const isSpeakingNow = speakingAgentId === msg.agentId;

            return (
              <article
                key={msg.id}
                className={`py-3 first:pt-1 transition-colors ${
                  isSpeakingNow ? 'bg-[#8AB4F8]/[0.05] -mx-2 px-2 rounded-lg' : ''
                }`}
              >
                {/* Unboxed Speaker Name - Persona & Monospace Timestamp */}
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <div className="min-w-0 truncate text-xs" title={speaker.fullLabel}>
                    <span
                      className={`font-semibold ${
                        isHost ? 'text-[#8AB4F8]' : 'text-[#F1F3F4]'
                      }`}
                    >
                      {speaker.name}
                    </span>
                    {speaker.persona && (
                      <span className="text-[#9AA0A6] font-normal">
                        {' - '}
                        {speaker.persona}
                      </span>
                    )}
                  </div>

                  <span className="text-[10px] font-mono tabular-nums text-[#9AA0A6] shrink-0">
                    {timestampStr}
                  </span>
                </div>

                {/* Spoken Transcript Body */}
                <div className="text-xs text-[#E8EAED] leading-relaxed whitespace-pre-wrap break-words">
                  {cleanText}
                  {msg.isStreaming && (
                    <span className="inline-block w-1.5 h-3.5 ml-1 align-middle bg-[#8AB4F8] animate-pulse" />
                  )}
                </div>

                {/* Linked Stage Asset Reference */}
                {msg.attachedAssetId && msg.attachedAssetTitle && onOpenAttachedAsset && (
                  <div className="mt-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenAttachedAsset(msg.attachedAssetId!)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#8AB4F8] hover:underline cursor-pointer"
                    >
                      <MonitorUp className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[260px]">
                        Open on stage: {msg.attachedAssetTitle}
                      </span>
                    </button>
                  </div>
                )}

                {/* Grounding Citations */}
                {msg.groundingUrls && msg.groundingUrls.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    {msg.groundingUrls.map((u, i) => (
                      <a
                        key={i}
                        href={u.uri}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#8AB4F8] hover:underline truncate max-w-[240px]"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{u.title || u.uri}</span>
                      </a>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}

        {/* Live Interim Human Microphone Dictation */}
        {liveTranscript && speakerFilter === 'all' && !searchQuery.trim() && (
          <div className="py-3">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="text-xs">
                <span className="font-semibold text-[#8AB4F8]">{hostName || 'You'}</span>
                <span className="text-[#9AA0A6]">{' - Host'}</span>
              </div>
              <span className="text-[10px] text-[#8AB4F8] flex items-center gap-1">
                <Mic className="w-3 h-3" />
                <span>Speaking live</span>
              </span>
            </div>
            <p className="text-xs text-[#E8EAED]/90 italic leading-relaxed">{liveTranscript}</p>
          </div>
        )}

        <div ref={bottomAnchorRef} />
      </div>

      {/* Scroll-Back Reference Lock Indicator ("Jump to live turn") */}
      {!isAutoScrollPinned && (
        <div className="px-4 py-2 border-t border-white/[0.08] bg-[#161719] flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-[#9AA0A6] truncate">
            {hasUnseenBelow ? 'New turns added below while reading' : 'Auto-scroll paused for reference'}
          </span>
          <button
            type="button"
            onClick={jumpToLatest}
            className="px-2.5 py-1 rounded-lg bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowDown className="w-3 h-3" />
            <span>Jump to live</span>
          </button>
        </div>
      )}
    </div>
  );
};

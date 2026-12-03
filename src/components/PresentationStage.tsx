import React, { useMemo, useState, useEffect } from 'react';
import {
  MonitorUp,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Download,
  Upload,
  PenTool,
  FileText,
  Loader2,
} from 'lucide-react';
import { GeneratedFile } from '../types';

interface PresentationStageProps {
  presentedFile: GeneratedFile | null;
  allFiles: GeneratedFile[];
  whiteboardContent: string;
  onChangeWhiteboard: (val: string) => void;
  onSelectFile: (file: GeneratedFile | null) => void;
  onStopPresenting: () => void;
  onAskTeamAboutStage: (focusedExcerpt: string, title: string) => void;
  onSynthesizeWhiteboard: () => Promise<void>;
  isSynthesizingWhiteboard?: boolean;
  onTriggerUpload: () => void;
  onDownloadFile: (file: GeneratedFile) => void;
}

export const PresentationStage: React.FC<PresentationStageProps> = ({
  presentedFile,
  allFiles,
  whiteboardContent,
  onChangeWhiteboard,
  onSelectFile,
  onStopPresenting,
  onAskTeamAboutStage,
  onSynthesizeWhiteboard,
  isSynthesizingWhiteboard = false,
  onTriggerUpload,
  onDownloadFile,
}) => {
  const [sectionIndex, setSectionIndex] = useState(0);

  useEffect(() => {
    setSectionIndex(0);
  }, [presentedFile?.id]);

  // Split multi-section / slide documents into navigable views if structured with headings or slide markers
  const sections = useMemo(() => {
    if (!presentedFile?.content) return [];
    const raw = presentedFile.content.trim();
    const bySlides = raw.split(/\n(?=---\s*\n|#+\s+(?:Slide|Page|Section)\b|##\s+)/i).map((s) => s.trim()).filter(Boolean);
    if (bySlides.length > 1 && bySlides.length <= 40) {
      return bySlides;
    }
    if (raw.length > 2600) {
      const chunks: string[] = [];
      const paragraphs = raw.split(/\n\n+/);
      let acc = '';
      for (const p of paragraphs) {
        if ((acc + '\n\n' + p).length > 2200 && acc) {
          chunks.push(acc.trim());
          acc = p;
        } else {
          acc = acc ? `${acc}\n\n${p}` : p;
        }
      }
      if (acc.trim()) chunks.push(acc.trim());
      return chunks;
    }
    return [raw];
  }, [presentedFile]);

  const activeSectionText = sections[sectionIndex] || presentedFile?.content || '';

  return (
    <div className="flex flex-col h-full w-full rounded-2xl bg-[#1E1F20] border border-white/[0.1] overflow-hidden shadow-2xl">
      {/* Top Google Meet Presenter Banner */}
      <div className="px-4 py-2.5 bg-[#282A2C] border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#8AB4F8]/15 text-[#8AB4F8] flex items-center justify-center shrink-0">
            {presentedFile ? <MonitorUp className="w-4 h-4" /> : <PenTool className="w-4 h-4" />}
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-medium text-[#9AA0A6] hidden sm:inline whitespace-nowrap">
              Presenting to call:
            </span>
            <select
              value={presentedFile ? presentedFile.id : '__whiteboard__'}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__whiteboard__') {
                  onSelectFile(null);
                } else {
                  const found = allFiles.find((f) => f.id === val);
                  if (found) onSelectFile(found);
                }
              }}
              className="bg-[#1E1F20] border border-white/12 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#F1F3F4] focus:outline-none focus:border-[#8AB4F8] max-w-[220px] sm:max-w-[300px] truncate cursor-pointer"
            >
              <option value="__whiteboard__">Shared Team Whiteboard (Live)</option>
              {allFiles.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (presentedFile) {
                onAskTeamAboutStage(
                  activeSectionText.slice(0, 1800),
                  `${presentedFile.name}${sections.length > 1 ? ` (Section ${sectionIndex + 1}/${sections.length})` : ''}`
                );
              } else {
                onAskTeamAboutStage(whiteboardContent.slice(0, 1800), 'Shared Team Whiteboard');
              }
            }}
            className="px-3 py-1.5 rounded-lg bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Discuss This View</span>
          </button>

          {presentedFile ? (
            <button
              type="button"
              onClick={() => onDownloadFile(presentedFile)}
              className="p-1.5 rounded-lg text-[#9AA0A6] hover:text-[#F1F3F4] hover:bg-white/10 transition-colors cursor-pointer"
              title="Download presented document"
            >
              <Download className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSynthesizingWhiteboard}
              onClick={onSynthesizeWhiteboard}
              className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#E8EAED] border border-white/10 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              title="Auto-capture key takeaways & action items from the live call onto the whiteboard"
            >
              {isSynthesizingWhiteboard ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8AB4F8]" />
              ) : (
                <PenTool className="w-3.5 h-3.5 text-[#8AB4F8]" />
              )}
              <span className="hidden md:inline">Capture Call Notes</span>
            </button>
          )}

          <button
            type="button"
            onClick={onTriggerUpload}
            className="p-1.5 rounded-lg text-[#9AA0A6] hover:text-[#F1F3F4] hover:bg-white/10 transition-colors cursor-pointer"
            title="Upload another document to present"
          >
            <Upload className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onStopPresenting}
            className="px-2.5 py-1.5 rounded-lg bg-[#F28B82]/15 hover:bg-[#F28B82]/25 text-[#F28B82] border border-[#F28B82]/30 text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Stop Presenting</span>
          </button>
        </div>
      </div>

      {/* Main Presented Content Viewport */}
      {presentedFile ? (
        <div className="flex-1 flex flex-col min-h-0 bg-[#161719]">
          <div className="flex-1 overflow-y-auto p-6 sm:p-8">
            <div className="max-w-3xl mx-auto">
              <div className="flex items-center justify-between gap-2 pb-4 mb-5 border-b border-white/[0.08] text-xs text-[#9AA0A6]">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#8AB4F8] shrink-0" />
                  <span className="font-medium text-[#E8EAED] truncate">{presentedFile.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>Shared by {presentedFile.createdBy}</span>
                </div>
                {sections.length > 1 && (
                  <span className="font-mono tabular-nums text-[#8AB4F8] shrink-0">
                    View {sectionIndex + 1} / {sections.length}
                  </span>
                )}
              </div>

              <div className="text-sm sm:text-[15px] text-[#E8EAED] leading-relaxed whitespace-pre-wrap font-sans selection:bg-[#8AB4F8]/30">
                {activeSectionText}
              </div>
            </div>
          </div>

          {sections.length > 1 && (
            <div className="px-5 py-2.5 bg-[#202124] border-t border-white/[0.08] flex items-center justify-between text-xs shrink-0">
              <button
                type="button"
                disabled={sectionIndex === 0}
                onClick={() => setSectionIndex((i) => Math.max(0, i - 1))}
                className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 text-[#E8EAED] flex items-center gap-1 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous Section</span>
              </button>
              <span className="font-mono tabular-nums text-[#9AA0A6]">
                Section {sectionIndex + 1} of {sections.length}
              </span>
              <button
                type="button"
                disabled={sectionIndex >= sections.length - 1}
                onClick={() => setSectionIndex((i) => Math.min(sections.length - 1, i + 1))}
                className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 text-[#E8EAED] flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Next Section</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Interactive Collaborative Team Whiteboard */
        <div className="flex-1 flex flex-col min-h-0 bg-[#161719] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-2 text-xs text-[#9AA0A6]">
            <span>
              Live shared scratchpad — everyone on the call can read and reference what you write here
            </span>
            <span className="font-mono tabular-nums">{whiteboardContent.length} chars</span>
          </div>
          <textarea
            value={whiteboardContent}
            onChange={(e) => onChangeWhiteboard(e.target.value)}
            placeholder="Jot down live goals, architecture trade-offs, pricing numbers, or open questions for the team to review together..."
            className="flex-1 w-full resize-none rounded-xl bg-[#1E1F20] border border-white/[0.08] focus:border-[#8AB4F8]/60 p-4 sm:p-5 text-sm sm:text-[15px] text-[#F1F3F4] placeholder-[#5F6368] leading-relaxed focus:outline-none"
          />
        </div>
      )}
    </div>
  );
};

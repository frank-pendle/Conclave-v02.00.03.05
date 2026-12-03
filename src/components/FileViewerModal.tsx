import React, { useState } from 'react';
import {
  X,
  FileText,
  FileSpreadsheet,
  Presentation,
  FileCode,
  Download,
  Copy,
  Check,
  Sparkles,
  MonitorUp,
  Trash2,
  BarChart3,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import { GeneratedFile } from '../types';
import { formatFileSize } from '../utils/fileUploader';
import { InteractiveChartCard } from './InteractiveChartCard';

interface FileViewerModalProps {
  file: GeneratedFile | null;
  onClose: () => void;
  onAnalyzeWithBoard?: (file: GeneratedFile) => void;
  onPresentToStage?: (file: GeneratedFile) => void;
  onDownload?: (file: GeneratedFile) => void;
  onDelete?: (fileId: string) => void;
}

export const FileViewerModal: React.FC<FileViewerModalProps> = ({
  file,
  onClose,
  onAnalyzeWithBoard,
  onPresentToStage,
  onDownload,
  onDelete,
}) => {
  const [copied, setCopied] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);

  if (!file) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(file.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getFileIcon = () => {
    if (file.assetKind === 'chart') return <BarChart3 className="w-5 h-5 text-[#8AB4F8]" />;
    if (file.assetKind === 'image') return <ImageIcon className="w-5 h-5 text-[#81C995]" />;
    switch (file.fileType) {
      case 'pdf':
        return <FileText className="w-5 h-5 text-[#F28B82]" />;
      case 'docx':
        return <FileText className="w-5 h-5 text-[#8AB4F8]" />;
      case 'pptx':
        return <Presentation className="w-5 h-5 text-[#FDD663]" />;
      case 'xlsx':
      case 'csv':
        return <FileSpreadsheet className="w-5 h-5 text-[#81C995]" />;
      case 'html':
      case 'json':
        return <FileCode className="w-5 h-5 text-[#78D9EC]" />;
      default:
        return <FileText className="w-5 h-5 text-[#8AB4F8]" />;
    }
  };

  const kindLabel =
    file.assetKind === 'chart'
      ? 'INTERACTIVE CHART'
      : file.assetKind === 'image'
      ? 'VISUAL ASSET'
      : (file.fileType || 'Document').toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#1E1F20] border border-white/12 rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-white/[0.08] flex items-start justify-between gap-4 bg-[#282A2C]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-[#1E1F20] border border-white/10 shrink-0">
              {getFileIcon()}
            </div>
            <div className="min-w-0">
              <h2
                className="text-base sm:text-lg font-semibold text-[#F1F3F4] truncate"
                title={file.name}
              >
                {file.name}
              </h2>
              <p className="text-xs text-[#9AA0A6] mt-0.5 flex items-center gap-2 flex-wrap">
                <span>{kindLabel}</span>
                <span aria-hidden="true">·</span>
                <span>Shared by {file.createdBy}</span>
                {file.size ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatFileSize(file.size)}</span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#9AA0A6] hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-[#202124] border-b border-white/[0.08] flex items-center justify-between gap-3 text-xs text-[#9AA0A6]">
          <div className="truncate">
            {file.metadata?.summary ? (
              <span>{file.metadata.summary}</span>
            ) : (
              <span>Available to all active Conclave participants</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#E8EAED] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#81C995]" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? 'Copied' : 'Copy Data'}</span>
            </button>

            {onDownload && (
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#E8EAED] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-[#131314] font-sans text-sm text-[#E8EAED] leading-relaxed">
          {file.assetKind === 'chart' && file.chartSpec ? (
            <InteractiveChartCard spec={file.chartSpec} createdBy={file.createdBy} />
          ) : file.assetKind === 'image' ? (
            <div className="space-y-4">
              <div className="w-full aspect-video rounded-xl overflow-hidden bg-[#1E1F20] border border-white/[0.08] flex items-center justify-center">
                {file.isGeneratingAsset ? (
                  <div className="flex flex-col items-center gap-2.5 p-8 text-center">
                    <Loader2 className="w-6 h-6 animate-spin text-[#8AB4F8]" />
                    <span className="text-xs text-[#E8EAED]">Generating 16:9 visual asset...</span>
                  </div>
                ) : file.imageUrl && !imgBroken ? (
                  <img
                    src={file.imageUrl}
                    alt={file.name}
                    referrerPolicy="no-referrer"
                    onError={() => setImgBroken(true)}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 p-8 text-center">
                    <ImageIcon className="w-8 h-8 text-[#8AB4F8]" />
                    <span className="text-xs text-[#9AA0A6]">{file.assetError || file.content}</span>
                  </div>
                )}
              </div>
              {file.content && (
                <div className="p-4 rounded-xl bg-[#1E1F20] border border-white/[0.08] text-xs text-[#E8EAED]">
                  {file.content}
                </div>
              )}
            </div>
          ) : (
            <div className="whitespace-pre-wrap">{file.content || '[Empty Document]'}</div>
          )}
        </div>

        <div className="p-4 border-t border-white/[0.08] bg-[#202124] flex flex-wrap items-center justify-between gap-3">
          <div>
            {onDelete && (
              <button
                type="button"
                onClick={() => {
                  onDelete(file.id);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F28B82]/15 hover:bg-[#F28B82]/25 text-[#F28B82] border border-[#F28B82]/30 text-xs font-medium transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {onPresentToStage && (
              <button
                type="button"
                onClick={() => {
                  onPresentToStage(file);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-white/[0.08] hover:bg-white/[0.14] text-[#F1F3F4] font-medium rounded-xl text-xs transition-colors cursor-pointer"
              >
                <MonitorUp className="w-3.5 h-3.5 text-[#8AB4F8]" />
                <span>Present on Stage</span>
              </button>
            )}

            {onAnalyzeWithBoard && (
              <button
                type="button"
                onClick={() => {
                  onAnalyzeWithBoard(file);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#8AB4F8] hover:bg-[#aecbfa] text-[#131314] font-semibold rounded-xl text-xs transition-colors cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask Team to Review</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

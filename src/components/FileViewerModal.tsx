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
  MessageSquare, 
  Sparkles,
  Layers,
  BookOpen,
  Trash2
} from 'lucide-react';
import { GeneratedFile } from '../types';
import { formatFileSize } from '../utils/fileUploader';

interface FileViewerModalProps {
  file: GeneratedFile | null;
  onClose: () => void;
  onAnalyzeWithBoard?: (file: GeneratedFile) => void;
  onDownload?: (file: GeneratedFile) => void;
  onDelete?: (fileId: string) => void;
}

export const FileViewerModal: React.FC<FileViewerModalProps> = ({
  file,
  onClose,
  onAnalyzeWithBoard,
  onDownload,
  onDelete,
}) => {
  const [copied, setCopied] = useState(false);

  if (!file) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(file.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getFileIcon = (fileType?: string) => {
    switch (fileType) {
      case 'pdf':
        return <FileText className="w-5 h-5 text-rose-400" />;
      case 'docx':
        return <FileText className="w-5 h-5 text-sky-400" />;
      case 'pptx':
        return <Presentation className="w-5 h-5 text-amber-400" />;
      case 'xlsx':
      case 'csv':
        return <FileSpreadsheet className="w-5 h-5 text-emerald-400" />;
      case 'html':
      case 'json':
        return <FileCode className="w-5 h-5 text-cyan-400" />;
      case 'md':
      default:
        return <FileText className="w-5 h-5 text-indigo-400" />;
    }
  };

  const getBadgeColor = (fileType?: string) => {
    switch (fileType) {
      case 'pdf':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
      case 'docx':
        return 'bg-sky-500/20 text-sky-300 border-sky-500/30';
      case 'pptx':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
      case 'xlsx':
      case 'csv':
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
      case 'html':
        return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30';
      case 'md':
      default:
        return 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div 
        className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-start justify-between gap-4 bg-slate-950/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 shrink-0">
              {getFileIcon(file.fileType)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold text-white truncate" title={file.name}>
                  {file.name}
                </h2>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${getBadgeColor(file.fileType)}`}>
                  {file.fileType || 'Document'}
                </span>
                {file.size ? (
                  <span className="text-[11px] text-slate-400 font-mono">
                    {formatFileSize(file.size)}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                <span>Added by {file.createdBy}</span>
                <span>•</span>
                <span>{new Date(file.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                {file.metadata?.summary && (
                  <>
                    <span>•</span>
                    <span className="text-indigo-300">{file.metadata.summary}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors shrink-0"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Metadata Bar */}
        <div className="px-5 py-2.5 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between gap-3 text-xs text-slate-300 flex-wrap">
          <div className="flex items-center gap-3 flex-wrap">
            {file.metadata?.pages ? (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 text-slate-200 border border-slate-700">
                <BookOpen className="w-3.5 h-3.5 text-rose-400" />
                <span>{file.metadata.pages} Page{file.metadata.pages > 1 ? 's' : ''}</span>
              </span>
            ) : null}

            {file.metadata?.slides ? (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 text-slate-200 border border-slate-700">
                <Presentation className="w-3.5 h-3.5 text-amber-400" />
                <span>{file.metadata.slides} Slide{file.metadata.slides > 1 ? 's' : ''}</span>
              </span>
            ) : null}

            {file.metadata?.sheets && file.metadata.sheets.length > 0 ? (
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800 text-slate-200 border border-slate-700">
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                <span>{file.metadata.sheets.length} Sheets: {file.metadata.sheets.join(', ')}</span>
              </span>
            ) : null}

            {file.metadata?.wordCount ? (
              <span className="text-[11px] text-slate-400">
                ~{file.metadata.wordCount.toLocaleString()} words extracted for AI analysis
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs transition-colors border border-slate-700"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy Text'}</span>
            </button>

            {onDownload && (
              <button
                onClick={() => onDownload(file)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs transition-colors border border-slate-700"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </button>
            )}
          </div>
        </div>

        {/* Content Viewer */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-slate-950/80 font-mono text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-wrap selection:bg-indigo-600 selection:text-white">
          {file.content || '[Empty Document]'}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/90 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {onDelete && (
              <button
                onClick={() => {
                  if (confirm(`Remove "${file.name}" from Boardroom Knowledge Base?`)) {
                    onDelete(file.id);
                    onClose();
                  }
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 border border-red-500/30 text-xs font-semibold transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Document</span>
              </button>
            )}
            <span className="text-[11px] text-slate-500 hidden md:inline">
              Available to all attendees
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {onAnalyzeWithBoard && (
              <button
                onClick={() => {
                  onAnalyzeWithBoard(file);
                  onClose();
                }}
                className="flex items-center gap-2 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-xs transition-all shadow-lg shadow-indigo-600/30 active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-200" />
                <span>Analyze with Boardroom</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium rounded-xl text-xs transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

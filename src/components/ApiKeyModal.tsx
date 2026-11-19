import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Key, ShieldAlert, CheckCircle2, ExternalLink, Sparkles, RefreshCw, X, AlertTriangle } from 'lucide-react';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentKey: string;
  onSaveKey: (newKey: string) => void;
  onSelectAIStudioKey?: () => Promise<void>;
  hasAIStudioSelector?: boolean;
  quotaExceededMessage?: string | null;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  currentKey,
  onSaveKey,
  onSelectAIStudioKey,
  hasAIStudioSelector = false,
  quotaExceededMessage,
}) => {
  const [inputKey, setInputKey] = useState(currentKey);
  const [showSavedFeedback, setShowSavedFeedback] = useState(false);
  const [isLoadingAIStudio, setIsLoadingAIStudio] = useState(false);

  const handleSave = () => {
    const trimmed = inputKey.trim();
    onSaveKey(trimmed);
    setShowSavedFeedback(true);
    setTimeout(() => {
      setShowSavedFeedback(false);
      onClose();
    }, 900);
  };

  const handleAIStudioClick = async () => {
    if (!onSelectAIStudioKey) return;
    try {
      setIsLoadingAIStudio(true);
      await onSelectAIStudioKey();
      onClose();
    } catch (err) {
      console.error('Error selecting key via AI Studio:', err);
    } finally {
      setIsLoadingAIStudio(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: 15 }}
          className="relative w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-slate-100"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-950/60">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Gemini API Key & Quota</h3>
                <p className="text-xs text-slate-400">Switch or configure your API key to prevent quota limits</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quota Exceeded Alert Banner */}
          {quotaExceededMessage && (
            <div className="mx-5 mt-5 p-3.5 bg-red-950/40 border border-red-500/40 rounded-xl flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-semibold text-red-200">Gemini API Quota Exceeded</p>
                <p className="text-red-300/90 mt-0.5 leading-relaxed">
                  {quotaExceededMessage}
                </p>
              </div>
            </div>
          )}

          {/* Modal Content */}
          <div className="p-5 space-y-5 overflow-y-auto max-h-[70vh]">
            {/* Method 1: AI Studio Key Switcher */}
            {hasAIStudioSelector && (
              <div className="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-indigo-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                      Recommended: AI Studio Project Selector
                    </span>
                  </div>
                  <span className="text-[10px] bg-indigo-500/20 text-indigo-300 font-semibold px-2 py-0.5 rounded-full">
                    Paid / Unlimited
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Switch to a Google Cloud project with <strong>Pay-as-you-go billing</strong> enabled. Billing-linked projects have significantly higher rate limits and do not encounter free-tier quota exhaustion.
                </p>
                <button
                  onClick={handleAIStudioClick}
                  disabled={isLoadingAIStudio}
                  className="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-lg shadow-lg shadow-indigo-600/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAIStudio ? 'animate-spin' : ''}`} />
                  <span>{isLoadingAIStudio ? 'Opening Key Selector...' : 'Select Paid Project in AI Studio'}</span>
                </button>
              </div>
            )}

            {/* Method 2: Custom Gemini API Key */}
            <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Key className="w-4 h-4 text-amber-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
                    Use Your Custom Gemini API Key
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Paste your own key directly. This overrides the default container key and persists in your browser session.
              </p>
              
              <div className="space-y-1.5">
                <input
                  type="password"
                  value={inputKey}
                  onChange={(e) => setInputKey(e.target.value)}
                  placeholder="AIzaSy..."
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-900 border border-slate-700 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Keys start with <code className="text-slate-400">AIzaSy...</code></span>
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="text-amber-400 hover:text-amber-300 flex items-center gap-1 hover:underline"
                  >
                    <span>Get a Gemini API Key</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                {currentKey && (
                  <button
                    onClick={() => {
                      setInputKey('');
                      onSaveKey('');
                    }}
                    className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200 bg-slate-800/80 hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    Clear Custom Key
                  </button>
                )}
                <button
                  onClick={handleSave}
                  className="px-4 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  {showSavedFeedback ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-950" />
                      <span>Saved!</span>
                    </>
                  ) : (
                    <span>Save Key</span>
                  )}
                </button>
              </div>
            </div>

            {/* Explanatory Guide Box */}
            <div className="p-3.5 rounded-xl bg-slate-950/40 border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-slate-300">
                <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
                <span>Why did quota exceed happen?</span>
              </div>
              <p className="leading-relaxed">
                Gemini's free tier has strict requests-per-minute (RPM) and requests-per-day (RPD) limits across multi-agent calls. When an agenda has multiple agents discussing in parallel or with thinking models enabled, free-tier tokens can deplete quickly.
              </p>
              <p className="leading-relaxed text-slate-300 font-medium">
                Setting up a paid Google Cloud project with Billing enabled or entering a billing-linked key provides Tier 1 limits (thousands of RPM) with near-instant responses.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

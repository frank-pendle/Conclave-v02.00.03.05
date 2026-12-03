import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Sparkles, 
  Sliders, 
  Zap, 
  Shield, 
  Scale, 
  BarChart2, 
  MessageSquare, 
  Check, 
  RotateCcw,
  Volume2
} from 'lucide-react';
import { Agent, AgentMood } from '../types';

interface AgentPersonalityModalProps {
  isOpen: boolean;
  onClose: () => void;
  agents: Agent[];
  selectedAgentId: string;
  onSelectAgent: (agentId: string) => void;
  onUpdatePersonality: (agentId: string, updatedMood: AgentMood, updatedVoice?: string) => void;
}

interface PersonalityPreset {
  name: string;
  icon: string;
  description: string;
  mood: AgentMood;
}

const PERSONALITY_PRESETS: PersonalityPreset[] = [
  {
    name: "Devil's Advocate",
    icon: "⚡",
    description: "Confrontational, sharp critique, challenges all assumptions bluntly.",
    mood: {
      temperament: 85,
      verbosity: 25,
      riskTolerance: 40,
      reasoningStyle: 20,
      customDirective: "Challenge colleagues' assumptions aggressively. Call out flaws, wishful thinking, and unrealistic projections without hesitation."
    }
  },
  {
    name: "Consensus Peacemaker",
    icon: "🕊️",
    description: "Diplomatic, empathetic, unites divided perspectives into actionable agreement.",
    mood: {
      temperament: 15,
      verbosity: 50,
      riskTolerance: 50,
      reasoningStyle: 75,
      customDirective: "Prioritize collaboration and team harmony. Validate others' concerns first and frame disagreements as constructive opportunities."
    }
  },
  {
    name: "Hardline CFO",
    icon: "📊",
    description: "Demands hard data, margin protection, and immediate quantitative ROI.",
    mood: {
      temperament: 60,
      verbosity: 20,
      riskTolerance: 15,
      reasoningStyle: 5,
      customDirective: "Focus relentlessly on unit economics, downside risk, burn rate, and measurable quantitative ROI."
    }
  },
  {
    name: "Visionary Disruptor",
    icon: "🚀",
    description: "Champions radical bets, fast innovation, and bold exponential growth.",
    mood: {
      temperament: 70,
      verbosity: 75,
      riskTolerance: 95,
      reasoningStyle: 85,
      customDirective: "Champion radical bets, speed-over-perfection, and bold market disruption. Encourage high-velocity experimentation."
    }
  },
  {
    name: "Risk & Compliance Auditor",
    icon: "🛡️",
    description: "Defensive, methodical, stress-tests security, legal, and operational vulnerabilities.",
    mood: {
      temperament: 35,
      verbosity: 75,
      riskTolerance: 10,
      reasoningStyle: 25,
      customDirective: "Highlight regulatory risks, compliance pitfalls, operational failure points, and data privacy requirements."
    }
  },
  {
    name: "Balanced Executive",
    icon: "⚖️",
    description: "Pragmatic, candid, constructive, and highly professional demeanor.",
    mood: {
      temperament: 50,
      verbosity: 50,
      riskTolerance: 50,
      reasoningStyle: 50,
      customDirective: ""
    }
  }
];

const VOICES = [
  { id: 'Kore', label: 'Kore', desc: 'Warm & Confident (Female)' },
  { id: 'Fenrir', label: 'Fenrir', desc: 'Authoritative & Grounded (Male)' },
  { id: 'Aoede', label: 'Aoede', desc: 'Composed & Articulate (Female)' },
  { id: 'Zephyr', label: 'Zephyr', desc: 'Bright & Expressive (Female)' },
  { id: 'Puck', label: 'Puck', desc: 'Candid & Crisp (Male)' },
  { id: 'Charon', label: 'Charon', desc: 'Measured & Analytical (Neutral/Male)' }
];

export const AgentPersonalityModal: React.FC<AgentPersonalityModalProps> = ({
  isOpen,
  onClose,
  agents,
  selectedAgentId,
  onSelectAgent,
  onUpdatePersonality
}) => {
  const currentAgent = agents.find(a => a.id === selectedAgentId) || agents[0];
  
  const [localMood, setLocalMood] = useState<AgentMood>(() => currentAgent?.mood || {
    temperament: 50,
    verbosity: 50,
    riskTolerance: 50,
    reasoningStyle: 50,
    customDirective: ''
  });

  const [localVoice, setLocalVoice] = useState<string>(() => currentAgent?.voice || 'Kore');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Sync state when selected agent changes
  React.useEffect(() => {
    if (currentAgent) {
      setLocalMood(currentAgent.mood || {
        temperament: 50,
        verbosity: 50,
        riskTolerance: 50,
        reasoningStyle: 50,
        customDirective: ''
      });
      setLocalVoice(currentAgent.voice || 'Kore');
      setSavedSuccess(false);
    }
  }, [currentAgent?.id]);

  if (!isOpen || !currentAgent) return null;

  const handleSliderChange = (field: keyof AgentMood, value: number) => {
    const updated = { ...localMood, [field]: value };
    setLocalMood(updated);
    onUpdatePersonality(currentAgent.id, updated, localVoice);
    triggerSaveIndicator();
  };

  const handleDirectiveChange = (directive: string) => {
    const updated = { ...localMood, customDirective: directive };
    setLocalMood(updated);
    onUpdatePersonality(currentAgent.id, updated, localVoice);
    triggerSaveIndicator();
  };

  const handleVoiceChange = (voice: string) => {
    setLocalVoice(voice);
    onUpdatePersonality(currentAgent.id, localMood, voice);
    triggerSaveIndicator();
  };

  const applyPreset = (preset: PersonalityPreset) => {
    setLocalMood(preset.mood);
    onUpdatePersonality(currentAgent.id, preset.mood, localVoice);
    triggerSaveIndicator();
  };

  const triggerSaveIndicator = () => {
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2000);
  };

  const getTemperamentLabel = (v: number) => {
    if (v >= 75) return { text: "Aggressive & Confrontational", color: "text-red-400", desc: "Pushes back fiercely without sugarcoating" };
    if (v >= 60) return { text: "Candid & Critical", color: "text-amber-400", desc: "Directly challenges flawed assumptions" };
    if (v <= 25) return { text: "Diplomatic & Consensus-Driven", color: "text-emerald-400", desc: "Seeks harmony and collaborative validation" };
    if (v <= 40) return { text: "Tactful & Supportive", color: "text-teal-400", desc: "Gentle nudges with positive reinforcement" };
    return { text: "Balanced & Professional", color: "text-indigo-400", desc: "Firm yet respectful objectivity" };
  };

  const getVerbosityLabel = (v: number) => {
    if (v <= 30) return { text: "Ultra-Brief & Punchy", desc: "1-2 razor-sharp sentences (under 30 words)" };
    if (v >= 70) return { text: "Deep & Analytical", desc: "4-5 detailed sentences with nuanced breakdown" };
    return { text: "Conversational & Crisp", desc: "2-3 natural sentences (under 65 words)" };
  };

  const getRiskLabel = (v: number) => {
    if (v >= 70) return { text: "Bold & Disruptive", desc: "Radical bets, rapid experimentation" };
    if (v <= 30) return { text: "Cautious & Defensive", desc: "Protects downside, audits risks & security" };
    return { text: "Calculated & Balanced", desc: "Weighs upside against realistic failure modes" };
  };

  const getReasoningLabel = (v: number) => {
    if (v <= 30) return { text: "Data & Numbers Obsessed", desc: "Demands quantitative metrics and ROI" };
    if (v >= 70) return { text: "Intuition & Vision Driven", desc: "Relies on customer sentiment and morale" };
    return { text: "Pragmatic Synthesis", desc: "Blends data benchmarks with strategic instinct" };
  };

  const tempInfo = getTemperamentLabel(localMood.temperament);
  const verbInfo = getVerbosityLabel(localMood.verbosity);
  const riskInfo = getRiskLabel(localMood.riskTolerance);
  const reasonInfo = getReasoningLabel(localMood.reasoningStyle);

  const CurrentIcon = currentAgent.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-100 flex items-center gap-2">
                Live Agent Personality Tuner
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/30">
                  Real-Time
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Calibrate how attendees think, argue, and speak during this meeting.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AnimatePresence>
              {savedSuccess && (
                <motion.span
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-xs font-semibold text-emerald-400 flex items-center gap-1 bg-emerald-950/80 px-2 py-1 rounded-md border border-emerald-500/30"
                >
                  <Check className="w-3.5 h-3.5" />
                  Active
                </motion.span>
              )}
            </AnimatePresence>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Agent Tab Selector */}
        <div className="px-6 py-2.5 bg-slate-950/40 border-b border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
            Attendee:
          </span>
          {agents.map((agent) => {
            const isSelected = agent.id === currentAgent.id;
            const Icon = agent.icon;
            return (
              <button
                key={agent.id}
                onClick={() => onSelectAgent(agent.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium transition-all shrink-0 border ${
                  isSelected
                    ? 'bg-indigo-600 text-white border-indigo-400 shadow-md shadow-indigo-600/30 font-semibold'
                    : 'bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 border-slate-700/60'
                }`}
              >
                <div className={`w-5 h-5 rounded-full flex items-center justify-center ${isSelected ? 'bg-white/20' : agent.bgColor} ${agent.color}`}>
                  <Icon className="w-3 h-3" />
                </div>
                <span>{agent.name.split(' ')[0]}</span>
                <span className={`text-[10px] opacity-75 ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                  ({agent.role})
                </span>
              </button>
            );
          })}
        </div>

        {/* Body Content */}
        <div className="p-6 space-y-6 overflow-y-auto max-h-[calc(90vh-140px)]">
          {/* Active Agent Hero Preview */}
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-950/50 border border-slate-800">
            <div className="flex items-center gap-3">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${currentAgent.bgColor} ${currentAgent.color} ring-2 ring-white/10 shadow-lg`}>
                <CurrentIcon className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  {currentAgent.name}
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-white/10 text-slate-300">
                    {currentAgent.role}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 line-clamp-1 mt-0.5">
                  {currentAgent.description}
                </p>
              </div>
            </div>

            {/* Voice Dropdown */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 text-slate-400 text-xs">
                <Volume2 className="w-4 h-4 text-indigo-400" />
                <span className="hidden sm:inline">Voice:</span>
              </div>
              <select
                value={localVoice}
                onChange={(e) => handleVoiceChange(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({v.id === 'Kore' || v.id === 'Aoede' ? 'Female' : 'Male'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Presets */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Instant Archetype Presets
              </label>
              <span className="text-[11px] text-slate-400">Click to instantly apply to {currentAgent.name.split(' ')[0]}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {PERSONALITY_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  onClick={() => applyPreset(preset)}
                  className="p-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 hover:border-indigo-500/50 transition-all text-left group flex flex-col justify-between"
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="text-base">{preset.icon}</span>
                    <span className="text-xs font-bold text-slate-200 group-hover:text-indigo-300 transition-colors">
                      {preset.name}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 line-clamp-2 leading-tight">
                    {preset.description}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Sliders Grid */}
          <div className="space-y-4 pt-1">
            {/* 1. Temperament Slider */}
            <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/80">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm">🕊️ ⇄ ⚡</span>
                  <span className="text-xs font-bold text-slate-200">Meeting Temperament</span>
                </div>
                <div className="text-right">
                  <span className={`text-xs font-bold ${tempInfo.color}`}>
                    {tempInfo.text} ({localMood.temperament}%)
                  </span>
                </div>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={localMood.temperament}
                onChange={(e) => handleSliderChange('temperament', parseInt(e.target.value))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                <span>Diplomatic / Consensus (0%)</span>
                <span>Balanced (50%)</span>
                <span>Aggressive / Friction (100%)</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 italic">
                {tempInfo.desc}
              </p>
            </div>

            {/* 2. Verbosity Slider */}
            <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/80">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-blue-400" />
                  <span className="text-xs font-bold text-slate-200">Speaking Length & Verbosity</span>
                </div>
                <span className="text-xs font-bold text-blue-400">
                  {verbInfo.text} ({localMood.verbosity}%)
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={localMood.verbosity}
                onChange={(e) => handleSliderChange('verbosity', parseInt(e.target.value))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                <span>1-2 Sentences (0%)</span>
                <span>Conversational (50%)</span>
                <span>Comprehensive 4-5 (100%)</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 italic">
                {verbInfo.desc}
              </p>
            </div>

            {/* 3. Risk Tolerance Slider */}
            <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/80">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-xs font-bold text-slate-200">Risk Tolerance & Strategy</span>
                </div>
                <span className="text-xs font-bold text-emerald-400">
                  {riskInfo.text} ({localMood.riskTolerance}%)
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={localMood.riskTolerance}
                onChange={(e) => handleSliderChange('riskTolerance', parseInt(e.target.value))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                <span>Defensive / Cautious (0%)</span>
                <span>Pragmatic (50%)</span>
                <span>Bold / Disruptive (100%)</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 italic">
                {riskInfo.desc}
              </p>
            </div>

            {/* 4. Reasoning Style Slider */}
            <div className="bg-slate-950/40 p-3.5 rounded-xl border border-slate-800/80">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <BarChart2 className="w-3.5 h-3.5 text-purple-400" />
                  <span className="text-xs font-bold text-slate-200">Decision Logic & Reasoning</span>
                </div>
                <span className="text-xs font-bold text-purple-400">
                  {reasonInfo.text} ({localMood.reasoningStyle}%)
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={localMood.reasoningStyle}
                onChange={(e) => handleSliderChange('reasoningStyle', parseInt(e.target.value))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                <span>Hard Quantitative Data (0%)</span>
                <span>Balanced (50%)</span>
                <span>Executive Intuition & Sentiment (100%)</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 italic">
                {reasonInfo.desc}
              </p>
            </div>
          </div>

          {/* Custom Directive */}
          <div className="bg-slate-950/50 p-3.5 rounded-xl border border-slate-800/80">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
                Live Custom Directive for {currentAgent.name.split(' ')[0]}
              </label>
              <button
                type="button"
                onClick={() => handleDirectiveChange('')}
                className="text-[10px] text-slate-400 hover:text-slate-200"
              >
                Clear
              </button>
            </div>
            <textarea
              value={localMood.customDirective || ''}
              onChange={(e) => handleDirectiveChange(e.target.value)}
              placeholder="e.g. 'Push back on all marketing spend claims' or 'Focus on international compliance and GDPR penalties'..."
              rows={2}
              className="w-full bg-slate-800/80 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <p className="text-[10px] text-slate-400 mt-1">
              Any custom instruction here immediately guides {currentAgent.name}'s tone and arguments in the next turn.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const resetMood: AgentMood = {
                  temperament: 50,
                  verbosity: 50,
                  riskTolerance: 50,
                  reasoningStyle: 50,
                  customDirective: ''
                };
                setLocalMood(resetMood);
                onUpdatePersonality(currentAgent.id, resetMood, localVoice);
              }}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Neutral
            </button>
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-600/30"
          >
            Done Tuning
          </button>
        </div>
      </motion.div>
    </div>
  );
};

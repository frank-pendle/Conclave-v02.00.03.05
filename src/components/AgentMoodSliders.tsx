import React from 'react';
import { AgentMood } from '../types';
import { Flame, Shield, Sparkles, Sliders, Zap, Scale, BarChart3, HeartHandshake } from 'lucide-react';

interface AgentMoodSlidersProps {
  mood: AgentMood;
  onChange: (mood: AgentMood) => void;
}

export const AgentMoodSliders: React.FC<AgentMoodSlidersProps> = ({ mood, onChange }) => {
  const updateField = (field: keyof AgentMood, value: number) => {
    onChange({
      ...mood,
      [field]: value
    });
  };

  // Helper descriptions
  const getTemperamentLabel = (val: number) => {
    if (val <= 25) return { text: '🕊️ Highly Diplomatic & Consensus-Building', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' };
    if (val <= 45) return { text: '🤝 Tactful & Professional', color: 'text-teal-400 bg-teal-500/10 border-teal-500/30' };
    if (val <= 65) return { text: '⚖️ Balanced & Constructive', color: 'text-indigo-300 bg-indigo-500/10 border-indigo-500/30' };
    if (val <= 85) return { text: '⚡ Direct & Challenging', color: 'text-amber-400 bg-amber-500/10 border-amber-500/30' };
    return { text: '🔥 Aggressive, Blunt & Confrontational', color: 'text-rose-400 bg-rose-500/10 border-rose-500/30' };
  };

  const getVerbosityLabel = (val: number) => {
    if (val <= 25) return { text: '⚡ Ultra-Brief (1 punchy sentence)', color: 'text-sky-400 bg-sky-500/10 border-sky-500/30' };
    if (val <= 50) return { text: '💬 Crisp & Focused (2 sentences)', color: 'text-blue-400 bg-blue-500/10 border-blue-500/30' };
    if (val <= 75) return { text: '🗣️ Conversational (2-3 sentences)', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/30' };
    return { text: '📜 Deep & Detailed (4-5 comprehensive sentences)', color: 'text-purple-400 bg-purple-500/10 border-purple-500/30' };
  };

  const getRiskLabel = (val: number) => {
    if (val <= 30) return { text: '🛡️ Cautious, Defensive & Risk-Averse', color: 'text-blue-400 bg-blue-500/10 border-blue-500/30' };
    if (val <= 70) return { text: '🎯 Calculated & Pragmatic', color: 'text-slate-300 bg-slate-800 border-slate-700' };
    return { text: '🚀 Bold, Maverick & Disruptive', color: 'text-amber-400 bg-amber-500/10 border-amber-500/30' };
  };

  const getReasoningLabel = (val: number) => {
    if (val <= 30) return { text: '📊 Hard Data, ROI & Metric Obsessed', color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30' };
    if (val <= 70) return { text: '🔍 Balanced Metrics & Strategic Instinct', color: 'text-slate-300 bg-slate-800 border-slate-700' };
    return { text: '💡 Narrative, People & Gut Instinct', color: 'text-pink-400 bg-pink-500/10 border-pink-500/30' };
  };

  const tempInfo = getTemperamentLabel(mood.temperament);
  const verbInfo = getVerbosityLabel(mood.verbosity);
  const riskInfo = getRiskLabel(mood.riskTolerance);
  const logicInfo = getReasoningLabel(mood.reasoningStyle);

  // Quick Preset Handlers
  const applyPreset = (preset: { temperament: number; verbosity: number; riskTolerance: number; reasoningStyle: number }) => {
    onChange(preset);
  };

  return (
    <div className="space-y-4 pt-1">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-indigo-400" />
          <span className="font-semibold text-slate-200 text-xs uppercase tracking-wider">
            Agent Personality & Mood Sliders
          </span>
        </div>
        <span className="text-[10px] text-slate-400">
          Calibrates meeting debate tone
        </span>
      </div>

      {/* Quick Presets Row */}
      <div className="flex flex-wrap gap-1.5 pb-1">
        <button
          type="button"
          onClick={() => applyPreset({ temperament: 85, verbosity: 25, riskTolerance: 80, reasoningStyle: 20 })}
          className="px-2 py-1 rounded-md bg-slate-800 hover:bg-rose-950/50 hover:text-rose-300 text-slate-300 border border-slate-700 text-[11px] font-medium transition-colors flex items-center gap-1"
        >
          <Flame className="w-3 h-3 text-rose-400" />
          Aggressive Challenger
        </button>
        <button
          type="button"
          onClick={() => applyPreset({ temperament: 15, verbosity: 65, riskTolerance: 30, reasoningStyle: 70 })}
          className="px-2 py-1 rounded-md bg-slate-800 hover:bg-emerald-950/50 hover:text-emerald-300 text-slate-300 border border-slate-700 text-[11px] font-medium transition-colors flex items-center gap-1"
        >
          <HeartHandshake className="w-3 h-3 text-emerald-400" />
          Diplomatic Mediator
        </button>
        <button
          type="button"
          onClick={() => applyPreset({ temperament: 70, verbosity: 20, riskTolerance: 20, reasoningStyle: 5 })}
          className="px-2 py-1 rounded-md bg-slate-800 hover:bg-sky-950/50 hover:text-sky-300 text-slate-300 border border-slate-700 text-[11px] font-medium transition-colors flex items-center gap-1"
        >
          <BarChart3 className="w-3 h-3 text-sky-400" />
          Data Hawk (Brief)
        </button>
        <button
          type="button"
          onClick={() => applyPreset({ temperament: 50, verbosity: 50, riskTolerance: 50, reasoningStyle: 50 })}
          className="px-2 py-1 rounded-md bg-slate-800 hover:bg-indigo-950/50 hover:text-indigo-300 text-slate-300 border border-slate-700 text-[11px] font-medium transition-colors flex items-center gap-1"
        >
          <Scale className="w-3 h-3 text-indigo-400" />
          Balanced
        </button>
      </div>

      {/* Slider 1: Aggressive vs Diplomatic (Temperament) */}
      <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300 flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-rose-400" />
            Diplomatic vs. Aggressive
          </span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${tempInfo.color}`}>
            {tempInfo.text}
          </span>
        </div>

        <input 
          type="range" 
          min={0} 
          max={100} 
          value={mood.temperament} 
          onChange={(e) => updateField('temperament', Number(e.target.value))}
          className="w-full accent-rose-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg appearance-none"
        />

        <div className="flex justify-between text-[10px] text-slate-500">
          <span>🕊️ Diplomatic & Tactful</span>
          <span className="font-mono text-slate-400">{mood.temperament}%</span>
          <span>Aggressive & Fierce 🔥</span>
        </div>
      </div>

      {/* Slider 2: Brief vs Detailed (Verbosity) */}
      <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            Brief vs. Detailed
          </span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${verbInfo.color}`}>
            {verbInfo.text}
          </span>
        </div>

        <input 
          type="range" 
          min={0} 
          max={100} 
          value={mood.verbosity} 
          onChange={(e) => updateField('verbosity', Number(e.target.value))}
          className="w-full accent-indigo-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg appearance-none"
        />

        <div className="flex justify-between text-[10px] text-slate-500">
          <span>⚡ Ultra-Brief (Punchy)</span>
          <span className="font-mono text-slate-400">{mood.verbosity}%</span>
          <span>Deeply Detailed 📜</span>
        </div>
      </div>

      {/* Slider 3: Cautious vs Bold (Risk Tolerance) */}
      <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-blue-400" />
            Cautious vs. Bold
          </span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${riskInfo.color}`}>
            {riskInfo.text}
          </span>
        </div>

        <input 
          type="range" 
          min={0} 
          max={100} 
          value={mood.riskTolerance} 
          onChange={(e) => updateField('riskTolerance', Number(e.target.value))}
          className="w-full accent-blue-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg appearance-none"
        />

        <div className="flex justify-between text-[10px] text-slate-500">
          <span>🛡️ Cautious & Prudent</span>
          <span className="font-mono text-slate-400">{mood.riskTolerance}%</span>
          <span>Bold & Maverick 🚀</span>
        </div>
      </div>

      {/* Slider 4: Data vs Intuitive (Reasoning Style) */}
      <div className="p-3 bg-slate-950/70 rounded-xl border border-slate-800/80 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300 flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
            Hard Data vs. Intuition & Story
          </span>
          <span className={`text-[10px] px-2 py-0.5 rounded-full border font-medium ${logicInfo.color}`}>
            {logicInfo.text}
          </span>
        </div>

        <input 
          type="range" 
          min={0} 
          max={100} 
          value={mood.reasoningStyle} 
          onChange={(e) => updateField('reasoningStyle', Number(e.target.value))}
          className="w-full accent-cyan-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg appearance-none"
        />

        <div className="flex justify-between text-[10px] text-slate-500">
          <span>📊 Quantitative & Metrics</span>
          <span className="font-mono text-slate-400">{mood.reasoningStyle}%</span>
          <span>Intuitive & People-First 💡</span>
        </div>
      </div>
    </div>
  );
};

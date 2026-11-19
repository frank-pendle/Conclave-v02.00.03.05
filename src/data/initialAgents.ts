import { LineChart, Briefcase, Building2, Lightbulb, Bot } from 'lucide-react';
import { Agent, AgentMood } from '../types';

export const DEFAULT_MOOD: AgentMood = {
  temperament: 50, // 0 = Diplomatic, 100 = Aggressive
  verbosity: 50,   // 0 = Brief, 100 = Detailed
  riskTolerance: 50, // 0 = Cautious, 100 = Bold
  reasoningStyle: 50, // 0 = Data-driven, 100 = Intuitive
};

export const INITIAL_AGENTS: Agent[] = [
  {
    id: 'sales-expert',
    name: 'Sarah (Sales)',
    role: 'Sales Expert',
    description: 'Revenue-driven, high energy, prioritizes customer acquisition, deal conversion, and rapid time-to-market.',
    icon: LineChart,
    color: 'text-emerald-600',
    bgColor: 'bg-emerald-100',
    voice: 'Kore',
    avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=800&q=80',
    mood: {
      temperament: 75, // Direct & aggressive closer
      verbosity: 35,   // Crisp, fast-paced
      riskTolerance: 80, // High-growth risk taker
      reasoningStyle: 30, // Deal & pipeline metrics
    }
  },
  {
    id: 'tholons-agent',
    name: 'Beppo (BPO)',
    role: 'Global Business Strategy',
    description: 'Executive strategist, focuses on global operations, outsourcing, digital transformation, and macro-economic trends.',
    icon: Briefcase,
    color: 'text-blue-600',
    bgColor: 'bg-blue-100',
    voice: 'Fenrir',
    avatarUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=800&q=80',
    mood: {
      temperament: 45, // Diplomatic yet firm strategist
      verbosity: 60,   // Thoughtful strategic context
      riskTolerance: 45, // Balanced calculated risk
      reasoningStyle: 35, // Operational cost & headcount KPIs
    }
  },
  {
    id: 'deloitte-si',
    name: 'Simone (SI)',
    role: 'Systems Integrator',
    description: 'Process-driven enterprise architect, focuses on technical scalability, system integration, risk mitigation, and compliance.',
    icon: Building2,
    color: 'text-purple-600',
    bgColor: 'bg-purple-100',
    voice: 'Aoede',
    avatarUrl: 'https://images.unsplash.com/photo-1573497019236-17f8177b81e8?auto=format&fit=crop&w=800&q=80',
    mood: {
      temperament: 25, // Measured, courteous & diplomatic
      verbosity: 75,   // Thorough architecture & governance detail
      riskTolerance: 15, // Highly cautious & risk-averse
      reasoningStyle: 10, // Hard audit specifications & standards
    }
  },
  {
    id: 'marketing-guru',
    name: 'Mia (Marketing)',
    role: 'Brand & Marketing',
    description: 'Creative and narrative-focused, prioritizes market positioning, brand identity, user sentiment, and viral messaging.',
    icon: Lightbulb,
    color: 'text-orange-600',
    bgColor: 'bg-orange-100',
    voice: 'Aoede',
    avatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=800&q=80',
    mood: {
      temperament: 40, // Engaging & persuasive
      verbosity: 55,   // Expressive narrative storytelling
      riskTolerance: 85, // Bold, viral & experimental
      reasoningStyle: 80, // People, sentiment & intuitive psychology
    }
  },
  {
    id: 'tech-lead',
    name: 'Linus (Tech Lead)',
    role: 'Engineering',
    description: 'Pragmatic software engineer, focused on technical feasibility, API architecture, infrastructure resilience, and low latency.',
    icon: Bot,
    color: 'text-slate-600',
    bgColor: 'bg-slate-100',
    voice: 'Puck',
    avatarUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=800&q=80',
    mood: {
      temperament: 85, // Blunt, no-nonsense & aggressively critical
      verbosity: 20,   // Ultra-brief, bottom line
      riskTolerance: 25, // Cautious on uptime & stability
      reasoningStyle: 5,  // Strict latency numbers & benchmarks
    }
  }
];

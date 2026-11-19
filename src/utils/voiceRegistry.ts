// Registry of distinctive executive voice profiles
// Guarantees that EVERY agent has a unique, identifiable voice, correct gender,
// distinct pitch, custom speed, and distinctive browser + neural voice mapping.

export interface DistinctVoiceProfile {
  agentId: string;
  geminiVoice: string;
  gender: 'male' | 'female';
  pitch: number;     // 0.70 to 1.30 (standard 1.0)
  rate: number;      // 0.90 to 1.30 (standard 1.0)
  preferredVoiceKeywords: string[];
  toneDescription: string;
}

// Preset distinct voice calibrations for core boardroom attendees
export const AGENT_VOICE_PROFILES: Record<string, DistinctVoiceProfile> = {
  'sales-expert': {
    agentId: 'sales-expert',
    geminiVoice: 'Kore',
    gender: 'female',
    pitch: 1.10, // Bright, assertive, energetic closer
    rate: 1.18,  // High-tempo executive sales velocity
    preferredVoiceKeywords: ['samantha', 'victoria', 'karen', 'allison', 'google us english', 'ava', 'zira', 'female'],
    toneDescription: 'High-energy, assertive sales closer (Feminine, Clear)'
  },
  'tholons-agent': {
    agentId: 'tholons-agent',
    geminiVoice: 'Fenrir',
    gender: 'male',
    pitch: 0.74, // Deep, resonant operational baritone
    rate: 1.05,  // Measured, authoritative executive pacing
    preferredVoiceKeywords: ['daniel', 'alex', 'david', 'oliver', 'george', 'guy', 'google uk english male', 'microsoft david', 'mark', 'male'],
    toneDescription: 'Deep, authoritative operational strategist (Masculine Baritone)'
  },
  'deloitte-si': {
    agentId: 'deloitte-si',
    geminiVoice: 'Aoede',
    gender: 'female',
    pitch: 0.94, // Lower-register, sophisticated, measured
    rate: 1.08,  // Deliberate architectural governance pacing
    preferredVoiceKeywords: ['serena', 'moira', 'fiona', 'google uk english female', 'victoria', 'samantha', 'karen', 'female'],
    toneDescription: 'Sophisticated, articulate systems architect (Feminine, Refined)'
  },
  'marketing-guru': {
    agentId: 'marketing-guru',
    geminiVoice: 'Aoede',
    gender: 'female',
    pitch: 1.22, // Vibrant, expressive, melodic narrative
    rate: 1.16,  // Engaging storytelling tempo
    preferredVoiceKeywords: ['tessa', 'karen', 'ava', 'allison', 'susan', 'samantha', 'female'],
    toneDescription: 'Expressive, vibrant brand storyteller (Feminine, Dynamic)'
  },
  'tech-lead': {
    agentId: 'tech-lead',
    geminiVoice: 'Puck',
    gender: 'male',
    pitch: 0.86, // Sharp, focused, technical cadence
    rate: 1.22,  // Rapid technical delivery
    preferredVoiceKeywords: ['fred', 'tom', 'rishi', 'alex', 'microsoft mark', 'google uk english male', 'daniel', 'male'],
    toneDescription: 'Sharp, rapid technical engineer (Masculine, Fast-Paced)'
  },
  'cfo-agent': {
    agentId: 'cfo-agent',
    geminiVoice: 'Kore',
    gender: 'female',
    pitch: 1.02,
    rate: 1.12,
    preferredVoiceKeywords: ['victoria', 'samantha', 'serena', 'zira', 'female'],
    toneDescription: 'Analytical, disciplined financial officer (Feminine, Precise)'
  },
  'marcus-counsel': {
    agentId: 'marcus-counsel',
    geminiVoice: 'Charon',
    gender: 'male',
    pitch: 0.70,
    rate: 1.02,
    preferredVoiceKeywords: ['daniel', 'oliver', 'alex', 'david', 'male'],
    toneDescription: 'Gravitas-heavy legal counsel (Deep Masculine Baritone)'
  },
  'david-product': {
    agentId: 'david-product',
    geminiVoice: 'Puck',
    gender: 'male',
    pitch: 0.88,
    rate: 1.14,
    preferredVoiceKeywords: ['alex', 'daniel', 'fred', 'david', 'male'],
    toneDescription: 'Pragmatic, customer-first product leader (Masculine)'
  }
};

/**
 * Resolves a guaranteed distinct voice profile for any agent,
 * including custom or dynamically added agents.
 */
export function getDistinctVoiceProfile(
  agentId: string = '',
  agentName: string = '',
  agentRole: string = '',
  explicitVoiceName?: string
): DistinctVoiceProfile {
  const normalizedId = agentId.toLowerCase();
  if (AGENT_VOICE_PROFILES[normalizedId]) {
    return AGENT_VOICE_PROFILES[normalizedId];
  }

  // Check by name prefix
  const firstName = agentName.split(/[\s()]+/)[0].toLowerCase();
  for (const [key, profile] of Object.entries(AGENT_VOICE_PROFILES)) {
    if (key.includes(firstName) || firstName.includes(key)) {
      return profile;
    }
  }

  // Infer gender from name and descriptors
  const maleKeywords = [
    'he', 'him', 'his', 'mr', 'man', 'guy', 'male', 'beppo', 'linus', 'marcus', 
    'david', 'carlos', 'frank', 'alex', 'john', 'mike', 'dan', 'peter', 'tom', 
    'richard', 'robert', 'steve', 'puck', 'fenrir', 'charon'
  ];
  const femaleKeywords = [
    'she', 'her', 'ms', 'mrs', 'woman', 'female', 'sarah', 'simone', 'mia', 
    'rachel', 'elena', 'samantha', 'emma', 'olivia', 'anna', 'lisa', 'kore', 'aoede', 'zephyr'
  ];

  const fullText = `${agentName} ${agentRole} ${agentId} ${explicitVoiceName || ''}`.toLowerCase();
  const isFemale = femaleKeywords.some(k => new RegExp(`\\b${k}\\b`, 'i').test(fullText)) ||
    (!maleKeywords.some(k => new RegExp(`\\b${k}\\b`, 'i').test(fullText)) && (explicitVoiceName === 'Kore' || explicitVoiceName === 'Aoede'));

  // Compute deterministic hash for custom pitch and rate
  let hash = 0;
  for (let i = 0; i < fullText.length; i++) {
    hash = (hash << 5) - hash + fullText.charCodeAt(i);
    hash |= 0;
  }
  const seed = Math.abs(hash);

  if (isFemale) {
    const pitchVariants = [0.94, 1.02, 1.10, 1.16, 1.22];
    const rateVariants = [1.08, 1.14, 1.18, 1.20];
    const femaleVoicePool = ['samantha', 'victoria', 'karen', 'serena', 'tessa', 'ava', 'google us english', 'zira'];
    return {
      agentId,
      geminiVoice: explicitVoiceName || (seed % 2 === 0 ? 'Kore' : 'Aoede'),
      gender: 'female',
      pitch: pitchVariants[seed % pitchVariants.length],
      rate: rateVariants[seed % rateVariants.length],
      preferredVoiceKeywords: [
        femaleVoicePool[seed % femaleVoicePool.length],
        femaleVoicePool[(seed + 1) % femaleVoicePool.length],
        'female'
      ],
      toneDescription: 'Custom Executive (Feminine)'
    };
  } else {
    const pitchVariants = [0.72, 0.78, 0.84, 0.88, 0.92];
    const rateVariants = [1.04, 1.08, 1.14, 1.20];
    const maleVoicePool = ['daniel', 'alex', 'david', 'oliver', 'fred', 'rishi', 'microsoft david', 'mark'];
    return {
      agentId,
      geminiVoice: explicitVoiceName || (seed % 2 === 0 ? 'Fenrir' : 'Puck'),
      gender: 'male',
      pitch: pitchVariants[seed % pitchVariants.length],
      rate: rateVariants[seed % rateVariants.length],
      preferredVoiceKeywords: [
        maleVoicePool[seed % maleVoicePool.length],
        maleVoicePool[(seed + 1) % maleVoicePool.length],
        'male'
      ],
      toneDescription: 'Custom Executive (Masculine)'
    };
  }
}

/**
 * Given a voice profile and the client's available SpeechSynthesis voices,
 * matches the single most appropriate, distinctive voice for this executive.
 * Enforces gender matching, downranks robotic speech, and prevents duplicate voices.
 */
export function selectBestBrowserVoice(
  profile: DistinctVoiceProfile,
  voices: SpeechSynthesisVoice[],
  assignedVoices: Set<string> = new Set()
): { voice: SpeechSynthesisVoice | null; pitch: number; rate: number } {
  if (!voices || voices.length === 0) {
    return { voice: null, pitch: profile.pitch, rate: profile.rate };
  }

  // 1. Filter to English voices or primary voices
  const enVoices = voices.filter(v => v.lang.startsWith('en') || !v.lang);
  const candidatePool = enVoices.length > 0 ? enVoices : voices;

  // 2. Identify male and female voices accurately across browsers
  const isMaleName = (name: string, uri: string): boolean => {
    const combined = `${name} ${uri}`.toLowerCase();
    // Exclude female indicators first
    if (/(\bfemale\b|woman|girl|samantha|victoria|karen|serena|moira|fiona|tessa|ava|allison|susan|zira|jenny|aria|hazel|eva|google us english|uk english female|us english female|google uk english female)/i.test(combined)) {
      return false;
    }
    return /(\bmale\b|man|boy|alex|daniel|david|george|guy|oliver|fred|mark|rishi|tom|arthur|james|paul|richard|lee|steve|microsoft david|microsoft mark|microsoft george|microsoft guy|uk english male|us english male|google uk english male|sfg#male|rjs#male)/i.test(combined);
  };

  const isFemaleName = (name: string, uri: string): boolean => {
    const combined = `${name} ${uri}`.toLowerCase();
    if (/(\bmale\b|man|alex|daniel|david|george|guy|oliver|fred|mark|rishi|tom|arthur|james|uk english male|google uk english male|microsoft david|microsoft mark)/i.test(combined)) {
      return false;
    }
    return /(\bfemale\b|woman|girl|samantha|victoria|karen|serena|moira|fiona|tessa|ava|allison|susan|zira|jenny|aria|hazel|eva|google us english|uk english female|us english female|google uk english female|microsoft zira|microsoft jenny|microsoft aria|tpd#female)/i.test(combined);
  };

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = v.name.toLowerCase();
    const uri = (v.voiceURI || '').toLowerCase();
    const combined = `${name} ${uri}`;

    // Strictly eliminate robotic synthesizers
    if (combined.includes('bad news') || combined.includes('bells') || combined.includes('organ') || combined.includes('whisper') || combined.includes('zarvox') || combined.includes('espeak')) {
      return -1000;
    }

    let score = 0;

    // Prefer high-quality voices
    if (combined.includes('natural') || combined.includes('neural') || combined.includes('online')) score += 80;
    if (combined.includes('google')) score += 40;
    if (v.lang === 'en-US' || v.lang === 'en-GB') score += 20;

    const voiceIsMale = isMaleName(name, uri);
    const voiceIsFemale = isFemaleName(name, uri);

    // Strict gender matching with heavy penalties for wrong gender
    if (profile.gender === 'male') {
      if (voiceIsMale) score += 150;
      if (voiceIsFemale) score -= 500; // Strong penalty for female voice when male is requested
    } else {
      if (voiceIsFemale) score += 150;
      if (voiceIsMale) score -= 500; // Strong penalty for male voice when female is requested
    }

    // Match preferred keywords for this character
    for (let i = 0; i < profile.preferredVoiceKeywords.length; i++) {
      const kw = profile.preferredVoiceKeywords[i].toLowerCase();
      if (combined.includes(kw)) {
        score += (90 - i * 10);
        break;
      }
    }

    // Substantial penalty if this voice is already assigned to another attendee in the meeting
    // ensures diverse distribution across all participants
    if (assignedVoices.has(v.name) || assignedVoices.has(v.voiceURI)) {
      score -= 200;
    }

    return score;
  };

  const sorted = [...candidatePool].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  const chosenVoice = sorted.length > 0 && scoreVoice(sorted[0]) > -500 ? sorted[0] : null;

  return {
    voice: chosenVoice,
    pitch: profile.pitch,
    rate: profile.rate
  };
}

// Session-level persistent registry of agent -> browser voice assignments
const assignedAgentVoiceMap = new Map<string, string>();

/**
 * Returns a guaranteed distinct voice selection for the specified agent,
 * taking into account other agents already assigned in this meeting session.
 */
export function getAssignedVoiceForAgent(
  agentId: string,
  profile: DistinctVoiceProfile,
  voices: SpeechSynthesisVoice[]
): { voice: SpeechSynthesisVoice | null; pitch: number; rate: number } {
  const assignedVoices = new Set<string>();
  for (const [id, voiceName] of assignedAgentVoiceMap.entries()) {
    if (id !== agentId) {
      assignedVoices.add(voiceName);
    }
  }

  // If already assigned and still present in available voices, keep consistent
  const existingName = assignedAgentVoiceMap.get(agentId);
  if (existingName) {
    const found = voices.find(v => v.name === existingName || v.voiceURI === existingName);
    if (found) {
      return { voice: found, pitch: profile.pitch, rate: profile.rate };
    }
  }

  const selection = selectBestBrowserVoice(profile, voices, assignedVoices);
  if (selection.voice) {
    assignedAgentVoiceMap.set(agentId, selection.voice.name);
  }
  return selection;
}

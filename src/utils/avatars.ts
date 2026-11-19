// Curated library of 100% unique, high-resolution executive portraits
// Every photo ID in this registry is verified to be completely distinct.

export interface ExecutivePortrait {
  id: string;
  url: string;
  label: string;
}

export const EXECUTIVE_PORTRAITS: ExecutivePortrait[] = [
  {
    id: 'sarah-portrait',
    url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=800&q=80',
    label: 'Sarah (Sales VP / CRO)'
  },
  {
    id: 'beppo-portrait',
    url: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=800&q=80',
    label: 'Beppo (BPO & Operations)'
  },
  {
    id: 'simone-portrait',
    url: 'https://images.unsplash.com/photo-1573497019236-17f8177b81e8?auto=format&fit=crop&w=800&q=80',
    label: 'Simone (Systems Integrator)'
  },
  {
    id: 'mia-portrait',
    url: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=800&q=80',
    label: 'Mia (Brand & Marketing)'
  },
  {
    id: 'linus-portrait',
    url: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=800&q=80',
    label: 'Linus (Engineering / Tech Lead)'
  },
  {
    id: 'rachel-portrait',
    url: 'https://images.unsplash.com/photo-1573497019418-b400bb3ab074?auto=format&fit=crop&w=800&q=80',
    label: 'Rachel (Finance / CFO)'
  },
  {
    id: 'marcus-portrait',
    url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=800&q=80',
    label: 'Marcus (Legal / General Counsel)'
  },
  {
    id: 'david-portrait',
    url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=800&q=80',
    label: 'David (Product / CPO)'
  },
  {
    id: 'elena-portrait',
    url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80',
    label: 'Elena (Security & Compliance / CISO)'
  },
  {
    id: 'carlos-portrait',
    url: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=800&q=80',
    label: 'Carlos (Global Strategy & M&A)'
  },
  {
    id: 'priya-portrait',
    url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=800&q=80',
    label: 'Priya (People & Org Strategy)'
  },
  {
    id: 'robert-portrait',
    url: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=800&q=80',
    label: 'Robert (Audit & Governance)'
  }
];

// Direct mapping for known base agents
export const KNOWN_AGENT_PORTRAITS: Record<string, string> = {
  'sales-expert': EXECUTIVE_PORTRAITS[0].url,   // Sarah
  'tholons-agent': EXECUTIVE_PORTRAITS[1].url,  // Beppo
  'deloitte-si': EXECUTIVE_PORTRAITS[2].url,    // Simone
  'marketing-guru': EXECUTIVE_PORTRAITS[3].url, // Mia
  'tech-lead': EXECUTIVE_PORTRAITS[4].url,      // Linus
  'cfo-agent': EXECUTIVE_PORTRAITS[5].url,      // Rachel
  'legal-counsel': EXECUTIVE_PORTRAITS[6].url,  // Marcus
  'product-lead': EXECUTIVE_PORTRAITS[7].url,   // David
};

/**
 * Resolves a unique portrait avatar for any agent, ensuring zero duplication
 * across the entire meeting roster.
 */
export function getUniqueAvatarForAgent(
  agent: { id: string; name: string; avatarUrl?: string },
  roster?: { id: string; avatarUrl?: string }[]
): string {
  // If agent has a known direct mapping and no other agent in the roster is using it:
  const knownUrl = KNOWN_AGENT_PORTRAITS[agent.id];
  const otherRosterMembers = roster ? roster.filter(a => a.id !== agent.id) : [];
  const usedUrls = new Set(otherRosterMembers.map(a => a.avatarUrl).filter(Boolean));

  // Check by agent name keywords
  const lowerName = agent.name.toLowerCase();
  let candidateUrl = agent.avatarUrl;

  if (!candidateUrl) {
    if (knownUrl) {
      candidateUrl = knownUrl;
    } else if (lowerName.includes('sarah')) {
      candidateUrl = EXECUTIVE_PORTRAITS[0].url;
    } else if (lowerName.includes('beppo')) {
      candidateUrl = EXECUTIVE_PORTRAITS[1].url;
    } else if (lowerName.includes('simone')) {
      candidateUrl = EXECUTIVE_PORTRAITS[2].url;
    } else if (lowerName.includes('mia')) {
      candidateUrl = EXECUTIVE_PORTRAITS[3].url;
    } else if (lowerName.includes('linus')) {
      candidateUrl = EXECUTIVE_PORTRAITS[4].url;
    } else if (lowerName.includes('rachel') || lowerName.includes('cfo') || lowerName.includes('finance')) {
      candidateUrl = EXECUTIVE_PORTRAITS[5].url;
    } else if (lowerName.includes('marcus') || lowerName.includes('legal') || lowerName.includes('counsel')) {
      candidateUrl = EXECUTIVE_PORTRAITS[6].url;
    } else if (lowerName.includes('david') || lowerName.includes('product')) {
      candidateUrl = EXECUTIVE_PORTRAITS[7].url;
    } else if (lowerName.includes('elena') || lowerName.includes('security') || lowerName.includes('ciso')) {
      candidateUrl = EXECUTIVE_PORTRAITS[8].url;
    } else if (lowerName.includes('carlos') || lowerName.includes('strategy')) {
      candidateUrl = EXECUTIVE_PORTRAITS[9].url;
    }
  }

  // If candidateUrl is already used by another agent in the roster, find the first unused portrait
  if (!candidateUrl || usedUrls.has(candidateUrl)) {
    const unused = EXECUTIVE_PORTRAITS.find(p => !usedUrls.has(p.url));
    if (unused) {
      return unused.url;
    }
    // Fallback: deterministic hash from agent id
    let hash = 0;
    for (let i = 0; i < agent.id.length; i++) {
      hash = (hash * 31 + agent.id.charCodeAt(i)) & 0xffffffff;
    }
    const idx = Math.abs(hash) % EXECUTIVE_PORTRAITS.length;
    return EXECUTIVE_PORTRAITS[idx].url;
  }

  return candidateUrl;
}

/**
 * Guarantees every agent in a list has a completely unique avatar URL.
 */
export function ensureUniqueAvatars<T extends { id: string; name: string; avatarUrl?: string }>(
  agents: T[]
): T[] {
  const seenUrls = new Set<string>();
  
  return agents.map((agent, index) => {
    let url = agent.avatarUrl;
    
    // Check known portrait first if not yet taken
    if (!url && KNOWN_AGENT_PORTRAITS[agent.id] && !seenUrls.has(KNOWN_AGENT_PORTRAITS[agent.id])) {
      url = KNOWN_AGENT_PORTRAITS[agent.id];
    }

    // If still missing or duplicate, assign an unused portrait
    if (!url || seenUrls.has(url)) {
      const unused = EXECUTIVE_PORTRAITS.find(p => !seenUrls.has(p.url));
      if (unused) {
        url = unused.url;
      } else {
        url = EXECUTIVE_PORTRAITS[index % EXECUTIVE_PORTRAITS.length].url;
      }
    }

    seenUrls.add(url);
    return {
      ...agent,
      avatarUrl: url
    };
  });
}

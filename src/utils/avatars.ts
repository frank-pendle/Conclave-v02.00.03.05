// Local studio-grade 16:9 webcam portraits generated specifically for Conclave
// Zero external stock image hosts — resilient local assets + deterministic monogram studio fallbacks

import sarahWebcam from '../assets/images/webcam_sarah_cro_1796304789188.jpg';
import beppoWebcam from '../assets/images/webcam_beppo_ops_1796304792853.jpg';
import simoneWebcam from '../assets/images/webcam_simone_architect_1796304789332.jpg';
import miaWebcam from '../assets/images/webcam_mia_marketing_1796304791562.jpg';
import linusWebcam from '../assets/images/webcam_linus_cto_1796304794112.jpg';
import rachelWebcam from '../assets/images/webcam_rachel_cfo_1796304793815.jpg';

export interface ExecutivePortrait {
  id: string;
  url: string;
  label: string;
}

export const EXECUTIVE_PORTRAITS: ExecutivePortrait[] = [
  {
    id: 'sarah-portrait',
    url: sarahWebcam,
    label: 'Sarah · VP of Sales',
  },
  {
    id: 'beppo-portrait',
    url: beppoWebcam,
    label: 'Beppo · Global Operations',
  },
  {
    id: 'simone-portrait',
    url: simoneWebcam,
    label: 'Simone · Systems Architect',
  },
  {
    id: 'mia-portrait',
    url: miaWebcam,
    label: 'Mia · VP of Brand & Growth',
  },
  {
    id: 'linus-portrait',
    url: linusWebcam,
    label: 'Linus · Principal Engineer',
  },
  {
    id: 'rachel-portrait',
    url: rachelWebcam,
    label: 'Rachel · Chief Financial Officer',
  },
];

export const KNOWN_AGENT_PORTRAITS: Record<string, string> = {
  'sales-expert': sarahWebcam,
  'tholons-agent': beppoWebcam,
  'deloitte-si': simoneWebcam,
  'marketing-guru': miaWebcam,
  'tech-lead': linusWebcam,
  'cfo-agent': rachelWebcam,
};

/**
 * Checks if a stored URL was an old external Unsplash URL so we smoothly upgrade saved roster state to crisp local 16:9 studio portraits.
 */
export function isLegacyExternalAvatar(url?: string): boolean {
  if (!url) return false;
  return (
    url.includes('images.unsplash.com') ||
    url.includes('picsum.photos') ||
    url.includes('placeholder.com')
  );
}

/**
 * Computes clean monogram initials and studio accent gradient for camera-off or custom fallback states.
 */
export function getAgentMonogramProfile(agent: { id: string; name: string; role?: string }): {
  initials: string;
  gradientClass: string;
  accentHex: string;
} {
  const cleanName = (agent.name || 'Team Member').replace(/\(.*?\)/g, '').trim();
  const parts = cleanName.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || 'TM').toUpperCase();

  const palettes = [
    { gradientClass: 'from-[#1a3a5c] via-[#162a45] to-[#131314]', accentHex: '#8AB4F8' },
    { gradientClass: 'from-[#173d2e] via-[#132d22] to-[#131314]', accentHex: '#81C995' },
    { gradientClass: 'from-[#422c18] via-[#2d1f12] to-[#131314]', accentHex: '#FDD663' },
    { gradientClass: 'from-[#3b2038] via-[#271625] to-[#131314]', accentHex: '#F28B82' },
    { gradientClass: 'from-[#1d3540] via-[#15252d] to-[#131314]', accentHex: '#78D9EC' },
    { gradientClass: 'from-[#2d2647] via-[#1e1a30] to-[#131314]', accentHex: '#C58AF9' },
  ];

  let hash = 0;
  const key = `${agent.id}-${agent.name}`;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) & 0xffffffff;
  }
  const selected = palettes[Math.abs(hash) % palettes.length];
  return { initials, ...selected };
}

/**
 * Resolves a portrait URL for an agent. Custom agents beyond the 6 local studio portraits
 * either use their bespoke AI-generated data URL / custom portrait, or return undefined so
 * the authentic Google Meet monogram camera tile renders cleanly without duplicate faces.
 */
export function getUniqueAvatarForAgent(
  agent: { id: string; name: string; avatarUrl?: string; isCustom?: boolean },
  roster?: { id: string; avatarUrl?: string }[]
): string | undefined {
  const cleanCurrent = isLegacyExternalAvatar(agent.avatarUrl) ? undefined : agent.avatarUrl;

  // Preserve custom AI-generated data URLs or user portraits directly
  if (cleanCurrent && cleanCurrent.startsWith('data:image/')) {
    return cleanCurrent;
  }

  const otherRosterMembers = roster ? roster.filter(a => a.id !== agent.id) : [];
  const usedUrls = new Set(
    otherRosterMembers
      .map(a => (isLegacyExternalAvatar(a.avatarUrl) ? undefined : a.avatarUrl))
      .filter(Boolean)
  );

  if (cleanCurrent && !usedUrls.has(cleanCurrent)) {
    return cleanCurrent;
  }

  const knownUrl = KNOWN_AGENT_PORTRAITS[agent.id];
  if (knownUrl && !usedUrls.has(knownUrl)) {
    return knownUrl;
  }

  const lowerName = agent.name.toLowerCase();
  if (lowerName.includes('sarah') && !usedUrls.has(sarahWebcam)) return sarahWebcam;
  if (lowerName.includes('beppo') && !usedUrls.has(beppoWebcam)) return beppoWebcam;
  if (lowerName.includes('simone') && !usedUrls.has(simoneWebcam)) return simoneWebcam;
  if (lowerName.includes('mia') && !usedUrls.has(miaWebcam)) return miaWebcam;
  if (lowerName.includes('linus') && !usedUrls.has(linusWebcam)) return linusWebcam;
  if ((lowerName.includes('rachel') || lowerName.includes('cfo')) && !usedUrls.has(rachelWebcam)) {
    return rachelWebcam;
  }

  const unused = EXECUTIVE_PORTRAITS.find(p => !usedUrls.has(p.url));
  if (unused) {
    return unused.url;
  }

  // Beyond 6 slots without a generated data:image portrait -> clean Google Meet studio monogram tile
  return undefined;
}

/**
 * Upgrades legacy external URLs and guarantees zero duplicate faces across the roster.
 */
export function ensureUniqueAvatars<
  T extends { id: string; name: string; avatarUrl?: string; isCustom?: boolean }
>(agents: T[]): T[] {
  const seenUrls = new Set<string>();

  return agents.map(agent => {
    let url = isLegacyExternalAvatar(agent.avatarUrl) ? undefined : agent.avatarUrl;

    if (url && url.startsWith('data:image/')) {
      return { ...agent, avatarUrl: url };
    }

    if (!url && KNOWN_AGENT_PORTRAITS[agent.id] && !seenUrls.has(KNOWN_AGENT_PORTRAITS[agent.id])) {
      url = KNOWN_AGENT_PORTRAITS[agent.id];
    }

    if (url && seenUrls.has(url)) {
      url = undefined;
    }

    if (!url) {
      const unused = EXECUTIVE_PORTRAITS.find(p => !seenUrls.has(p.url));
      if (unused) {
        url = unused.url;
      }
    }

    if (url) {
      seenUrls.add(url);
    }

    return {
      ...agent,
      avatarUrl: url,
    };
  });
}

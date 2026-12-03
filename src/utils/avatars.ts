// Local studio-grade 16:9 webcam portraits generated specifically for Conclave
// Zero external stock image hosts — resilient local assets + bespoke gemini-nano-banana-2.1 portraits + monogram fallbacks

import sallyWebcam from '../assets/images/webcam_sally_cro_1796304789188.jpg';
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
    id: 'sally-portrait',
    url: sallyWebcam,
    label: 'Sally · VP of Sales',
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
  'sales-expert': sallyWebcam,
  'tholons-agent': beppoWebcam,
  'deloitte-si': simoneWebcam,
  'marketing-guru': miaWebcam,
  'tech-lead': linusWebcam,
  'cfo-agent': rachelWebcam,
};

/**
 * Checks if a stored URL was an old external URL or renamed asset path so saved roster state upgrades cleanly.
 */
export function isLegacyExternalAvatar(url?: string): boolean {
  if (!url) return false;
  return (
    url.includes('images.unsplash.com') ||
    url.includes('picsum.photos') ||
    url.includes('placeholder.com') ||
    url.includes('webcam_sarah_cro')
  );
}

/**
 * Computes clean monogram initials and studio accent gradient for camera-connecting or camera-off states.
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
 * Resolves a portrait URL for an agent. Custom specialists keep their bespoke AI-generated data:image portrait
 * (or render a clean Google Meet camera-connecting monogram while their portrait generates, avoiding duplicate faces).
 */
export function getUniqueAvatarForAgent(
  agent: { id: string; name: string; avatarUrl?: string; isCustom?: boolean },
  roster?: { id: string; avatarUrl?: string }[]
): string | undefined {
  const cleanCurrent = isLegacyExternalAvatar(agent.avatarUrl) ? undefined : agent.avatarUrl;

  if (cleanCurrent && cleanCurrent.startsWith('data:image/')) {
    return cleanCurrent;
  }

  const isCustom = Boolean(agent.isCustom || agent.id.startsWith('custom-'));
  const otherRosterMembers = roster ? roster.filter((a) => a.id !== agent.id) : [];
  const usedUrls = new Set(
    otherRosterMembers
      .map((a) => (isLegacyExternalAvatar(a.avatarUrl) ? undefined : a.avatarUrl))
      .filter(Boolean)
  );

  if (cleanCurrent && !usedUrls.has(cleanCurrent)) {
    return cleanCurrent;
  }

  if (isCustom) {
    // Custom specialists receive bespoke 16:9 gemini-nano-banana-2.1 portraits rather than reusing core colleague faces
    return undefined;
  }

  const knownUrl = KNOWN_AGENT_PORTRAITS[agent.id];
  if (knownUrl && !usedUrls.has(knownUrl)) {
    return knownUrl;
  }

  const lowerName = agent.name.toLowerCase();
  if (lowerName.includes('sally') && !usedUrls.has(sallyWebcam)) return sallyWebcam;
  if (lowerName.includes('beppo') && !usedUrls.has(beppoWebcam)) return beppoWebcam;
  if (lowerName.includes('simone') && !usedUrls.has(simoneWebcam)) return simoneWebcam;
  if (lowerName.includes('mia') && !usedUrls.has(miaWebcam)) return miaWebcam;
  if (lowerName.includes('linus') && !usedUrls.has(linusWebcam)) return linusWebcam;
  if ((lowerName.includes('rachel') || lowerName.includes('cfo')) && !usedUrls.has(rachelWebcam)) {
    return rachelWebcam;
  }

  const unused = EXECUTIVE_PORTRAITS.find((p) => !usedUrls.has(p.url));
  if (unused) {
    return unused.url;
  }

  return undefined;
}

/**
 * Upgrades legacy URLs and guarantees zero duplicate faces across the Conclave roster.
 */
export function ensureUniqueAvatars<
  T extends { id: string; name: string; avatarUrl?: string; isCustom?: boolean }
>(agents: T[]): T[] {
  const seenUrls = new Set<string>();

  return agents.map((agent) => {
    let url = isLegacyExternalAvatar(agent.avatarUrl) ? undefined : agent.avatarUrl;
    const isCustom = Boolean(agent.isCustom || agent.id.startsWith('custom-'));

    if (url && url.startsWith('data:image/')) {
      return { ...agent, avatarUrl: url };
    }

    if (isCustom) {
      if (url && !seenUrls.has(url)) {
        seenUrls.add(url);
        return { ...agent, avatarUrl: url };
      }
      return { ...agent, avatarUrl: undefined };
    }

    if (!url && KNOWN_AGENT_PORTRAITS[agent.id] && !seenUrls.has(KNOWN_AGENT_PORTRAITS[agent.id])) {
      url = KNOWN_AGENT_PORTRAITS[agent.id];
    }

    if (url && seenUrls.has(url)) {
      url = undefined;
    }

    if (!url) {
      const unused = EXECUTIVE_PORTRAITS.find((p) => !seenUrls.has(p.url));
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

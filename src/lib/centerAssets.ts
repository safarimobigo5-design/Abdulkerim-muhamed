import heroClassroomImg from '../assets/images/center_hero_classroom_1795945920495.jpg';
import liveStudioImg from '../assets/images/center_live_studio_1795945921388.jpg';
import libraryKitabImg from '../assets/images/center_library_kitab_1795945922927.jpg';
import hifzCircleImg from '../assets/images/center_hifz_circle_1795945923383.jpg';
import type { CenterPresetImageKey } from '../shared/types.ts';

export const CENTER_LOGO_URL = '/assets/aistudio/image_4244b55a_67f1412b.jpg';

export const CENTER_PRESET_IMAGES: Record<CenterPresetImageKey, string> = {
  hero_classroom: heroClassroomImg,
  live_studio: liveStudioImg,
  library_kitab: libraryKitabImg,
  hifz_circle: hifzCircleImg,
  logo: CENTER_LOGO_URL,
};

export function resolveCenterImage(
  customUrl?: string | null,
  preset: CenterPresetImageKey = 'hero_classroom'
): string {
  const clean = (customUrl ?? '').trim();
  if (clean && (clean.startsWith('https://') || clean.startsWith('http://') || clean.startsWith('/'))) {
    return clean;
  }
  return CENTER_PRESET_IMAGES[preset] || heroClassroomImg;
}

export function extractVideoEmbedInfo(
  rawUrl?: string | null
): { kind: 'youtube' | 'vimeo' | 'direct' | 'none'; src: string } {
  const clean = (rawUrl ?? '').trim();
  if (!clean) return { kind: 'none', src: '' };
  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return { kind: 'none', src: '' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { kind: 'none', src: '' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'youtu.be') {
    const vid = parsed.pathname.replace(/^\/+/, '').split('/')[0];
    if (/^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
      return { kind: 'youtube', src: `https://www.youtube.com/embed/${vid}?rel=0` };
    }
  }
  if (host.endsWith('youtube.com')) {
    const v = parsed.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
      return { kind: 'youtube', src: `https://www.youtube.com/embed/${v}?rel=0` };
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'shorts') && parts[1]) {
      const vid = parts[1];
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
        return { kind: 'youtube', src: `https://www.youtube.com/embed/${vid}?rel=0` };
      }
    }
  }
  if (host.endsWith('vimeo.com')) {
    const parts = parsed.pathname.split('/').filter(Boolean);
    const id = parts[parts.length - 1];
    if (id && /^\d{5,15}$/.test(id)) {
      return { kind: 'vimeo', src: `https://player.vimeo.com/video/${id}` };
    }
  }
  if (/\.(mp4|webm|m4v|mov)(\?.*)?$/i.test(parsed.pathname)) {
    return { kind: 'direct', src: parsed.toString() };
  }
  return { kind: 'none', src: '' };
}

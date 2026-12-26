// What's kept in this browser: the host's settings, the genres they added from a playlist,
// and where each song starts. Genres found by searching aren't kept.
import { t } from './i18n.js';

const KEY = 'snippet:';

export function read(name, fallback) {
  try { return JSON.parse(localStorage.getItem(KEY + name)) ?? fallback; } catch { return fallback; }
}

export function write(name, value) {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); } catch { /* private window: lasts for this visit */ }
}

const VIDEO = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})(?![\w-])/;
const LIST = /[?&]list=([\w-]{10,})/;

/** Read pasted YouTube links: { playlist } for a playlist, { videos } for songs, { error } if neither. */
export function parseLinks(text) {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  const videos = [...new Set(parts.map((p) => p.match(VIDEO)?.[1]).filter(Boolean))];
  const list = parts.map((p) => p.match(LIST)?.[1]).find(Boolean);
  // One link that names a playlist means the playlist, even if it also names a song in it.
  if (list && parts.length === 1) {
    if (/^(RD|UL|WL|LL)/.test(list)) return { error: t('links.mix') };
    return { playlist: list };
  }
  if (list && !videos.length) return { error: t('links.two') };
  if (videos.length) return { videos };
  return { error: t('links.none') };
}

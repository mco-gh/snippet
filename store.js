// What's kept in this browser: the host's settings, the genres they added from a playlist,
// and where each song starts. Genres found by searching aren't kept.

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
    if (/^(RD|UL|WL|LL)/.test(list)) return { error: 'YouTube makes that kind of list for each viewer, so it can’t be shared here. Paste an ordinary playlist (its link has “list=PL”).' };
    return { playlist: list };
  }
  if (list && !videos.length) return { error: 'Paste one playlist at a time.' };
  if (videos.length) return { videos };
  return { error: 'No YouTube links found. Paste a playlist link, or song links one per line.' };
}

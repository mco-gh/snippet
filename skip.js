// Where a song's music begins, from SponsorBlock (https://sponsor.ajay.app): a public
// database where people mark the parts of videos that aren't in the released song, such
// as talking, story scenes and silence. Its data is CC BY-NC-SA 4.0, so it's looked up
// when needed and not kept in this repo.

const API = 'https://sponsor.ajay.app/api/skipSegments/';
const known = new Map(); // video id -> promise of seconds

/** Seconds from the start of the video to its music: 0 if nobody has marked it. */
export function musicStart(id) {
  if (!known.has(id)) {
    known.set(id, ask(id).catch(() => { known.delete(id); return 0; })); // no answer: ask again next time
  }
  return known.get(id);
}

async function ask(id) {
  // Only the start of a hash of the video's id is sent, so SponsorBlock isn't told which video it is.
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id));
  const prefix = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 5);
  const res = await fetch(`${API}${prefix}?category=music_offtopic`, { signal: AbortSignal.timeout(4000) });
  if (res.status === 404) return 0; // nothing marked
  if (!res.ok) throw new Error(`SponsorBlock: ${res.status}`);
  const video = (await res.json()).find((v) => v.videoID === id);
  return leading(video?.segments ?? []);
}

/** The end of the marked part that opens the video, joining parts that follow on from each other. */
export function leading(segments) {
  let end = 0;
  const trusted = segments.filter((s) => s.locked || s.votes >= 0).sort((a, b) => a.segment[0] - b.segment[0]);
  for (const { segment: [from, to], videoDuration } of trusted) {
    if (from > end + 0.5) break;
    if (videoDuration && to > videoDuration - 20) break; // hardly any song would be left
    end = Math.max(end, to);
  }
  return end;
}

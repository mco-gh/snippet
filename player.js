// The YouTube player, and playing just the first few seconds of a song with it.
// YouTube's rules: the player must stay visible, at least 200x200, with nothing drawn over it.

let api = null;
function loadApi() {
  api ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { api = null; script.remove(); reject(new Error('Couldn’t reach YouTube. Check your connection and try again.')); };
    document.head.append(script);
  });
  return api;
}

const LONGEST_SILENCE = 30; // seconds
const PLAYING = 1, PAUSED = 2, CUED = 5;

export class SnippetPlayer {
  #yt; #timer = null; #waiting = null; #started = false; #asked = 0;
  #video = null; // what cueVideoById was last given
  #loaded = false; // has that arrived?

  listener = null; // a Listener, when silence shouldn't be counted

  /** @param on { error(code), progress(seconds), silence(), noSound(), stopped() } */
  constructor(on) { this.on = on; }

  async open(element) {
    if (this.#yt) return;
    const YT = await loadApi();
    this.#yt = await new Promise((resolve, reject) => {
      const slow = setTimeout(() => reject(new Error('YouTube’s player didn’t start. An ad or privacy blocker may be stopping it.')), 20000);
      const player = new YT.Player(element, {
        width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => { clearTimeout(slow); resolve(player); },
          onStateChange: ({ data }) => this.#changed(data),
          onError: ({ data }) => {
            this.#clear();
            if (this.#waiting) this.#waiting.reject(new Error('YouTube couldn’t open that playlist. It needs to be public or unlisted.'));
            else this.on.error(data);
          },
        },
      });
    });
  }

  /** The ids of the videos in a public or unlisted playlist. */
  async playlist(list) {
    try {
      await new Promise((resolve, reject) => {
        const slow = setTimeout(() => reject(new Error('YouTube didn’t send that playlist. It needs to be public or unlisted.')), 12000);
        this.#waiting = { resolve: () => { clearTimeout(slow); resolve(); }, reject: (err) => { clearTimeout(slow); reject(err); } };
        this.#yt.cuePlaylist({ listType: 'playlist', list });
      });
      return [...new Set(this.#yt.getPlaylist() ?? [])];
    } finally { this.#waiting = null; }
  }

  cue(id, start) {
    this.#clear();
    this.#loaded = false;
    this.#video = { videoId: id, startSeconds: start };
    this.#yt.cueVideoById(this.#video);
  }

  /** Start the video. Seeking in one that hasn't loaded yet is an error to YouTube, so that one's loaded to play. */
  #begin(start) {
    this.#video = { ...this.#video, startSeconds: start };
    if (!this.#loaded) { this.#yt.loadVideoById(this.#video); return; }
    this.#yt.seekTo(start, true);
    this.#yt.playVideo();
  }

  /** Play from `start` for `seconds`, then stop. */
  snippet(start, seconds) {
    this.#clear();
    this.#started = false;
    this.#asked = performance.now();
    if (this.listener) { this.#heardSnippet(start, seconds); return; }
    const yt = this.#yt;
    let from = null; // when the song itself began, once the player's clock is seen to move
    let last = null;
    this.#begin(start);
    this.#timer = setInterval(() => {
      const at = yt.getCurrentTime();
      const playing = yt.getPlayerState() === PLAYING && this.#fresh();
      if (!playing) {
        // Loading or an ad: hold the count where it is.
        if (from !== null) { last = performance.now() - from; from = null; }
        return;
      }
      if (from === null) {
        if (last !== null) from = performance.now() - last;
        else if (at > start && at < start + seconds + 3) from = performance.now() - (at - start) * 1000;
        else return;
      }
      const played = (performance.now() - from) / 1000;
      this.on.progress(Math.min(played, seconds));
      if (played >= seconds) { this.stop(); }
    }, 20);
  }

  /** The same, counting only the time when there's sound. */
  #heardSnippet(start, seconds) {
    const yt = this.#yt;
    let begun = false, played = 0, silent = 0, last = performance.now();
    this.listener.reset();
    this.#begin(start);
    this.#timer = setInterval(() => {
      const now = performance.now(), passed = (now - last) / 1000;
      last = now;
      if (yt.getPlayerState() !== PLAYING || !this.#fresh()) return; // loading or an ad
      const at = yt.getCurrentTime();
      begun ||= at > start && at < start + seconds + 3;
      if (!begun) return;
      if (this.listener.hears()) {
        silent = 0;
        played += passed;
        this.on.progress(Math.min(played, seconds));
        if (played >= seconds) this.stop();
      } else {
        silent += passed;
        this.on.silence();
        if (silent >= LONGEST_SILENCE) { this.stop(); this.on.noSound(); }
      }
    }, 20);
  }

  stop() {
    const was = this.#timer !== null;
    this.#clear();
    this.#yt?.pauseVideo();
    if (was) this.on.stopped();
  }

  /** Can the player's clock be trusted? Until it says it's playing, it may show the last video's time. */
  #fresh() { return this.#started || performance.now() - this.#asked > 1500; }

  #clear() { clearInterval(this.#timer); this.#timer = null; }

  #changed(state) {
    if (state === CUED) this.#waiting?.resolve();
    // Play was pressed while the song was still loading, and loading undid it: ask again.
    if (state === CUED && this.#timer !== null) { this.#started = false; this.#yt.loadVideoById(this.#video); return; }
    if (state === CUED) this.#loaded = true;
    if (state === PLAYING) this.#started = this.#loaded = true;
    // The host pressed pause on the video itself. Before the snippet starts, it's only
    // word of the last one stopping, which can come late.
    if (state === PAUSED && this.#started && this.#timer !== null) { this.#clear(); this.on.stopped(); }
  }
}

/** A song's title and channel, for songs the host added. */
export async function lookUp(id) {
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
  if (!res.ok) throw new Error('not available');
  const { title, author_name: artist } = await res.json();
  return { title, artist: artist.replace(/VEVO$| - Topic$/, '') };
}

// A pretend YouTube player, run in the page in place of YouTube's own script.
// It notes each stretch it plays in window.played: { id, from, to }, in seconds.
// Like the real one, it takes a moment to load a video, and until then: Play is undone when
// the video arrives, seeking on a new player is error 2, and its clock shows the last video's time.
module.exports = function pretendYouTube({ blocked, playlists, silentUntil }) {
  const PLAYING = 1, PAUSED = 2, CUED = 5, LOADING = 100, STARTING = 60;
  window.played = [];
  class Player {
    constructor(element, { events }) {
      this.events = events;
      this.state = -1; this.at = 0; this.since = null; this.video = null; this.arrived = false;
      element.textContent = 'Pretend YouTube player';
      setTimeout(() => events.onReady({ target: this }), 20);
    }
    tell(state) { this.state = state; this.events.onStateChange({ data: state }); }
    halt() {
      if (this.since === null) return;
      this.at = this.getCurrentTime();
      this.since = null;
      window.played.push({ id: this.video.videoId, from: this.from, to: this.at });
    }
    load(video, then) {
      this.halt();
      clearTimeout(this.timer);
      this.arrived = false;
      this.video = video;
      this.timer = setTimeout(() => {
        if (blocked.includes(video.videoId)) { this.events.onError({ data: 150 }); return; }
        this.arrived = this.everArrived = true;
        this.at = video.startSeconds ?? 0;
        then();
      }, LOADING);
    }
    cueVideoById(video) { this.load(video, () => this.tell(CUED)); }
    loadVideoById(video) { this.load(video, () => { this.state = -1; this.playVideo(); }); }
    cuePlaylist({ list }) {
      setTimeout(() => {
        if (!playlists[list]) { this.events.onError({ data: 2 }); return; }
        this.list = playlists[list];
        this.tell(CUED);
      }, LOADING);
    }
    getPlaylist() { return this.list; }
    seekTo(at) {
      if (!this.everArrived) { this.events.onError({ data: 2 }); return; }
      if (!this.arrived) return;
      this.halt();
      this.at = at;
    }
    playVideo() {
      if (!this.arrived) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.from = this.at;
        this.since = performance.now();
        this.tell(PLAYING);
      }, STARTING);
    }
    pauseVideo() {
      if (!this.arrived) return;
      clearTimeout(this.timer);
      this.halt();
      setTimeout(() => this.tell(PAUSED), 30); // it stops at once, but says so late
    }
    getCurrentTime() { return this.since === null ? this.at : this.at + (performance.now() - this.since) / 1000; }
    getPlayerState() { return this.state; }
  }

  // Sharing the tab: a tone that can only be heard while a video is past its silent opening.
  if (silentUntil !== undefined) {
    let player;
    const Real = Player;
    Player = class extends Real { constructor(...args) { super(...args); player = this; } };
    navigator.mediaDevices.getDisplayMedia = async () => {
      if (silentUntil === 'refused') throw new DOMException('Permission denied', 'NotAllowedError');
      const audio = new AudioContext();
      const out = audio.createMediaStreamDestination(), volume = audio.createGain(), tone = audio.createOscillator();
      volume.gain.value = 0;
      tone.connect(volume).connect(out);
      tone.start();
      setInterval(() => { volume.gain.value = player.state === PLAYING && player.getCurrentTime() >= silentUntil ? 0.3 : 0; }, 5);
      return out.stream;
    };
  }
  window.YT = { Player };
  window.onYouTubeIframeAPIReady();
};

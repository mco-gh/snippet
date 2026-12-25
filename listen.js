// Hearing whether this tab is making a sound, so that silence isn't counted.
// A page can't read the sound of a YouTube video, so the host shares the tab with
// itself. Only the loudness is measured: nothing is recorded or sent anywhere.

const QUIET = -50; // dB below full volume that counts as silence
const HOLD = 250;  // ms: the short gaps between notes are still music

/** Chrome and Edge on a computer. Other browsers can't share a tab's sound. */
export const canListen = Boolean(navigator.mediaDevices?.getDisplayMedia
  && navigator.mediaDevices.getSupportedConstraints().suppressLocalAudioPlayback);

export class Listener {
  #stream; #context; #meter; #samples; #lastSound = -Infinity;

  /** Ask to share this tab. Call it from a click. `onEnd` runs if the host stops sharing. */
  async start(onEnd) {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true, // Chrome won't share the sound alone
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
      preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', systemAudio: 'exclude',
    });
    const [sound] = stream.getAudioTracks();
    if (!sound) {
      for (const track of stream.getTracks()) track.stop();
      throw new Error('The tab was shared without its sound. Try again with “Also share tab audio” switched on.');
    }
    this.#stream = stream;
    for (const track of stream.getTracks()) track.addEventListener('ended', () => { this.stop(); onEnd(); });
    this.#context = new AudioContext();
    await this.#context.resume();
    this.#meter = this.#context.createAnalyser();
    this.#meter.fftSize = 2048;
    this.#samples = new Float32Array(this.#meter.fftSize);
    this.#context.createMediaStreamSource(new MediaStream([sound])).connect(this.#meter);
  }

  stop() {
    for (const track of this.#stream?.getTracks() ?? []) track.stop();
    this.#context?.close();
    this.#stream = this.#context = null;
  }

  /** Forget what was heard before, at the start of a snippet. */
  reset() { this.#lastSound = -Infinity; }

  /** Is there sound now, or was there a moment ago? */
  hears() {
    this.#meter.getFloatTimeDomainData(this.#samples);
    let sum = 0;
    for (const s of this.#samples) sum += s * s;
    const loudness = 10 * Math.log10(sum / this.#samples.length || 1e-12);
    if (loudness > QUIET) this.#lastSound = performance.now();
    return performance.now() - this.#lastSound < HOLD;
  }
}

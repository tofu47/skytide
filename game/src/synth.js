// Every sound SKYTIDE makes is built from oscillators and filtered noise at the moment it is
// heard: the thump of a mined block, the clack of a placed one, crystal chimes, the long whoosh
// of the flip, and the win or loss stings. No audio files, and the context starts on a click.

export class Synth {
  constructor() {
    this.audio = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  /** Create or wake the audio context. Safe to call from every sound. */
  boot() {
    if (!this.audio) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      this.audio = new Ctor();
      this.master = this.audio.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.audio.destination);
      const length = Math.floor(this.audio.sampleRate * 1.2);
      this.noiseBuffer = this.audio.createBuffer(1, length, this.audio.sampleRate);
      const channel = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) channel[i] = Math.random() * 2 - 1;
    }
    if (this.audio.state === 'suspended') this.audio.resume().catch(() => {});
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  tone(freq, seconds, shape = 'sine', level = 0.2, delay = 0, endFreq = null) {
    if (!this.boot()) return;
    const start = this.audio.currentTime + delay;
    const osc = this.audio.createOscillator();
    const amp = this.audio.createGain();
    osc.type = shape;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + seconds);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(level, start + Math.min(0.02, seconds * 0.2));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  hiss(seconds, freq, level, delay = 0, sweep = null, resonance = 0.9) {
    if (!this.boot()) return;
    const start = this.audio.currentTime + delay;
    const source = this.audio.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = this.audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = resonance;
    filter.frequency.setValueAtTime(freq, start);
    if (sweep !== null) filter.frequency.exponentialRampToValueAtTime(Math.max(40, sweep), start + seconds);
    const amp = this.audio.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(level, start + Math.min(0.03, seconds * 0.25));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter).connect(amp).connect(this.master);
    source.start(start);
    source.stop(start + seconds + 0.03);
  }

  breakBlock(kind, shard) {
    if (shard) {
      this.chime(0);
      this.hiss(0.2, 2500, 0.1, 0, 1150, 3);
      return;
    }
    const pitches = { 1: 240, 2: 180, 3: 320, 4: 210, 5: 260 };
    const pitch = pitches[kind] ?? 200;
    this.hiss(0.16, 720, 0.2, 0, 170, 0.7);
    this.tone(pitch, 0.16, 'triangle', 0.22, 0, pitch * 0.55);
    this.tone(pitch * 1.9, 0.05, 'square', 0.045);
  }

  build() {
    this.hiss(0.08, 1350, 0.14, 0, 480, 1.2);
    this.tone(320, 0.07, 'square', 0.075, 0, 250);
  }

  chime(step = 0) {
    const base = 880 * Math.pow(2, step / 12);
    this.tone(base, 0.5, 'sine', 0.18);
    this.tone(base * 1.5, 0.45, 'sine', 0.11, 0.05);
    this.tone(base * 2, 0.4, 'sine', 0.07, 0.1);
    this.hiss(0.12, 4200, 0.05, 0, 3200, 2.5);
  }

  tideFlip() {
    this.hiss(1.9, 260, 0.38, 0, 2300, 0.5);
    this.hiss(1.4, 1800, 0.15, 0.15, 180, 0.6);
    this.tone(70, 1.6, 'sine', 0.34, 0, 28);
    this.tone(220, 1.2, 'triangle', 0.09, 0.1, 840);
    this.chime(7);
  }

  hurt() {
    this.tone(220, 0.35, 'sawtooth', 0.17, 0, 70);
    this.hiss(0.2, 400, 0.15, 0, 120, 0.8);
  }

  victory() {
    const run = [0, 4, 7, 12, 16, 19, 24];
    run.forEach((note, i) => {
      const freq = 523.25 * Math.pow(2, note / 12);
      this.tone(freq, 0.6, 'triangle', 0.15, i * 0.11);
      this.tone(freq * 2, 0.5, 'sine', 0.055, i * 0.11);
    });
    this.hiss(1.3, 3000, 0.07, 0.2, 600, 0.5);
  }

  defeat() {
    this.tone(300, 0.7, 'sawtooth', 0.18, 0, 60);
    this.tone(200, 0.9, 'triangle', 0.15, 0.15, 50);
  }

  click() {
    this.tone(650, 0.05, 'square', 0.05, 0, 430);
  }
}

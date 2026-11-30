// Every sound SKYTIDE makes is synthesised here with WebAudio oscillators and filtered noise:
// the mine thock, the place click, the crystal chime, the flip whoosh and the hurt/win stings.
// No audio files are loaded, and the context only starts on the player's first gesture.

export class Synth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return false;
      this.ctx = new AudioCtor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
      const length = Math.floor(this.ctx.sampleRate * 1.2);
      this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.55;
  }

  tone(freq, duration, type = 'sine', gain = 0.2, when = 0, endFreq = null) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.02, duration * 0.2));
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  burst(duration, frequency, gain, when = 0, sweep = null, q = 0.9) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(frequency, t0);
    if (sweep !== null) filter.frequency.exponentialRampToValueAtTime(Math.max(40, sweep), t0 + duration);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.03, duration * 0.25));
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(filter).connect(amp).connect(this.master);
    src.start(t0);
    src.stop(t0 + duration + 0.03);
  }

  mine(id, crystal) {
    if (crystal) {
      this.chime(0);
      this.burst(0.18, 2600, 0.1, 0, 1200, 3);
      return;
    }
    const pitch = [140, 180, 240, 320, 210, 260, 380][id] ?? 200;
    this.burst(0.16, 700, 0.22, 0, 180, 0.7);
    this.tone(pitch, 0.16, 'triangle', 0.24, 0, pitch * 0.55);
    this.tone(pitch * 1.9, 0.05, 'square', 0.05);
  }

  place() {
    this.burst(0.08, 1400, 0.14, 0, 500, 1.2);
    this.tone(330, 0.07, 'square', 0.08, 0, 260);
  }

  chime(step = 0) {
    const base = 880 * Math.pow(2, step / 12);
    this.tone(base, 0.5, 'sine', 0.2, 0);
    this.tone(base * 1.5, 0.45, 'sine', 0.12, 0.05);
    this.tone(base * 2, 0.4, 'sine', 0.08, 0.1);
    this.burst(0.12, 4200, 0.06, 0, 3200, 2.5);
  }

  flip() {
    // A long airy whoosh, a sub drop, and a bright chime as the sky turns over.
    this.burst(1.9, 260, 0.4, 0, 2400, 0.5);
    this.burst(1.5, 1800, 0.16, 0.15, 180, 0.6);
    this.tone(70, 1.6, 'sine', 0.35, 0, 28);
    this.tone(220, 1.2, 'triangle', 0.1, 0.1, 880);
    this.chime(7);
  }

  hurt() {
    this.tone(220, 0.35, 'sawtooth', 0.18, 0, 70);
    this.burst(0.2, 400, 0.16, 0, 120, 0.8);
  }

  win() {
    const notes = [0, 4, 7, 12, 16, 19, 24];
    notes.forEach((n, i) => {
      this.tone(523.25 * Math.pow(2, n / 12), 0.6, 'triangle', 0.16, i * 0.11);
      this.tone(523.25 * Math.pow(2, n / 12) * 2, 0.5, 'sine', 0.06, i * 0.11);
    });
    this.burst(1.4, 3000, 0.08, 0.2, 600, 0.5);
  }

  lose() {
    this.tone(300, 0.7, 'sawtooth', 0.2, 0, 60);
    this.tone(200, 0.9, 'triangle', 0.16, 0.15, 50);
  }

  click() {
    this.tone(660, 0.05, 'square', 0.06, 0, 440);
  }
}

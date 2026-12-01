// All sound is synthesized live with WebAudio: no audio files, no network.
// A tiny step sequencer plays a bass pulse under the action; every effect is one
// short oscillator or noise burst so a sound never blocks the frame that asked for it.
export class SoundBank {
  constructor() {
    this.context = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this.musicTimer = null;
    this.step = 0;
    // A minor-key bass walk the sequencer cycles through, one note per eighth beat.
    this.bassLine = [55, 0, 55, 65.41, 55, 0, 49, 58.27, 55, 0, 55, 65.41, 73.42, 65.41, 58.27, 49];
  }

  ensure() {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.context = new AudioContext();
    this.master = this.context.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.context.destination);
    this.musicGain = this.context.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, duration, type, volume, slideTo) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  noise(duration, volume, lowpass) {
    if (!this.context || this.muted) return;
    const now = this.context.currentTime;
    const length = Math.max(1, Math.floor(this.context.sampleRate * duration));
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(now);
  }

  shoot() { this.tone(880, 0.08, 'square', 0.08, 220); }
  hit() { this.noise(0.12, 0.25, 900); }
  explode() { this.noise(0.35, 0.4, 500); this.tone(160, 0.3, 'sine', 0.3, 40); }
  pickup() { this.tone(660, 0.09, 'sine', 0.2); setTimeout(() => this.tone(990, 0.14, 'sine', 0.2), 70); }
  hurt() { this.tone(220, 0.4, 'sawtooth', 0.3, 55); this.noise(0.3, 0.3, 700); }
  waveHorn() { this.tone(196, 0.25, 'triangle', 0.25); setTimeout(() => this.tone(294, 0.35, 'triangle', 0.25), 160); }
  nova() { this.noise(0.7, 0.5, 2400); this.tone(110, 0.6, 'sine', 0.35, 30); }
  gameOver() {
    [392, 311, 262, 196].forEach((freq, i) => setTimeout(() => this.tone(freq, 0.4, 'triangle', 0.25), i * 220));
  }

  startMusic() {
    this.ensure();
    if (!this.context || this.musicTimer) return;
    this.musicTimer = setInterval(() => {
      if (this.muted) return;
      const freq = this.bassLine[this.step % this.bassLine.length];
      this.step++;
      if (freq > 0 && this.context) {
        const now = this.context.currentTime;
        const osc = this.context.createOscillator();
        const gain = this.context.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.5, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.24);
      }
    }, 150);
  }
}

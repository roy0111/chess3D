export const SOUND_PACKS = [
  { id: 'cinematic', name: 'Cinematic Crush', desc: 'Deep weighted impact + resonant crystalline shatter' },
  { id: 'classic', name: 'Classic Wood', desc: 'Authentic wooden chess taps & crisp stone captures' },
  { id: 'cyber', name: 'Cyber Synth', desc: 'Futuristic laser glides, bass drop & synth fanfare' },
  { id: 'crystal', name: 'Crystal Prism', desc: 'Harmonic glass chimes & sparkling crystal crush' },
];

export class SoundManager {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.72;
    this.pack = 'cinematic';
  }

  _ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _createNoiseBuffer(ctx, durationSec) {
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _tone(ctx, { type = 'sine', freqStart, freqEnd, duration, gainPeak, delay = 0 }) {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    const peak = Math.max(0.0001, gainPeak * this.volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.014, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _noiseBurst(ctx, { filterType = 'bandpass', freq = 1200, Q = 1.2, duration = 0.15, gainPeak = 0.3, delay = 0 }) {
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(ctx, duration);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.setValueAtTime(Q, now);

    const gain = ctx.createGain();
    const peak = Math.max(0.0001, gainPeak * this.volume);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playHover() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (this.pack === 'crystal') {
      this._tone(ctx, { type: 'sine', freqStart: 1480, freqEnd: 1760, duration: 0.045, gainPeak: 0.055 });
    } else if (this.pack === 'cyber') {
      this._tone(ctx, { type: 'triangle', freqStart: 680, freqEnd: 880, duration: 0.04, gainPeak: 0.05 });
    } else {
      this._tone(ctx, { type: 'sine', freqStart: 560, freqEnd: 720, duration: 0.04, gainPeak: 0.045 });
    }
  }

  playSelect() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (this.pack === 'cyber') {
      this._tone(ctx, { type: 'triangle', freqStart: 540, freqEnd: 820, duration: 0.07, gainPeak: 0.16 });
    } else if (this.pack === 'crystal') {
      this._tone(ctx, { type: 'sine', freqStart: 1320, freqEnd: 1560, duration: 0.09, gainPeak: 0.15 });
    } else if (this.pack === 'classic') {
      this._tone(ctx, { type: 'triangle', freqStart: 320, freqEnd: 190, duration: 0.055, gainPeak: 0.18 });
    } else {
      this._tone(ctx, { type: 'sine', freqStart: 480, freqEnd: 660, duration: 0.07, gainPeak: 0.16 });
    }
  }

  playMove() {
    const ctx = this._ensureContext();
    if (!ctx) return;

    if (this.pack === 'classic') {
      this._tone(ctx, { type: 'triangle', freqStart: 220, freqEnd: 95, duration: 0.09, gainPeak: 0.35 });
      this._noiseBurst(ctx, { filterType: 'bandpass', freq: 950, Q: 2.0, duration: 0.06, gainPeak: 0.28 });
    } else if (this.pack === 'cyber') {
      this._tone(ctx, { type: 'sawtooth', freqStart: 260, freqEnd: 520, duration: 0.11, gainPeak: 0.14 });
      this._tone(ctx, { type: 'sine', freqStart: 150, freqEnd: 75, duration: 0.12, gainPeak: 0.25 });
    } else if (this.pack === 'crystal') {
      this._tone(ctx, { type: 'sine', freqStart: 880, freqEnd: 1174, duration: 0.16, gainPeak: 0.2 });
      this._tone(ctx, { type: 'triangle', freqStart: 1760, freqEnd: 1318, duration: 0.14, gainPeak: 0.1, delay: 0.03 });
    } else {
      // Cinematic weighted slide + thud
      this._tone(ctx, { type: 'sine', freqStart: 180, freqEnd: 62, duration: 0.14, gainPeak: 0.38 });
      this._noiseBurst(ctx, { filterType: 'lowpass', freq: 720, Q: 1.0, duration: 0.09, gainPeak: 0.22 });
    }
  }

  /**
   * Dramatic capture / CRUSH sound effect!
   */
  playCrush() {
    const ctx = this._ensureContext();
    if (!ctx) return;

    if (this.pack === 'classic') {
      this._tone(ctx, { type: 'triangle', freqStart: 280, freqEnd: 68, duration: 0.18, gainPeak: 0.52 });
      this._noiseBurst(ctx, { filterType: 'bandpass', freq: 1400, Q: 1.5, duration: 0.14, gainPeak: 0.42 });
      this._tone(ctx, { type: 'triangle', freqStart: 420, freqEnd: 110, duration: 0.12, gainPeak: 0.28, delay: 0.045 });
    } else if (this.pack === 'cyber') {
      this._tone(ctx, { type: 'sawtooth', freqStart: 420, freqEnd: 48, duration: 0.34, gainPeak: 0.32 });
      this._tone(ctx, { type: 'sine', freqStart: 130, freqEnd: 34, duration: 0.38, gainPeak: 0.5 });
      this._noiseBurst(ctx, { filterType: 'highpass', freq: 1800, Q: 0.8, duration: 0.25, gainPeak: 0.36 });
      this._tone(ctx, { type: 'square', freqStart: 920, freqEnd: 310, duration: 0.16, gainPeak: 0.14, delay: 0.05 });
    } else if (this.pack === 'crystal') {
      // Shimmering crystal shatter
      this._tone(ctx, { type: 'sine', freqStart: 190, freqEnd: 60, duration: 0.22, gainPeak: 0.35 });
      const freqs = [1567, 2093, 2637, 3136, 1760];
      freqs.forEach((f, idx) => {
        this._tone(ctx, {
          type: 'sine',
          freqStart: f,
          freqEnd: f * 0.88,
          duration: 0.22,
          gainPeak: 0.16,
          delay: idx * 0.025,
        });
      });
      this._noiseBurst(ctx, { filterType: 'highpass', freq: 3400, Q: 1.4, duration: 0.26, gainPeak: 0.34 });
    } else {
      // Cinematic Crush: sub-bass slam + metallic shatter cascade
      this._tone(ctx, { type: 'sine', freqStart: 145, freqEnd: 36, duration: 0.36, gainPeak: 0.58 });
      this._tone(ctx, { type: 'triangle', freqStart: 280, freqEnd: 72, duration: 0.24, gainPeak: 0.34 });
      this._noiseBurst(ctx, { filterType: 'bandpass', freq: 1900, Q: 0.9, duration: 0.28, gainPeak: 0.44 });
      [1180, 1620, 2240].forEach((f, i) => {
        this._tone(ctx, {
          type: 'sine',
          freqStart: f,
          freqEnd: f * 0.72,
          duration: 0.18,
          gainPeak: 0.13,
          delay: 0.03 + i * 0.03,
        });
      });
    }
  }

  playCastle() {
    this.playMove();
    setTimeout(() => this.playMove(), 145);
  }

  playCheck() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const notes = this.pack === 'cyber' ? [660, 880, 660] : [587.33, 880];
    notes.forEach((n, idx) => {
      this._tone(ctx, {
        type: this.pack === 'cyber' ? 'sawtooth' : 'triangle',
        freqStart: n,
        freqEnd: n * 1.02,
        duration: 0.2,
        gainPeak: 0.24,
        delay: idx * 0.11,
      });
    });
  }

  playPromotion() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) => {
      this._tone(ctx, {
        type: 'triangle',
        freqStart: n,
        freqEnd: n,
        duration: 0.24,
        gainPeak: 0.22,
        delay: idx * 0.075,
      });
    });
  }

  playGameOver(isVictory = true) {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const seq = isVictory ? [523.25, 659.25, 783.99, 1046.5] : [392, 349.23, 311.13, 261.63];
    seq.forEach((n, idx) => {
      this._tone(ctx, {
        type: 'triangle',
        freqStart: n,
        freqEnd: n,
        duration: 0.42,
        gainPeak: 0.24,
        delay: idx * 0.12,
      });
    });
  }

  playIllegal() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    this._tone(ctx, { type: 'sawtooth', freqStart: 155, freqEnd: 115, duration: 0.13, gainPeak: 0.15 });
  }
}


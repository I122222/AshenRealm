type MusicIntensity =
  | 'ambient'
  | 'combat'
  | 'boss'
  | 'forest_ambient'
  | 'forest_combat'
  | 'saint_boss'
  | 'silent';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private droneOsc: OscillatorNode | null = null;
  private droneSubOsc: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private muted = false;
  private volume = 0.65;
  private unlocked = false;
  private intensity: MusicIntensity = 'silent';
  private musicStepTimer: number | null = null;
  private stepIdx = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined' || !this.unlocked) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.16;
      this.musicGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  unlock(): void {
    this.unlocked = true;
    this.ensureContext();
  }

  setConfig(muted: boolean, volume: number): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setMusicIntensity(mode: MusicIntensity): void {
    if (this.intensity === mode) return;
    this.intensity = mode;

    if (mode === 'silent') {
      this.stopMusicLoop();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;

    if (!this.droneOsc) {
      this.droneFilter = ctx.createBiquadFilter();
      this.droneFilter.type = 'lowpass';
      this.droneFilter.frequency.value = 260;
      this.droneFilter.connect(this.musicGain);

      this.droneOsc = ctx.createOscillator();
      this.droneOsc.type = 'sawtooth';
      this.droneOsc.frequency.value = 55; // A1
      const dGain = ctx.createGain();
      dGain.gain.value = 0.18;
      this.droneOsc.connect(dGain);
      dGain.connect(this.droneFilter);
      this.droneOsc.start();

      this.droneSubOsc = ctx.createOscillator();
      this.droneSubOsc.type = 'triangle';
      this.droneSubOsc.frequency.value = 82.41; // E2
      const sGain = ctx.createGain();
      sGain.gain.value = 0.14;
      this.droneSubOsc.connect(sGain);
      sGain.connect(this.droneFilter);
      this.droneSubOsc.start();
    }

    const isForest = mode === 'forest_ambient' || mode === 'forest_combat' || mode === 'saint_boss';
    if (this.droneOsc && this.droneSubOsc) {
      this.droneOsc.frequency.setTargetAtTime(isForest ? 73.42 : 55, ctx.currentTime, 0.45);
      this.droneSubOsc.frequency.setTargetAtTime(isForest ? 110 : 82.41, ctx.currentTime, 0.45);
    }

    if (this.droneFilter) {
      const targetFreq =
        mode === 'boss'
          ? 520
          : mode === 'saint_boss'
          ? 460
          : mode === 'combat'
          ? 380
          : mode === 'forest_combat'
          ? 350
          : mode === 'forest_ambient'
          ? 260
          : 220;
      this.droneFilter.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.35);
    }

    if (this.musicStepTimer === null) {
      this.musicStepTimer = window.setInterval(() => this.tickMusicPhrase(), 650);
    }
  }

  private stopMusicLoop(): void {
    if (this.musicStepTimer !== null) {
      window.clearInterval(this.musicStepTimer);
      this.musicStepTimer = null;
    }
    if (this.droneOsc) {
      try {
        this.droneOsc.stop();
        this.droneOsc.disconnect();
      } catch {
        // ignore
      }
      this.droneOsc = null;
    }
    if (this.droneSubOsc) {
      try {
        this.droneSubOsc.stop();
        this.droneSubOsc.disconnect();
      } catch {
        // ignore
      }
      this.droneSubOsc = null;
    }
  }

  private tickMusicPhrase(): void {
    if (this.muted || this.intensity === 'silent' || !this.ctx || !this.musicGain) return;
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    const scaleAmbient = [220, 261.63, 293.66, 329.63, 392.0, 440]; // A minor pentatonic
    const scaleBoss = [110, 116.54, 146.83, 164.81, 196.0, 220]; // Phrygian dark boss pulse
    const scaleForest = [293.66, 349.23, 440.0, 493.88, 587.33, 659.25]; // D Dorian mist
    const scaleSaint = [146.83, 155.56, 174.61, 220.0, 233.08, 293.66]; // Deep Rootbound Saint
    this.stepIdx = (this.stepIdx + 1) % 16;

    if (this.intensity === 'boss') {
      const freq = scaleBoss[this.stepIdx % scaleBoss.length];
      this.playTone(freq, 0.28, 'sawtooth', 0.12, this.musicGain, 480);
      if (this.stepIdx % 2 === 0) {
        this.playTone(55, 0.18, 'triangle', 0.22, this.musicGain, 180);
      }
    } else if (this.intensity === 'saint_boss') {
      const freq = scaleSaint[(this.stepIdx * 2) % scaleSaint.length];
      this.playTone(freq, 0.36, 'triangle', 0.14, this.musicGain, 540);
      if (this.stepIdx % 2 === 0) {
        this.playTone(73.42, 0.25, 'sawtooth', 0.16, this.musicGain, 220);
      }
    } else if (this.intensity === 'combat') {
      if (this.stepIdx % 2 === 0) {
        const freq = scaleAmbient[(this.stepIdx * 3) % scaleAmbient.length];
        this.playTone(freq * 0.5, 0.35, 'triangle', 0.1, this.musicGain, 600);
      }
    } else if (this.intensity === 'forest_combat') {
      if (this.stepIdx % 2 === 0) {
        const freq = scaleForest[(this.stepIdx * 3) % scaleForest.length];
        this.playTone(freq * 0.5, 0.42, 'triangle', 0.1, this.musicGain, 760);
      }
    } else if (this.intensity === 'forest_ambient') {
      if (this.stepIdx % 3 === 0) {
        const freq = scaleForest[this.stepIdx % scaleForest.length];
        this.playTone(freq, 1.5, 'sine', 0.075, this.musicGain, 1100);
      }
    } else {
      if (this.stepIdx % 4 === 0) {
        const freq = scaleAmbient[(this.stepIdx / 4) % scaleAmbient.length];
        this.playTone(freq, 1.4, 'sine', 0.08, this.musicGain, 900);
      }
    }
    void now;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    peakGain: number,
    dest?: AudioNode | null,
    filterHz = 2400,
    slideToFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted) return;
    const target = dest ?? this.masterGain;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideToFreq), now + duration);
    }

    filter.type = 'lowpass';
    filter.frequency.value = filterHz;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(target);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private jitter(base: number): number {
    return base * (0.92 + Math.random() * 0.16);
  }

  playJump(isDouble = false): void {
    this.playTone(this.jitter(isDouble ? 290 : 210), 0.12, 'triangle', 0.16, null, 1200, isDouble ? 460 : 340);
  }

  playLand(): void {
    this.playTone(this.jitter(95), 0.08, 'sine', 0.14, null, 340, 50);
  }

  playDash(): void {
    this.playTone(this.jitter(360), 0.14, 'sawtooth', 0.11, null, 950, 120);
  }

  playSlash(comboStep = 0): void {
    const base = 320 + comboStep * 55;
    this.playTone(this.jitter(base), 0.1, 'sawtooth', 0.14, null, 1600, 140);
  }

  playHeavySlash(): void {
    this.playTone(this.jitter(190), 0.24, 'sawtooth', 0.22, null, 1100, 68);
  }

  playHit(isCrit = false): void {
    this.playTone(this.jitter(isCrit ? 150 : 110), 0.14, 'square', isCrit ? 0.24 : 0.18, null, 720, 48);
    if (isCrit) {
      this.playTone(620, 0.18, 'triangle', 0.14, null, 2200, 880);
    }
  }

  playParryClang(): void {
    this.playTone(880, 0.25, 'triangle', 0.28, null, 4000, 1320);
    this.playTone(1318, 0.32, 'sine', 0.2, null, 4500);
  }

  playPlayerHurt(): void {
    this.playTone(145, 0.22, 'sawtooth', 0.24, null, 580, 58);
  }

  playSpiritBolt(): void {
    this.playTone(this.jitter(540), 0.16, 'sine', 0.15, null, 2200, 260);
  }

  playUltimate(): void {
    this.playTone(110, 0.55, 'sawtooth', 0.26, null, 1400, 440);
    this.playTone(440, 0.65, 'triangle', 0.2, null, 2800, 880);
  }

  playHeal(): void {
    this.playTone(440, 0.22, 'sine', 0.16, null, 2600, 660);
    setTimeout(() => this.playTone(659.25, 0.28, 'sine', 0.14, null, 2600, 880), 75);
  }

  playTelegraph(): void {
    this.playTone(this.jitter(410), 0.18, 'triangle', 0.1, null, 1500, 560);
  }

  playShrineRest(): void {
    const notes = [293.66, 369.99, 440, 587.33];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.55, 'sine', 0.14, null, 2200), idx * 90);
    });
  }

  playVictory(): void {
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.65, 'triangle', 0.18, null, 2800), idx * 120);
    });
  }

  playDefeat(): void {
    const notes = [220, 196, 164.81, 130.81];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.5, 'sawtooth', 0.15, null, 700), idx * 160);
    });
  }

  playGrapple(): void {
    this.playTone(this.jitter(520), 0.16, 'sine', 0.18, null, 2800, 960);
    this.playTone(this.jitter(310), 0.14, 'triangle', 0.12, null, 1800, 720);
  }

  playAntidote(): void {
    this.playTone(480, 0.18, 'sine', 0.16, null, 2600, 740);
    setTimeout(() => this.playTone(720, 0.24, 'triangle', 0.13, null, 3000, 1080), 65);
  }

  playShieldCrack(): void {
    this.playTone(this.jitter(380), 0.15, 'square', 0.22, null, 1400, 140);
    this.playTone(this.jitter(190), 0.2, 'sawtooth', 0.18, null, 950, 90);
  }
}

export const soundEngine = new SoundEngine();

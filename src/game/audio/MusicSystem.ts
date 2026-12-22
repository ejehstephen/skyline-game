import type { AudioBusManager } from './AudioBus';

export type MusicState =
  | 'exploration'
  | 'detected'
  | 'combat'
  | 'boss'
  | 'victory';

export const MUSIC_STEM_FILES: Record<MusicState, readonly string[]> = {
  exploration: [
    '/audio/music/exploration.ogg',
    '/audio/music/exploration.mp3',
    '/audio/music/exploration.wav',
  ],
  detected: [
    '/audio/music/detected.ogg',
    '/audio/music/detected.mp3',
    '/audio/music/detected.wav',
  ],
  combat: [
    '/audio/music/combat.ogg',
    '/audio/music/combat.mp3',
    '/audio/music/combat.wav',
  ],
  boss: [
    '/audio/music/boss.ogg',
    '/audio/music/boss.mp3',
    '/audio/music/boss.wav',
  ],
  victory: [
    '/audio/music/victory.ogg',
    '/audio/music/victory.mp3',
    '/audio/music/victory.wav',
  ],
};

interface StemLayer {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

const BPM = 124;
const EIGHTH_SEC = 60 / BPM / 2;

// D-minor cinematic progression (i - VI - III - VII)
const BASS_ROOTS = [73.42, 58.27, 65.41, 55.0]; // D2, Bb1, C2, A1
const VICTORY_CHORD = [293.66, 369.99, 440.0, 587.33]; // D major triumphant resolution

/**
 * Adaptive 5-state cinematic music engine routed through the `music` bus.
 * - Seamlessly crossfades between states using musical timing (124 BPM grid).
 * - Automatically uses real stems in /public/audio/music/ when present,
 *   and runs a multi-layer procedural orchestral/percussion arrangement otherwise.
 */
export class MusicSystem {
  private readonly bus: AudioBusManager;
  private readonly noiseBuffer: AudioBuffer;

  private started = false;
  private state: MusicState = 'exploration';
  private intensity = 0; // smoothed 0..1
  private targetIntensity = 0.15;

  private duckGain!: GainNode;
  private musicMix!: GainNode;

  // Procedural continuous pad & brass layers
  private padGain!: GainNode;
  private padFilter!: BiquadFilterNode;
  private brassGain!: GainNode;
  private brassFilter!: BiquadFilterNode;
  private victoryGain!: GainNode;

  // Optional real stem layers
  private readonly stemBuffers: Partial<Record<MusicState, AudioBuffer>> = {};
  private readonly stemLayers: Partial<Record<MusicState, StemLayer>> = {};

  // Beat-synced scheduler
  private schedulerId: number | null = null;
  private step = 0;
  private nextNoteTime = 0;

  constructor(bus: AudioBusManager, noiseBuffer: AudioBuffer) {
    this.bus = bus;
    this.noiseBuffer = noiseBuffer;
  }

  public start(): void {
    if (this.started) return;
    this.started = true;

    const ctx = this.bus.ctx;
    this.duckGain = ctx.createGain();
    this.duckGain.gain.value = 1.0;
    this.duckGain.connect(this.bus.buses.music);

    this.musicMix = ctx.createGain();
    this.musicMix.gain.value = 1.0;
    this.musicMix.connect(this.duckGain);

    this.buildProceduralPads();
    this.nextNoteTime = ctx.currentTime + 0.08;
    this.schedulerId = window.setInterval(() => this.schedulerTick(), 50);

    void this.preloadRealStems();
    this.setState(this.state);
  }

  private buildProceduralPads(): void {
    const ctx = this.bus.ctx;

    // 1. Deep atmospheric D-minor pad (Exploration -> Combat)
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 320;
    this.padGain = ctx.createGain();
    this.padGain.gain.value = 0.13;
    this.padFilter.connect(this.padGain);
    this.padGain.connect(this.musicMix);

    [73.42, 110.0, 174.61].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (i - 1) * 7;
      osc.connect(this.padFilter);
      osc.start();
    });

    // 2. Dramatic low-brass tension layer (Boss encounter)
    this.brassFilter = ctx.createBiquadFilter();
    this.brassFilter.type = 'lowpass';
    this.brassFilter.frequency.value = 520;
    this.brassGain = ctx.createGain();
    this.brassGain.gain.value = 0;
    this.brassFilter.connect(this.brassGain);
    this.brassGain.connect(this.musicMix);

    [73.42, 146.83, 220.0].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = i === 1 ? -8 : i === 2 ? 8 : 0;
      osc.connect(this.brassFilter);
      osc.start();
    });

    // 3. Triumphant D-major resolution chord (Mission Completed)
    const vFilter = ctx.createBiquadFilter();
    vFilter.type = 'lowpass';
    vFilter.frequency.value = 980;
    this.victoryGain = ctx.createGain();
    this.victoryGain.gain.value = 0;
    vFilter.connect(this.victoryGain);
    this.victoryGain.connect(this.musicMix);

    VICTORY_CHORD.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (i - 1.5) * 4;
      osc.connect(vFilter);
      osc.start();
    });
  }

  private async preloadRealStems(): Promise<void> {
    const states: MusicState[] = ['exploration', 'detected', 'combat', 'boss', 'victory'];
    for (const st of states) {
      for (const url of MUSIC_STEM_FILES[st]) {
        const buf = await this.bus.loadBuffer(url);
        if (buf) {
          this.stemBuffers[st] = buf;
          const src = this.bus.ctx.createBufferSource();
          src.buffer = buf;
          src.loop = st !== 'victory';
          const gain = this.bus.ctx.createGain();
          gain.gain.value = 0;
          src.connect(gain);
          gain.connect(this.musicMix);
          src.start();
          this.stemLayers[st] = { src, gain };
          break;
        }
      }
    }
    this.applyCrossfades();
  }

  public setState(next: MusicState): void {
    if (this.state === next && this.started) return;
    this.state = next;

    switch (next) {
      case 'exploration':
        this.targetIntensity = 0.15;
        break;
      case 'detected':
        this.targetIntensity = 0.45;
        break;
      case 'combat':
        this.targetIntensity = 0.78;
        break;
      case 'boss':
        this.targetIntensity = 1.0;
        break;
      case 'victory':
        this.targetIntensity = 0.0;
        break;
    }

    if (this.started) {
      this.applyCrossfades();
    }
  }

  public getState(): MusicState {
    return this.state;
  }

  private applyCrossfades(): void {
    const now = this.bus.ctx.currentTime;
    const activeStem = this.stemLayers[this.state];

    // Crossfade real stems if loaded
    (Object.keys(this.stemLayers) as MusicState[]).forEach((st) => {
      const layer = this.stemLayers[st];
      if (!layer) return;
      layer.gain.gain.setTargetAtTime(st === this.state ? 0.75 : 0, now, 0.55);
    });

    if (activeStem) {
      // Mute procedural layers smoothly when a real stem is driving this state
      this.padGain.gain.setTargetAtTime(0, now, 0.45);
      this.brassGain.gain.setTargetAtTime(0, now, 0.45);
      this.victoryGain.gain.setTargetAtTime(0, now, 0.45);
      return;
    }

    if (this.state === 'victory') {
      this.padGain.gain.setTargetAtTime(0.03, now, 0.7);
      this.brassGain.gain.setTargetAtTime(0, now, 0.5);
      this.victoryGain.gain.setTargetAtTime(0.16, now, 0.65);
    } else if (this.state === 'boss') {
      this.padGain.gain.setTargetAtTime(0.14, now, 0.5);
      this.padFilter.frequency.setTargetAtTime(760, now, 0.6);
      this.brassGain.gain.setTargetAtTime(0.13, now, 0.6);
      this.brassFilter.frequency.setTargetAtTime(840, now, 0.6);
      this.victoryGain.gain.setTargetAtTime(0, now, 0.4);
    } else if (this.state === 'combat') {
      this.padGain.gain.setTargetAtTime(0.13, now, 0.5);
      this.padFilter.frequency.setTargetAtTime(560, now, 0.6);
      this.brassGain.gain.setTargetAtTime(0.05, now, 0.6);
      this.victoryGain.gain.setTargetAtTime(0, now, 0.4);
    } else if (this.state === 'detected') {
      this.padGain.gain.setTargetAtTime(0.12, now, 0.5);
      this.padFilter.frequency.setTargetAtTime(420, now, 0.6);
      this.brassGain.gain.setTargetAtTime(0, now, 0.5);
      this.victoryGain.gain.setTargetAtTime(0, now, 0.4);
    } else {
      // exploration
      this.padGain.gain.setTargetAtTime(0.12, now, 0.6);
      this.padFilter.frequency.setTargetAtTime(290, now, 0.6);
      this.brassGain.gain.setTargetAtTime(0, now, 0.5);
      this.victoryGain.gain.setTargetAtTime(0, now, 0.4);
    }
  }

  public duck(amount = 0.45, holdSec = 0.25): void {
    if (!this.started || !this.duckGain) return;
    const now = this.bus.ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(now);
    this.duckGain.gain.setTargetAtTime(amount, now, 0.03);
    this.duckGain.gain.setTargetAtTime(1.0, now + holdSec, 0.35);
  }

  private schedulerTick(): void {
    const ctx = this.bus.ctx;
    if (ctx.state !== 'running') return;

    // Smooth intensity ramp
    this.intensity += (this.targetIntensity - this.intensity) * 0.08;

    while (this.nextNoteTime < ctx.currentTime + 0.14) {
      if (!this.stemLayers[this.state]) {
        this.scheduleStep(this.step, this.nextNoteTime);
      }
      this.nextNoteTime += EIGHTH_SEC;
      this.step = (this.step + 1) % 32;
    }
  }

  private scheduleStep(step: number, time: number): void {
    if (this.state === 'victory') return;

    const bar = Math.floor(step / 8);
    const beat = step % 8;
    const root = BASS_ROOTS[bar % BASS_ROOTS.length];

    // 1. Subtle deep pulse in Exploration (every 8 eighth-notes)
    if (beat === 0) {
      this.triggerDrumHit(time, 0.08 + this.intensity * 0.22, 92, 34);
    }

    // 2. Suspenseful string/bass ostinato in Detected, Combat & Boss
    if (this.intensity >= 0.3) {
      const playOstinato =
        this.state === 'boss' || this.state === 'combat' ? true : beat % 2 === 0;
      if (playOstinato) {
        const octaveMult = beat % 4 === 3 ? 2 : 1;
        this.triggerOstinato(time, root * 2 * octaveMult, 0.05 + this.intensity * 0.065);
      }
    }

    // 3. Heavy driving percussion in Combat & Boss
    if (this.intensity >= 0.65) {
      if (beat === 3 || beat === 4 || (this.state === 'boss' && beat === 6)) {
        this.triggerDrumHit(time, 0.16 + this.intensity * 0.14, 115, 38);
      }
      if (beat === 2 || beat === 6) {
        this.triggerSnare(time, 0.06 + (this.state === 'boss' ? 0.05 : 0));
      }
    }
  }

  private triggerDrumHit(time: number, vol: number, fStart: number, fEnd: number): void {
    const ctx = this.bus.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, time);
    osc.frequency.exponentialRampToValueAtTime(fEnd, time + 0.16);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);
    osc.connect(gain);
    gain.connect(this.musicMix);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private triggerOstinato(time: number, freq: number, vol: number): void {
    const ctx = this.bus.ctx;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420 + this.intensity * 620, time);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + EIGHTH_SEC * 0.88);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicMix);
    osc.start(time);
    osc.stop(time + EIGHTH_SEC * 0.92);
  }

  private triggerSnare(time: number, vol: number): void {
    const ctx = this.bus.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.musicMix);
    src.start(time);
    src.stop(time + 0.1);
  }

  public dispose(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }
}

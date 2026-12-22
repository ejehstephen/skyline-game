import type { AudioBusManager } from './AudioBus';

export const AMBIENCE_AUDIO_FILES = {
  1: [
    '/audio/ambience/alpine-wind.wav',
    '/audio/ambience/alpine-wind.flac',
    '/audio/ambience/alpine-wind.ogg',
    '/audio/ambience/alpine-wind.mp3',
  ],
  2: [
    '/audio/ambience/desert-wind.wav',
    '/audio/ambience/desert-wind.flac',
    '/audio/ambience/desert-wind.ogg',
    '/audio/ambience/desert-wind.mp3',
  ],
  3: [
    '/audio/ambience/snow-blizzard.wav',
    '/audio/ambience/snow-blizzard.flac',
    '/audio/ambience/snow-blizzard.ogg',
    '/audio/ambience/snow-blizzard.mp3',
  ],
} as const;

type AmbienceLevel = keyof typeof AMBIENCE_AUDIO_FILES;

interface LevelProfile {
  filterType: BiquadFilterType;
  freq: number;
  q: number;
  gain: number;
}

const PROC_PROFILES: Record<AmbienceLevel, LevelProfile> = {
  1: { filterType: 'bandpass', freq: 420, q: 0.9, gain: 0.065 },   // High-altitude alpine valley wind
  2: { filterType: 'bandpass', freq: 290, q: 1.4, gain: 0.085 },   // Warm dusty desert howl
  3: { filterType: 'highpass', freq: 620, q: 0.7, gain: 0.095 },   // Cold rushing snow blizzard
};

/**
 * Phase 4 — Level-specific environmental ambience controller.
 * Loads verified real recordings from /public/audio/ambience/ when present,
 * and crossfades smoothly between levels with a procedural wind fallback.
 */
export class AmbienceAudio {
  private readonly bus: AudioBusManager;
  private readonly noiseBuffer: AudioBuffer;
  private readonly buffers: Partial<Record<AmbienceLevel, AudioBuffer>> = {};

  private started = false;
  private currentLevel: AmbienceLevel = 1;
  private activeSampleSrc: AudioBufferSourceNode | null = null;
  private activeSampleGain: GainNode | null = null;

  private procFilter: BiquadFilterNode | null = null;
  private procGain: GainNode | null = null;

  constructor(bus: AudioBusManager, noiseBuffer: AudioBuffer) {
    this.bus = bus;
    this.noiseBuffer = noiseBuffer;
  }

  public start(level = 1): void {
    this.currentLevel = this.normalizeLevel(level);
    if (this.started) {
      this.setLevel(this.currentLevel);
      return;
    }
    this.started = true;
    this.startProceduralFallback();
    void this.preloadAll();
  }

  private normalizeLevel(level: number): AmbienceLevel {
    if (level <= 1) return 1;
    if (level === 2) return 2;
    return 3;
  }

  private startProceduralFallback(): void {
    const ctx = this.bus.ctx;
    const profile = PROC_PROFILES[this.currentLevel];

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = profile.filterType;
    filter.frequency.value = profile.freq;
    filter.Q.value = profile.q;

    const gain = ctx.createGain();
    gain.gain.value = profile.gain;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bus.buses.ambience);
    src.start();

    this.procFilter = filter;
    this.procGain = gain;
  }

  private async preloadAll(): Promise<void> {
    const levels: AmbienceLevel[] = [1, 2, 3];
    for (const lv of levels) {
      for (const url of AMBIENCE_AUDIO_FILES[lv]) {
        const buf = await this.bus.loadBuffer(url);
        if (buf) {
          this.buffers[lv] = buf;
          if (lv === this.currentLevel && !this.activeSampleSrc) {
            this.crossfadeToSample(lv);
          }
          break;
        }
      }
    }
  }

  private crossfadeToSample(level: AmbienceLevel): void {
    const buf = this.buffers[level];
    if (!buf) return;
    const ctx = this.bus.ctx;
    const now = ctx.currentTime;

    // Fade out previous sample
    if (this.activeSampleSrc && this.activeSampleGain) {
      const oldSrc = this.activeSampleSrc;
      const oldGain = this.activeSampleGain;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setTargetAtTime(0, now, 0.25);
      window.setTimeout(() => {
        try {
          oldSrc.stop();
          oldSrc.disconnect();
          oldGain.disconnect();
        } catch {
          // ignore
        }
      }, 1200);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(0.55, now, 0.35);

    src.connect(gain);
    gain.connect(this.bus.buses.ambience);
    src.start();

    this.activeSampleSrc = src;
    this.activeSampleGain = gain;

    // Mute procedural fallback when real sample is playing
    if (this.procGain) {
      this.procGain.gain.setTargetAtTime(0, now, 0.3);
    }
  }

  public setLevel(level: number): void {
    const next = this.normalizeLevel(level);
    this.currentLevel = next;
    if (!this.started) return;

    const now = this.bus.ctx.currentTime;
    if (this.buffers[next]) {
      this.crossfadeToSample(next);
      return;
    }

    // Smoothly transition procedural ambience if no real recording exists for this level
    if (this.activeSampleSrc && this.activeSampleGain) {
      const oldSrc = this.activeSampleSrc;
      const oldGain = this.activeSampleGain;
      oldGain.gain.setTargetAtTime(0, now, 0.25);
      this.activeSampleSrc = null;
      this.activeSampleGain = null;
      window.setTimeout(() => {
        try {
          oldSrc.stop();
          oldSrc.disconnect();
          oldGain.disconnect();
        } catch {
          // ignore
        }
      }, 1200);
    }

    if (this.procFilter && this.procGain) {
      const profile = PROC_PROFILES[next];
      this.procFilter.type = profile.filterType;
      this.procFilter.frequency.setTargetAtTime(profile.freq, now, 0.3);
      this.procFilter.Q.setTargetAtTime(profile.q, now, 0.3);
      this.procGain.gain.setTargetAtTime(profile.gain, now, 0.35);
    }
  }
}

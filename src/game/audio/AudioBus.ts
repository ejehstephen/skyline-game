export type AudioCategory =
  | 'master'
  | 'engine'
  | 'weapons'
  | 'explosions'
  | 'ambience'
  | 'music'
  | 'ui';

export type AudioVolumes = Record<AudioCategory, number>;

const STORAGE_KEY = 'skyline_strike_audio_volumes';

const DEFAULT_VOLUMES: AudioVolumes = {
  master: 0.9,
  engine: 0.75,
  weapons: 0.85,
  explosions: 0.9,
  ambience: 0.55,
  music: 0.5,
  ui: 0.65,
};

/**
 * Manages independent Web Audio gain buses for every category in audio.md,
 * plus safe on-demand AudioBuffer loading & caching for verified recordings.
 */
export class AudioBusManager {
  public readonly ctx: AudioContext;
  public readonly compressor: DynamicsCompressorNode;
  public readonly master: GainNode;
  public readonly buses: Record<Exclude<AudioCategory, 'master'>, GainNode>;

  private readonly buffers = new Map<string, AudioBuffer>();
  private volumes: AudioVolumes;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.volumes = this.loadVolumes();

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -10;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.14;
    this.compressor.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.volumes.master;
    this.master.connect(this.compressor);

    const createBus = (cat: Exclude<AudioCategory, 'master'>): GainNode => {
      const g = ctx.createGain();
      g.gain.value = this.volumes[cat];
      g.connect(this.master);
      return g;
    };

    this.buses = {
      engine: createBus('engine'),
      weapons: createBus('weapons'),
      explosions: createBus('explosions'),
      ambience: createBus('ambience'),
      music: createBus('music'),
      ui: createBus('ui'),
    };
  }

  private loadVolumes(): AudioVolumes {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AudioVolumes>;
        return { ...DEFAULT_VOLUMES, ...parsed };
      }
    } catch {
      // Ignore storage errors
    }
    return { ...DEFAULT_VOLUMES };
  }

  private saveVolumes(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.volumes));
    } catch {
      // Ignore storage errors
    }
  }

  public getVolume(category: AudioCategory): number {
    return this.volumes[category];
  }

  public getAllVolumes(): AudioVolumes {
    return { ...this.volumes };
  }

  public setVolume(category: AudioCategory, value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    this.volumes[category] = clamped;
    const node = category === 'master' ? this.master : this.buses[category];
    node.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.03);
    this.saveVolumes();
  }

  public async loadBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(url);
    if (cached) return cached;

    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const decoded = await this.ctx.decodeAudioData(arr);
      this.buffers.set(url, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  public getBuffer(url: string): AudioBuffer | undefined {
    return this.buffers.get(url);
  }
}

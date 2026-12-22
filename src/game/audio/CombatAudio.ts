import type { AudioBusManager } from './AudioBus';

export const COMBAT_AUDIO_FILES = {
  autocannon: [
    '/audio/weapons/autocannon.wav',
    '/audio/weapons/autocannon.flac',
    '/audio/weapons/autocannon.ogg',
    '/audio/weapons/autocannon.mp3',
  ],
  missileLaunch: [
    '/audio/weapons/missile-launch.wav',
    '/audio/weapons/missile-launch.flac',
    '/audio/weapons/missile-launch.ogg',
    '/audio/weapons/missile-launch.mp3',
  ],
  hullHit: [
    '/audio/weapons/hull-hit.wav',
    '/audio/weapons/hull-hit.flac',
    '/audio/weapons/hull-hit.ogg',
    '/audio/weapons/hull-hit.mp3',
  ],
  explosionSmall: [
    '/audio/explosions/110115__ryansnook__small-explosion.wav',
    '/audio/explosions/explosion-small.wav',
    '/audio/explosions/explosion-small.flac',
    '/audio/explosions/explosion-small.ogg',
    '/audio/explosions/explosion-small.mp3',
  ],
  explosionBig: [
    '/audio/explosions/explosion-big.wav',
    '/audio/explosions/explosion-big.flac',
    '/audio/explosions/explosion-big.ogg',
    '/audio/explosions/explosion-big.mp3',
  ],
} as const;

type CombatKey = keyof typeof COMBAT_AUDIO_FILES;

/**
 * Loads verified real weapon & explosion recordings from /public/audio/weapons/
 * and /public/audio/explosions/ when present, routing them through the dedicated
 * `weapons` and `explosions` buses with subtle pitch variation.
 */
export class CombatAudio {
  private readonly bus: AudioBusManager;
  private readonly buffers: Partial<Record<CombatKey, AudioBuffer>> = {};
  private loaded = false;

  constructor(bus: AudioBusManager) {
    this.bus = bus;
  }

  public startLoading(): void {
    if (this.loaded) return;
    this.loaded = true;
    void this.loadAll();
  }

  private async loadAll(): Promise<void> {
    const keys = Object.keys(COMBAT_AUDIO_FILES) as CombatKey[];
    for (const key of keys) {
      for (const candidateUrl of COMBAT_AUDIO_FILES[key]) {
        const buf = await this.bus.loadBuffer(candidateUrl);
        if (buf) {
          this.buffers[key] = buf;
          break;
        }
      }
    }
  }

  private playBuffer(
    key: CombatKey,
    target: 'weapons' | 'explosions',
    volume: number,
    pitchSpread = 0.05,
    basePitch = 1.0
  ): boolean {
    const buf = this.buffers[key];
    if (!buf) return false;
    const ctx = this.bus.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = basePitch + (Math.random() - 0.5) * 2 * pitchSpread;

    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.bus.buses[target]);
    src.start();
    return true;
  }

  public playAutocannon(): boolean {
    return this.playBuffer('autocannon', 'weapons', 0.65, 0.04);
  }

  public playMissileLaunch(): boolean {
    return this.playBuffer('missileLaunch', 'weapons', 0.85, 0.03);
  }

  public playHullHit(): boolean {
    return this.playBuffer('hullHit', 'weapons', 0.8, 0.06);
  }

  public playExplosion(big: boolean): boolean {
    if (big && this.playBuffer('explosionBig', 'explosions', 0.95, 0.04)) return true;
    if (big) {
      // Layer deeper pitch-shifted blast when using the small explosion recording for gunships/bosses
      return this.playBuffer('explosionSmall', 'explosions', 0.95, 0.04, 0.72);
    }
    return this.playBuffer('explosionSmall', 'explosions', 0.78, 0.06, 1.0);
  }
}

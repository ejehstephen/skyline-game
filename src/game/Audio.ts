import { AmbienceAudio } from './audio/AmbienceAudio';
import { AudioBusManager } from './audio/AudioBus';
import { CombatAudio } from './audio/CombatAudio';
import { EngineAudio } from './audio/EngineAudio';
import { MusicSystem, type MusicState } from './audio/MusicSystem';

export class AudioSynth {
  private ctx: AudioContext | null = null;
  private bus: AudioBusManager | null = null;
  private engineAudio: EngineAudio | null = null;
  private combatAudio: CombatAudio | null = null;
  private ambienceAudio: AmbienceAudio | null = null;
  private musicSystem: MusicSystem | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private soundscapeStarted = false;
  private muted = false;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.bus = new AudioBusManager(this.ctx);
      this.masterGain = this.bus.master;
      if (this.muted) {
        this.masterGain.gain.value = 0;
      }

      this.noiseBuffer = this.buildPinkBrownNoiseBuffer(this.ctx);
      this.engineAudio = new EngineAudio(this.bus, this.noiseBuffer);
      this.combatAudio = new CombatAudio(this.bus);
      this.ambienceAudio = new AmbienceAudio(this.bus, this.noiseBuffer);
      this.musicSystem = new MusicSystem(this.bus, this.noiseBuffer);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (!this.soundscapeStarted) {
      this.startSoundscape();
    }
  }

  private buildPinkBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Blended pink + brown noise for rich turbine & explosion texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let brown = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      const pink = (b0 + b1 + b2 + white * 0.1848) * 0.18;
      brown = (brown + 0.03 * white) / 1.03;
      data[i] = Math.max(-1, Math.min(1, pink * 0.65 + brown * 1.4));
    }
    return buffer;
  }

  private startSoundscape(): void {
    if (!this.ctx || !this.bus || !this.noiseBuffer) return;
    this.soundscapeStarted = true;

    // 1. Layered jet turbine roar + airflow, real combat SFX loader, level ambience & adaptive music
    this.engineAudio?.start();
    this.combatAudio?.startLoading();
    this.ambienceAudio?.start(1);
    this.musicSystem?.start();
  }

  public setMusicState(state: MusicState): void {
    this.musicSystem?.setState(state);
  }

  public updateEngineIntensity(intensity: number): void {
    this.engineAudio?.updateThrottle(intensity);
  }

  public setAmbienceLevel(level: number): void {
    this.ambienceAudio?.setLevel(level);
  }

  public playTargetLock(): void {
    if (this.muted || !this.ctx || !this.bus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.setValueAtTime(1480, now + 0.045);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.bus.buses.ui);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playUiClick(): void {
    if (this.muted || !this.ctx || !this.bus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.035);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.bus.buses.ui);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public getBusManager(): AudioBusManager | null {
    return this.bus;
  }

  public stopMaster(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0, now, 0.04);
    window.setTimeout(() => {
      if (this.ctx && this.ctx.state === 'running' && this.masterGain && this.masterGain.gain.value < 0.01) {
        void this.ctx.suspend();
      }
    }, 220);
  }

  public restoreMaster(): void {
    if (!this.ctx || !this.bus || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const target = this.muted ? 0 : this.bus.getVolume('master');
    this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx && this.bus) {
      const target = muted ? 0 : this.bus.getVolume('master');
      this.masterGain.gain.setValueAtTime(target, this.ctx.currentTime);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public playLaser(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (this.combatAudio?.playAutocannon()) return;
    const now = this.ctx.currentTime;

    // Heavy cinematic twin-autocannon:
    // 1. Deep chest sub-thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(160, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.085);
    thumpGain.gain.setValueAtTime(0.42, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.095);

    // 2. Crisp mechanical breech snap
    const snap = this.ctx.createOscillator();
    const snapGain = this.ctx.createGain();
    snap.type = 'sawtooth';
    snap.frequency.setValueAtTime(640, now);
    snap.frequency.exponentialRampToValueAtTime(190, now + 0.045);
    snapGain.gain.setValueAtTime(0.22, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    snap.connect(snapGain);
    snapGain.connect(this.masterGain);
    snap.start(now);
    snap.stop(now + 0.055);

    // 3. High-energy gunpowder/plasma crack
    if (this.noiseBuffer) {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650, now);
      bp.Q.value = 1.25;

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.44, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      crack.connect(bp);
      bp.connect(cGain);
      cGain.connect(this.masterGain);
      crack.start(now);
      crack.stop(now + 0.08);
    }
  }

  public playEnemyFire(isBoss = false): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isBoss ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isBoss ? 220 : 390, now);
    osc.frequency.exponentialRampToValueAtTime(isBoss ? 68 : 125, now + (isBoss ? 0.16 : 0.09));
    gain.gain.setValueAtTime(isBoss ? 0.24 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isBoss ? 0.17 : 0.1));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isBoss ? 0.18 : 0.11));

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(isBoss ? 750 : 1150, now);
      bp.Q.value = 1.5;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(isBoss ? 0.2 : 0.09, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + (isBoss ? 0.14 : 0.08));
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + (isBoss ? 0.15 : 0.09));
    }
  }

  public playMissile(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (this.combatAudio?.playMissileLaunch()) return;
    const now = this.ctx.currentTime;

    // Whooshing rocket ignition
    if (this.noiseBuffer) {
      const whoosh = this.ctx.createBufferSource();
      whoosh.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.exponentialRampToValueAtTime(1650, now + 0.14);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.36);

      const wGain = this.ctx.createGain();
      wGain.gain.setValueAtTime(0.02, now);
      wGain.gain.linearRampToValueAtTime(0.36, now + 0.06);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      whoosh.connect(bp);
      bp.connect(wGain);
      wGain.connect(this.masterGain);
      whoosh.start(now);
      whoosh.stop(now + 0.4);
    }

    const thrust = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thrust.type = 'sawtooth';
    thrust.frequency.setValueAtTime(125, now);
    thrust.frequency.exponentialRampToValueAtTime(280, now + 0.25);
    tGain.gain.setValueAtTime(0.14, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    thrust.connect(tGain);
    tGain.connect(this.masterGain);
    thrust.start(now);
    thrust.stop(now + 0.3);
  }

  public playHit(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playExplosion(big = false): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (big) this.musicSystem?.duck(0.45, 0.28);
    if (this.combatAudio?.playExplosion(big)) return;
    const now = this.ctx.currentTime;
    const dur = big ? 0.72 : 0.42;

    // Deep low-pass boom
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(big ? 720 : 960, now);
      filter.frequency.exponentialRampToValueAtTime(75, now + dur);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(big ? 0.56 : 0.38, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + dur);
    }

    // Sub-bass drop
    const sub = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(big ? 115 : 135, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + dur);
    sGain.gain.setValueAtTime(big ? 0.52 : 0.34, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    sub.connect(sGain);
    sGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + dur);
  }

  public playDamage(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (this.combatAudio?.playHullHit()) return;
    const now = this.ctx.currentTime;

    // 1. Heavy fuselage sub-bass impact thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(135, now);
    thump.frequency.exponentialRampToValueAtTime(28, now + 0.24);
    thumpGain.gain.setValueAtTime(0.62, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    thump.connect(thumpGain);
    thumpGain.connect(this.masterGain);
    thump.start(now);
    thump.stop(now + 0.27);

    // 2. Metallic armor crunch & tearing debris noise burst
    if (this.noiseBuffer) {
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.noiseBuffer;

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2100, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 0.28);

      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.55, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      crunch.connect(lp);
      lp.connect(cGain);
      cGain.connect(this.masterGain);
      crunch.start(now);
      crunch.stop(now + 0.31);

      // Sharp shrapnel ricochet transient
      const shrap = this.ctx.createBufferSource();
      shrap.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, now);
      bp.Q.value = 2.2;
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime(0.28, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      shrap.connect(bp);
      bp.connect(sGain);
      sGain.connect(this.masterGain);
      shrap.start(now);
      shrap.stop(now + 0.1);
    }

    // 3. Resonant aluminum/titanium airframe clang
    const clangFreqs = [312, 488];
    clangFreqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.14);
      gain.gain.setValueAtTime(idx === 0 ? 0.18 : 0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.17);
    });
  }

  public playWaveClear(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + idx * 0.08;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }
}

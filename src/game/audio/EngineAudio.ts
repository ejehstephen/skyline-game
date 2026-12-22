import type { AudioBusManager } from './AudioBus';

export const ENGINE_AUDIO_FILES = {
  idle: '/audio/engine/187734__qubodup__idle-f-22-jet-plane.flac',
  roar: '/audio/engine/jet-roar.wav',
  afterburner: '/audio/engine/jet-afterburner.ogg',
  airflow: '/audio/engine/airflow-wind.ogg',
  flyby: '/audio/engine/jet-flyby.ogg',
} as const;

interface LoopLayer {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

/**
 * Phase 2 — Layered fighter jet engine & airflow audio controller.
 * Loads verified real recordings from /public/audio/engine/ when present,
 * and seamlessly falls back to a multi-layer procedural turbine/airflow
 * synth routed through the `engine` bus until files are added.
 */
export class EngineAudio {
  private readonly bus: AudioBusManager;
  private readonly noiseBuffer: AudioBuffer;

  private started = false;
  private sampleLayers: Partial<Record<'idle' | 'roar' | 'afterburner' | 'airflow', LoopLayer>> = {};
  private flybyBuffer: AudioBuffer | null = null;

  // Procedural fallback nodes (used only when the matching real file isn't present)
  private procTurbineFilter: BiquadFilterNode | null = null;
  private procTurbineGain: GainNode | null = null;
  private procAirflowFilter: BiquadFilterNode | null = null;
  private procAirflowGain: GainNode | null = null;
  private procWhineOsc: OscillatorNode | null = null;
  private procWhineGain: GainNode | null = null;

  constructor(bus: AudioBusManager, noiseBuffer: AudioBuffer) {
    this.bus = bus;
    this.noiseBuffer = noiseBuffer;
  }

  public start(): void {
    if (this.started) return;
    this.started = true;
    this.startProceduralFallback();
    void this.tryLoadRealSamples();
  }

  private startProceduralFallback(): void {
    const ctx = this.bus.ctx;
    const out = this.bus.buses.engine;

    // 1. Core jet turbine roar (bandpass noise)
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = this.noiseBuffer;
    roarSrc.loop = true;

    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = 'bandpass';
    roarFilter.frequency.value = 195;
    roarFilter.Q.value = 0.95;

    const roarGain = ctx.createGain();
    roarGain.gain.value = 0.14;
    roarSrc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(out);
    roarSrc.start();

    this.procTurbineFilter = roarFilter;
    this.procTurbineGain = roarGain;

    // 2. High-speed cockpit/fuselage airflow wind layer
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'highpass';
    windFilter.frequency.value = 650;

    const windGain = ctx.createGain();
    windGain.gain.value = 0.04;
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(out);
    windSrc.start();

    this.procAirflowFilter = windFilter;
    this.procAirflowGain = windGain;

    // 3. Subtle turbine compressor whine
    const whine = ctx.createOscillator();
    whine.type = 'sine';
    whine.frequency.value = 420;
    const whineGain = ctx.createGain();
    whineGain.gain.value = 0.012;
    whine.connect(whineGain);
    whineGain.connect(out);
    whine.start();

    this.procWhineOsc = whine;
    this.procWhineGain = whineGain;
  }

  private async tryLoadRealSamples(): Promise<void> {
    const loopKeys: Array<'idle' | 'roar' | 'afterburner' | 'airflow'> = [
      'idle',
      'roar',
      'afterburner',
      'airflow',
    ];

    for (const key of loopKeys) {
      const buf = await this.bus.loadBuffer(ENGINE_AUDIO_FILES[key]);
      if (!buf) continue;
      const src = this.bus.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const gain = this.bus.ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      gain.connect(this.bus.buses.engine);
      src.start();
      this.sampleLayers[key] = { source: src, gain };
    }

    this.flybyBuffer = await this.bus.loadBuffer(ENGINE_AUDIO_FILES.flyby);
  }

  public updateThrottle(throttle: number): void {
    if (!this.started) return;
    const t = Math.max(0, Math.min(1, throttle));
    const now = this.bus.ctx.currentTime;

    const hasRoar = Boolean(this.sampleLayers.roar);
    const hasAirflow = Boolean(this.sampleLayers.airflow);

    // Crossfade real sample layers when loaded
    if (this.sampleLayers.idle) {
      this.sampleLayers.idle.gain.gain.setTargetAtTime(Math.max(0.1, (1 - t) * 0.55), now, 0.08);
      this.sampleLayers.idle.source.playbackRate.setTargetAtTime(0.95 + t * 0.18, now, 0.08);
    }
    if (this.sampleLayers.roar) {
      this.sampleLayers.roar.gain.gain.setTargetAtTime(0.18 + t * 0.65, now, 0.08);
      this.sampleLayers.roar.source.playbackRate.setTargetAtTime(0.88 + t * 0.36, now, 0.08);
    }
    if (this.sampleLayers.afterburner) {
      const abLevel = Math.max(0, (t - 0.55) / 0.45);
      this.sampleLayers.afterburner.gain.gain.setTargetAtTime(abLevel * 0.72, now, 0.1);
      this.sampleLayers.afterburner.source.playbackRate.setTargetAtTime(0.95 + abLevel * 0.2, now, 0.1);
    }
    if (this.sampleLayers.airflow) {
      this.sampleLayers.airflow.gain.gain.setTargetAtTime(0.08 + t * 0.38, now, 0.08);
    }

    // Smoothly attenuate procedural layers if their matching real recording is active
    if (this.procTurbineFilter && this.procTurbineGain) {
      const mult = hasRoar ? 0 : 1;
      this.procTurbineFilter.frequency.setTargetAtTime(185 + t * 320, now, 0.08);
      this.procTurbineGain.gain.setTargetAtTime((0.09 + t * 0.19) * mult, now, 0.08);
    }
    if (this.procAirflowFilter && this.procAirflowGain) {
      const mult = hasAirflow ? 0 : 1;
      this.procAirflowFilter.frequency.setTargetAtTime(580 + t * 900, now, 0.08);
      this.procAirflowGain.gain.setTargetAtTime((0.02 + t * 0.09) * mult, now, 0.08);
    }
    if (this.procWhineOsc && this.procWhineGain) {
      const mult = hasRoar ? 0 : 1;
      this.procWhineOsc.frequency.setTargetAtTime(380 + t * 340, now, 0.08);
      this.procWhineGain.gain.setTargetAtTime((0.008 + t * 0.018) * mult, now, 0.08);
    }
  }

  public playFlyby(pan = 0): void {
    if (!this.flybyBuffer) return;
    const ctx = this.bus.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.flybyBuffer;
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    const gain = ctx.createGain();
    gain.gain.value = 0.55;
    src.connect(panner);
    panner.connect(gain);
    gain.connect(this.bus.buses.engine);
    src.start();
  }
}

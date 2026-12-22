import type { AudioCategory, AudioVolumes } from '../game/audio/AudioBus';
import type { GraphicsQuality, HudSnapshot, WaveBannerInfo } from '../game/types';

export interface HudCallbacks {
  onPlay: () => void;
  onTogglePause: () => void;
  onResume: () => void;
  onQuitToTitle: () => void;
  onToggleMute: () => void;
  onToggleQuality: () => void;
  onFireMissile: () => void;
  onSetVolume: (category: AudioCategory, value: number) => void;
  onGetVolumes: () => AudioVolumes;
}

const AUDIO_SLIDERS: Array<{ key: AudioCategory; label: string }> = [
  { key: 'master', label: 'MASTER' },
  { key: 'engine', label: 'ENGINES' },
  { key: 'weapons', label: 'WEAPONS' },
  { key: 'explosions', label: 'EXPLOSIONS' },
  { key: 'ambience', label: 'AMBIENCE' },
  { key: 'music', label: 'MUSIC' },
  { key: 'ui', label: 'INTERFACE' },
];

const RING_RADIUS = 41;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export class HudOverlay {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private hudLayer!: HTMLElement;
  private hullFill!: HTMLElement;
  private waveBadge!: HTMLElement;
  private scoreText!: HTMLElement;
  private comboBadge!: HTMLElement;
  private comboMult!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private missileBtn!: HTMLButtonElement;
  private missileRingFill!: SVGCircleElement;
  private missileLabel!: HTMLElement;
  private targetLock!: HTMLElement;
  private targetLockDist!: HTMLElement;

  private waveBanner!: HTMLElement;
  private waveBannerTitle!: HTMLElement;
  private waveBannerSub!: HTMLElement;
  private bannerTimeout: number | null = null;

  private titleScreen!: HTMLElement;
  private titleBestScore!: HTMLElement;
  private titleBestWave!: HTMLElement;
  private qualityBtn!: HTMLButtonElement;

  private endScreen!: HTMLElement;
  private endTitle!: HTMLElement;
  private endSub!: HTMLElement;
  private endScore!: HTMLElement;
  private endBestScore!: HTMLElement;

  private audioPanel!: HTMLElement;
  private pauseScreen!: HTMLElement;

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.buildDom();
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <div class="speed-lines"></div>

      <div class="target-lock" id="target-lock">
        <span class="tl"></span>
        <span class="tr"></span>
        <span class="bl"></span>
        <span class="br"></span>
        <div class="target-lock-dist" id="target-lock-dist">LOCK: 000m</div>
      </div>

      <div class="wave-banner" id="wave-banner">
        <div class="wave-banner-title" id="wave-banner-title">WAVE 01</div>
        <div class="wave-banner-sub" id="wave-banner-sub">INTERCEPTORS INBOUND</div>
      </div>

      <div class="hud-layer hidden" id="hud-layer">
        <div class="hud-top">
          <div class="hud-top-left">
            <div class="hull-box">
              <span class="hull-label">HULL</span>
              <div class="hull-track">
                <div class="hull-fill" id="hull-fill"></div>
              </div>
            </div>
            <div class="wave-badge" id="wave-badge">WAVE 01</div>
          </div>

          <div class="hud-top-right">
            <div class="score-row">
              <div class="score-text" id="score-text">SCORE: 000,000</div>
              <button class="mute-btn" id="pause-btn" type="button" aria-label="Pause game">II</button>
              <button class="mute-btn" id="hud-audio-btn" type="button" aria-label="Audio settings">MIX</button>
              <button class="mute-btn" id="mute-btn" type="button" aria-label="Toggle sound">SFX</button>
            </div>
            <div class="combo-badge inactive" id="combo-badge">
              <span class="combo-label">COMBO</span>
              <span class="combo-mult" id="combo-mult">x1</span>
            </div>
          </div>
        </div>

        <div class="hud-bottom">
          <div class="controls-hint">WASD / ARROWS MOVE &bull; SPACE FIRE &bull; SHIFT / E MISSILE</div>
          <button class="missile-btn ready" id="missile-btn" type="button" aria-label="Fire homing missile">
            <svg class="missile-ring" viewBox="0 0 90 90">
              <circle class="missile-ring-track" cx="45" cy="45" r="${RING_RADIUS}" />
              <circle
                class="missile-ring-fill"
                id="missile-ring-fill"
                cx="45"
                cy="45"
                r="${RING_RADIUS}"
                stroke-dasharray="${RING_CIRCUMFERENCE}"
                stroke-dashoffset="0"
              />
            </svg>
            <svg class="missile-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2L15 8V16L18 19V21L12 19L6 21V19L9 16V8L12 2Z" />
            </svg>
            <span class="missile-text" id="missile-label">MISSILE<br/>READY</span>
          </button>
        </div>
      </div>

      <div class="overlay-screen" id="title-screen">
        <div class="menu-card">
          <p class="game-subtitle">TWILIGHT AIR SUPERIORITY</p>
          <h1 class="game-title">SKYLINE<br/>STRIKE</h1>
          <div class="stats-grid">
            <div class="stat-cell">
              <div class="stat-label">BEST SCORE</div>
              <div class="stat-val" id="title-best-score">000,000</div>
            </div>
            <div class="stat-cell">
              <div class="stat-label">BEST WAVE</div>
              <div class="stat-val" id="title-best-wave">01</div>
            </div>
          </div>
          <div class="btn-row">
            <button class="primary-btn" id="play-btn" type="button">PLAY</button>
            <button class="secondary-btn" id="quality-btn" type="button">HIGH</button>
          </div>
          <div class="btn-row level-row">
            <button class="secondary-btn audio-open-btn" id="title-audio-btn" type="button">AUDIO SETTINGS</button>
          </div>
          <div class="menu-controls">
            DESKTOP: WASD / ARROWS + SPACE + SHIFT/E<br/>
            TOUCH: DRAG TO STEER &bull; AUTO-FIRE &bull; TAP MISSILE
          </div>
        </div>
      </div>

      <div class="overlay-screen hidden" id="end-screen">
        <div class="menu-card">
          <p class="game-subtitle" id="end-sub">SORTIE COMPLETE</p>
          <h2 class="game-title" id="end-title">MISSION<br/>FAILED</h2>
          <div class="stats-grid">
            <div class="stat-cell">
              <div class="stat-label">FINAL SCORE</div>
              <div class="stat-val" id="end-score">000,000</div>
            </div>
            <div class="stat-cell">
              <div class="stat-label">BEST SCORE</div>
              <div class="stat-val" id="end-best-score">000,000</div>
            </div>
          </div>
          <div class="btn-row">
            <button class="primary-btn" id="replay-btn" type="button">PLAY AGAIN</button>
          </div>
        </div>
      </div>
      <div class="overlay-screen hidden" id="pause-screen">
        <div class="menu-card">
          <p class="game-subtitle">FLIGHT SUSPENDED</p>
          <h2 class="game-title">PAUSED</h2>
          <div class="btn-row">
            <button class="primary-btn" id="resume-btn" type="button">RESUME</button>
          </div>
          <div class="btn-row level-row">
            <button class="secondary-btn audio-open-btn" id="pause-audio-btn" type="button">AUDIO</button>
            <button class="secondary-btn audio-open-btn" id="quit-btn" type="button">MENU</button>
          </div>
        </div>
      </div>

      <div class="overlay-screen hidden" id="audio-panel">
        <div class="menu-card audio-card">
          <p class="game-subtitle">CHANNEL MIXER</p>
          <h2 class="audio-title">AUDIO SETTINGS</h2>
          <div class="audio-sliders">
            ${AUDIO_SLIDERS.map(
              (s) => `
              <label class="audio-row">
                <span class="audio-label">${s.label}</span>
                <input
                  class="audio-range"
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  data-audio-key="${s.key}"
                  value="80"
                />
                <span class="audio-val" data-audio-val="${s.key}">80%</span>
              </label>
            `
            ).join('')}
          </div>
          <div class="btn-row">
            <button class="primary-btn" id="audio-close-btn" type="button">DONE</button>
          </div>
        </div>
      </div>

      <div class="rotate-overlay" id="rotate-overlay" aria-live="polite">
        <div class="rotate-card">
          <svg class="rotate-icon" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <rect x="20" y="10" width="24" height="44" rx="4" stroke="currentColor" stroke-width="3" />
            <circle cx="32" cy="47" r="2" fill="currentColor" />
            <path d="M50 26C54 31 54 39 48 45" stroke="#ffae42" stroke-width="3" stroke-linecap="round" />
            <path d="M47 40V46H53" stroke="#ffae42" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <div class="rotate-title">ROTATE DEVICE</div>
          <div class="rotate-sub">PLAY SKYLINE STRIKE IN LANDSCAPE MODE</div>
        </div>
      </div>
    `;

    this.hudLayer = this.root.querySelector('#hud-layer')!;
    this.hullFill = this.root.querySelector('#hull-fill')!;
    this.waveBadge = this.root.querySelector('#wave-badge')!;
    this.scoreText = this.root.querySelector('#score-text')!;
    this.comboBadge = this.root.querySelector('#combo-badge')!;
    this.comboMult = this.root.querySelector('#combo-mult')!;
    this.muteBtn = this.root.querySelector('#mute-btn')!;
    this.missileBtn = this.root.querySelector('#missile-btn')!;
    this.missileRingFill = this.root.querySelector('#missile-ring-fill')!;
    this.missileLabel = this.root.querySelector('#missile-label')!;
    this.targetLock = this.root.querySelector('#target-lock')!;
    this.targetLockDist = this.root.querySelector('#target-lock-dist')!;

    this.waveBanner = this.root.querySelector('#wave-banner')!;
    this.waveBannerTitle = this.root.querySelector('#wave-banner-title')!;
    this.waveBannerSub = this.root.querySelector('#wave-banner-sub')!;

    this.titleScreen = this.root.querySelector('#title-screen')!;
    this.titleBestScore = this.root.querySelector('#title-best-score')!;
    this.titleBestWave = this.root.querySelector('#title-best-wave')!;
    this.qualityBtn = this.root.querySelector('#quality-btn')!;

    this.endScreen = this.root.querySelector('#end-screen')!;
    this.endTitle = this.root.querySelector('#end-title')!;
    this.endSub = this.root.querySelector('#end-sub')!;
    this.endScore = this.root.querySelector('#end-score')!;
    this.endBestScore = this.root.querySelector('#end-best-score')!;
    this.audioPanel = this.root.querySelector('#audio-panel')!;
    this.pauseScreen = this.root.querySelector('#pause-screen')!;

    const playBtn = this.root.querySelector('#play-btn') as HTMLButtonElement;
    const replayBtn = this.root.querySelector('#replay-btn') as HTMLButtonElement;
    const pauseBtn = this.root.querySelector('#pause-btn') as HTMLButtonElement;
    const resumeBtn = this.root.querySelector('#resume-btn') as HTMLButtonElement;
    const quitBtn = this.root.querySelector('#quit-btn') as HTMLButtonElement;
    const pauseAudioBtn = this.root.querySelector('#pause-audio-btn') as HTMLButtonElement;
    const titleAudioBtn = this.root.querySelector('#title-audio-btn') as HTMLButtonElement;
    const hudAudioBtn = this.root.querySelector('#hud-audio-btn') as HTMLButtonElement;
    const audioCloseBtn = this.root.querySelector('#audio-close-btn') as HTMLButtonElement;

    const openAudioPanel = () => {
      const vols = this.callbacks.onGetVolumes();
      for (const s of AUDIO_SLIDERS) {
        const pct = Math.round(vols[s.key] * 100);
        const input = this.audioPanel.querySelector(
          `input[data-audio-key="${s.key}"]`
        ) as HTMLInputElement | null;
        const valEl = this.audioPanel.querySelector(
          `[data-audio-val="${s.key}"]`
        ) as HTMLElement | null;
        if (input) input.value = String(pct);
        if (valEl) valEl.textContent = `${pct}%`;
      }
      this.audioPanel.classList.remove('hidden');
    };

    playBtn.addEventListener('click', () => this.callbacks.onPlay());
    replayBtn.addEventListener('click', () => this.callbacks.onPlay());
    pauseBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.callbacks.onTogglePause();
    });
    resumeBtn.addEventListener('click', () => this.callbacks.onResume());
    quitBtn.addEventListener('click', () => this.callbacks.onQuitToTitle());
    pauseAudioBtn.addEventListener('click', openAudioPanel);
    titleAudioBtn.addEventListener('click', openAudioPanel);
    hudAudioBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      openAudioPanel();
    });
    audioCloseBtn.addEventListener('click', () => {
      this.audioPanel.classList.add('hidden');
    });
    this.audioPanel.querySelectorAll<HTMLInputElement>('.audio-range').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.audioKey as AudioCategory;
        const pct = Number(input.value);
        const valEl = this.audioPanel.querySelector(
          `[data-audio-val="${key}"]`
        ) as HTMLElement | null;
        if (valEl) valEl.textContent = `${pct}%`;
        this.callbacks.onSetVolume(key, pct / 100);
      });
    });
    this.muteBtn.addEventListener('click', () => this.callbacks.onToggleMute());
    this.qualityBtn.addEventListener('click', () => this.callbacks.onToggleQuality());
    this.missileBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.callbacks.onFireMissile();
    });
  }

  private formatScore(score: number): string {
    return Math.floor(score).toLocaleString('en-US').padStart(6, '0');
  }

  public showWaveBanner(info: WaveBannerInfo): void {
    this.waveBannerTitle.textContent = info.title;
    this.waveBannerSub.textContent = info.subtitle;
    this.waveBanner.classList.add('visible');

    if (this.bannerTimeout !== null) {
      window.clearTimeout(this.bannerTimeout);
    }
    this.bannerTimeout = window.setTimeout(() => {
      this.waveBanner.classList.remove('visible');
      this.bannerTimeout = null;
    }, 1800);
  }

  public setPaused(paused: boolean): void {
    this.pauseScreen.classList.toggle('hidden', !paused);
  }

  public updateQualityLabel(quality: GraphicsQuality): void {
    this.qualityBtn.textContent = quality === 'high' ? 'GFX: HIGH' : 'GFX: LOW';
  }

  public render(snap: HudSnapshot): void {
    const isPlaying = snap.phase === 'playing';
    const isTitle = snap.phase === 'title';
    const isEnd = snap.phase === 'gameover' || snap.phase === 'victory';

    this.hudLayer.classList.toggle('hidden', !isPlaying);
    this.titleScreen.classList.toggle('hidden', !isTitle);
    this.endScreen.classList.toggle('hidden', !isEnd);

    if (isTitle) {
      this.titleBestScore.textContent = this.formatScore(snap.bestScore);
      this.titleBestWave.textContent = String(snap.bestWave).padStart(2, '0');
      this.updateQualityLabel(snap.quality);
      this.targetLock.classList.remove('visible');
      return;
    }

    if (isEnd) {
      this.targetLock.classList.remove('visible');
      if (snap.phase === 'victory') {
        this.endSub.textContent = 'AIRSPACE SECURED';
        this.endTitle.innerHTML = 'MISSION<br/>COMPLETE';
      } else {
        this.endSub.textContent = `LEVEL 0${snap.level} • WAVE 0${snap.wave}`;
        this.endTitle.innerHTML = 'HULL<br/>CRITICAL';
      }
      this.endScore.textContent = this.formatScore(snap.score);
      this.endBestScore.textContent = this.formatScore(snap.bestScore);
      return;
    }

    // Active HUD updates
    const hullPct = Math.max(0, Math.min(100, (snap.hull / snap.maxHull) * 100));
    this.hullFill.style.width = `${hullPct.toFixed(1)}%`;
    this.hullFill.classList.toggle('low', hullPct <= 30);

    this.waveBadge.textContent = `LV${snap.level} W0${snap.wave}`;
    this.scoreText.textContent = `SCORE: ${this.formatScore(snap.score)}`;

    this.comboMult.textContent = `x${snap.combo}`;
    this.comboBadge.classList.toggle('inactive', snap.combo <= 1);

    this.muteBtn.classList.toggle('muted', snap.muted);
    this.muteBtn.textContent = snap.muted ? 'MUTE' : 'SFX';

    const offset = RING_CIRCUMFERENCE * (1 - snap.missileProgress);
    this.missileRingFill.style.strokeDashoffset = offset.toFixed(2);
    this.missileBtn.classList.toggle('ready', snap.missileReady);
    this.missileLabel.innerHTML = snap.missileReady ? 'MISSILE<br/>READY' : 'REARMING';

    if (snap.lockScreenPos.visible) {
      this.targetLock.classList.add('visible');
      this.targetLock.style.transform = `translate3d(${snap.lockScreenPos.x.toFixed(1)}px, ${snap.lockScreenPos.y.toFixed(1)}px, 0)`;
      this.targetLockDist.textContent = `LOCK: ${String(snap.lockScreenPos.distanceMeters).padStart(3, '0')}m`;
    } else {
      this.targetLock.classList.remove('visible');
    }
  }
}

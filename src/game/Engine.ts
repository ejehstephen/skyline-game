import * as THREE from 'three';
import { AudioSynth } from './Audio';
import { EnemyManager } from './EnemyManager';
import { Environment } from './Environment';
import { LEVEL_1_VALLEY } from './environments/level1Valley';
import { LEVEL_2_DESERT } from './environments/level2Desert';
import { LEVEL_3_SNOW } from './environments/level3Snow';
import { Particles } from './Particles';
import { PlayerJet } from './PlayerJet';
import { Projectiles } from './Projectiles';
import type { GamePhase, GraphicsQuality, HudSnapshot, TargetableEnemy } from './types';
import { HudOverlay } from '../ui/hud';

const BEST_SCORE_KEY = 'skyline_strike_best_score';
const BEST_WAVE_KEY = 'skyline_strike_best_wave';

const MAX_HULL = 100;
const MISSILE_COOLDOWN = 4.2;
const COMBO_DECAY_SECONDS = 3.0;
const LASER_COOLDOWN = 0.13;
const MISSILE_SPLASH_RADIUS = 4.8;

export interface EngineOptions {
  onLaserFire?: () => void;
}

export class Engine {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private readonly env: Environment;
  private readonly player: PlayerJet;
  private readonly enemies: EnemyManager;
  private readonly projectiles: Projectiles;
  private readonly particles: Particles;
  public readonly audio: AudioSynth;
  private readonly hud: HudOverlay;
  private readonly onLaserFire?: () => void;

  private phase: GamePhase = 'title';
  private paused = false;
  private quality: GraphicsQuality = 'high';
  private hull = MAX_HULL;
  private invulnTimer = 0;
  private score = 0;
  private combo = 1;
  private comboTimer = 0;
  private missileTimer = 0;
  private laserTimer = 0;
  private exhaustTimer = 0;
  private emberTimer = 0;
  private launchBoostTimer = 0;
  private shakeIntensity = 0;
  private titleOrbitTime = 0;

  private bestScore = 0;
  private bestWave = 1;

  // Input state
  private readonly keys = new Set<string>();
  private pointerActive = false;
  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerVelX = 0;
  private pointerVelY = 0;
  private touchAutoFire = false;

  private lockedTarget: TargetableEnemy | null = null;
  private lastLockedId: number | null = null;
  private lockBeepCooldown = 0;
  private readonly projVec = new THREE.Vector3();

  private rafId = 0;
  private lastTime = 0;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement, options: EngineOptions = {}) {
    this.canvas = canvas;
    this.onLaserFire = options.onLaserFire;
    this.loadPersistence();

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      58,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.2,
      450
    );

    this.env = new Environment(this.scene);
    this.player = new PlayerJet(this.scene);
    this.enemies = new EnemyManager(this.scene);
    this.projectiles = new Projectiles(this.scene);
    this.particles = new Particles(this.scene);
    this.audio = new AudioSynth();

    this.hud = new HudOverlay(hudRoot, {
      onPlay: () => this.startGame(1),
      onTogglePause: () => this.togglePause(),
      onResume: () => this.setPaused(false),
      onQuitToTitle: () => this.quitToTitle(),
      onToggleMute: () => {
        this.audio.unlock();
        this.audio.toggleMute();
      },
      onToggleQuality: () => this.toggleQuality(),
      onFireMissile: () => this.tryFireMissile(),
      onSetVolume: (category, value) => {
        this.audio.unlock();
        this.audio.getBusManager()?.setVolume(category, value);
      },
      onGetVolumes: () => {
        this.audio.unlock();
        return (
          this.audio.getBusManager()?.getAllVolumes() ?? {
            master: 0.9,
            engine: 0.75,
            weapons: 0.85,
            explosions: 0.9,
            ambience: 0.55,
            music: 0.5,
            ui: 0.65,
          }
        );
      },
    });

    this.applyQuality();
    this.handleResize();
    this.bindEvents();
  }

  private loadPersistence(): void {
    try {
      const s = window.localStorage.getItem(BEST_SCORE_KEY);
      const w = window.localStorage.getItem(BEST_WAVE_KEY);
      if (s) this.bestScore = Math.max(0, parseInt(s, 10) || 0);
      if (w) this.bestWave = Math.max(1, parseInt(w, 10) || 1);
    } catch {
      // Ignore storage failures
    }
  }

  private savePersistence(): void {
    if (this.score > this.bestScore) this.bestScore = Math.floor(this.score);
    const wave = this.enemies.getWave();
    if (wave > this.bestWave) this.bestWave = wave;

    try {
      window.localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      window.localStorage.setItem(BEST_WAVE_KEY, String(this.bestWave));
    } catch {
      // Ignore storage failures
    }
  }

  private applyQuality(): void {
    const dpr = this.quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.renderer.setPixelRatio(dpr);
    this.particles.setQuality(this.quality);
    this.hud.updateQualityLabel(this.quality);
  }

  private toggleQuality(): void {
    this.quality = this.quality === 'high' ? 'low' : 'high';
    this.applyQuality();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);

    window.addEventListener('keydown', (e) => {
      this.audio.unlock();
      this.keys.add(e.code);
      if (
        this.phase === 'playing' &&
        (e.code === 'Escape' || e.code === 'KeyP')
      ) {
        this.togglePause();
        return;
      }
      if (
        this.phase === 'playing' &&
        !this.paused &&
        (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE')
      ) {
        this.tryFireMissile();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      if (this.phase !== 'playing') return;
      if (this.activePointerId !== null) return;
      this.pointerActive = true;
      this.activePointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.touchAutoFire = e.pointerType !== 'mouse' || e.buttons === 1;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.pointerActive || e.pointerId !== this.activePointerId) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      const scale = 0.14;
      this.pointerVelX = THREE.MathUtils.clamp(this.pointerVelX + dx * scale, -1.35, 1.35);
      this.pointerVelY = THREE.MathUtils.clamp(this.pointerVelY - dy * scale, -1.35, 1.35);
    });

    const endPointer = (e: PointerEvent) => {
      if (e.pointerId === this.activePointerId) {
        this.pointerActive = false;
        this.activePointerId = null;
        this.touchAutoFire = false;
      }
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
  }

  private readonly handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Slightly widen vertical FOV on narrower screens so wings never clip
    this.camera.fov = aspect < 1.35 ? 66 : aspect > 2.0 ? 54 : 58;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  public start(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - this.lastTime) / 1000, 0.05);
      this.lastTime = now;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private togglePause(): void {
    if (this.phase !== 'playing') return;
    this.setPaused(!this.paused);
  }

  private setPaused(nextPaused: boolean): void {
    this.paused = nextPaused;
    this.hud.setPaused(nextPaused);
    if (nextPaused) {
      this.audio.stopMaster();
    } else {
      this.audio.restoreMaster();
    }
  }

  private quitToTitle(): void {
    this.paused = false;
    this.hud.setPaused(false);
    this.phase = 'title';
    this.audio.restoreMaster();
    this.audio.setMusicState('exploration');
    this.enemies.reset();
    this.projectiles.clear();
    this.particles.clear();
    this.player.reset();
  }

  private startGame(startLevel = 1): void {
    this.audio.unlock();
    this.audio.restoreMaster();
    this.paused = false;
    this.hud.setPaused(false);
    this.phase = 'playing';
    this.hull = MAX_HULL;
    this.invulnTimer = 0;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.missileTimer = 0;
    this.laserTimer = 0;
    this.launchBoostTimer = 1.2;
    this.shakeIntensity = 0;

    this.player.reset();
    this.enemies.reset();
    this.projectiles.clear();
    this.particles.clear();

    const envConfig =
      startLevel === 3
        ? LEVEL_3_SNOW
        : startLevel === 2
        ? LEVEL_2_DESERT
        : LEVEL_1_VALLEY;
    this.env.loadLevel(envConfig);
    this.audio.setAmbienceLevel(startLevel);
    this.audio.setMusicState('detected');
    this.lastLockedId = null;

    this.enemies.startWave(1, startLevel);
    this.hud.showWaveBanner({
      title: `LEVEL 0${startLevel} • WAVE 01`,
      subtitle: envConfig.name.toUpperCase(),
    });
  }

  private tryFireMissile(): void {
    if (this.phase !== 'playing' || this.missileTimer > 0) return;
    const targetId = this.lockedTarget ? this.lockedTarget.id : -1;
    this.projectiles.spawnMissile(this.player.group.position, targetId);
    this.missileTimer = MISSILE_COOLDOWN;
    this.audio.playMissile();
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
  }

  private registerKill(baseScore: number, isBoss: boolean): void {
    this.score += baseScore * this.combo;
    this.combo = Math.min(8, this.combo * 2);
    this.comboTimer = COMBO_DECAY_SECONDS;
    this.audio.playExplosion(isBoss);
    this.shakeIntensity = Math.max(this.shakeIntensity, isBoss ? 0.55 : 0.22);
    this.savePersistence();
  }

  private damagePlayer(amount: number): void {
    if (this.phase !== 'playing' || this.invulnTimer > 0) return;
    this.invulnTimer = 0.35;
    this.hull = Math.max(0, this.hull - amount);
    this.player.flashHit();
    this.audio.playDamage();
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.38);

    if (this.hull <= 0) {
      this.player.group.visible = false;
      this.particles.spawnExplosion(
        this.player.group.position.x,
        this.player.group.position.y,
        this.player.group.position.z,
        1.65
      );
      this.audio.stopMaster();
      this.phase = 'gameover';
      this.savePersistence();
    }
  }

  private update(dt: number): void {
    if (this.paused) {
      return;
    }

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    }

    // Scroll terrain & particles continuously
    this.env.update(dt, this.phase === 'playing' ? 1 : 0.72);
    this.particles.update(dt);

    // Exhaust ribbons from player jet
    this.exhaustTimer -= dt;
    if (this.exhaustTimer <= 0) {
      this.exhaustTimer = 0.032;
      const [leftEx, rightEx] = this.player.getExhaustPositions();
      this.particles.spawnRibbon(leftEx.x, leftEx.y, leftEx.z, 0x5ff7ff, 0.65, 28);
      this.particles.spawnRibbon(rightEx.x, rightEx.y, rightEx.z, 0x5ff7ff, 0.65, 28);
    }

    if (this.phase === 'title') {
      this.audio.updateEngineIntensity(0.25);
      this.audio.setMusicState('exploration');
      this.player.setThrottle(0.35);
      this.titleOrbitTime += dt;
      this.player.update(dt, Math.sin(this.titleOrbitTime * 0.7) * 0.25, Math.cos(this.titleOrbitTime * 0.9) * 0.15);
      const camX = Math.sin(this.titleOrbitTime * 0.35) * 6.5;
      const camY = 2.6 + Math.sin(this.titleOrbitTime * 0.5) * 0.5;
      const camZ = 6.8 + Math.cos(this.titleOrbitTime * 0.35) * 1.4;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(0, 0.2, -6);
      this.renderHud();
      return;
    }

    if (this.phase !== 'playing') {
      this.audio.updateEngineIntensity(0.08);
      this.player.setThrottle(0.15);
      // Gentle settle camera on gameover/victory
      this.projectiles.update(dt, this.enemies.getActiveEnemies(), this.particles);
      this.enemies.update(dt, this.player.group.position, this.projectiles);
      this.camera.position.lerp(new THREE.Vector3(0, 2.8, 8.5), 1 - Math.exp(-3 * dt));
      this.camera.lookAt(0, 0, -12);
      this.renderHud();
      return;
    }

    // Gather keyboard + pointer input
    let inX = 0;
    let inY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inY -= 1;

    inX = THREE.MathUtils.clamp(inX + this.pointerVelX, -1, 1);
    inY = THREE.MathUtils.clamp(inY + this.pointerVelY, -1, 1);

    // Decay relative pointer delta
    const pointerDecay = Math.exp(-10 * dt);
    this.pointerVelX *= pointerDecay;
    this.pointerVelY *= pointerDecay;

    const wantFire = this.keys.has('Space') || this.touchAutoFire;

    // Launch boost surge (1.0 decaying to ~0.55 over 1.2s) + steering/firing boost
    if (this.launchBoostTimer > 0) {
      this.launchBoostTimer = Math.max(0, this.launchBoostTimer - dt);
    }
    const launchThrottle = 0.55 + (this.launchBoostTimer / 1.2) * 0.45;
    const steerMag = Math.min(1, Math.hypot(inX, inY));
    const activeThrottle = THREE.MathUtils.clamp(
      Math.max(launchThrottle, 0.45 + steerMag * 0.45 + (wantFire ? 0.2 : 0)),
      0,
      1
    );
    this.player.setThrottle(activeThrottle);
    this.player.update(dt, inX, inY);
    this.audio.updateEngineIntensity(activeThrottle);

    // Occasional glowing ember/spark particles from nozzles during high throttle
    if (activeThrottle > 0.72) {
      this.emberTimer -= dt;
      if (this.emberTimer <= 0) {
        this.emberTimer = 0.045;
        const [leftEx, rightEx] = this.player.getExhaustPositions();
        this.particles.spawnHitSparks(leftEx.x, leftEx.y, leftEx.z + 0.5, 0xffaa44);
        this.particles.spawnHitSparks(rightEx.x, rightEx.y, rightEx.z + 0.5, 0x70f8ff);
      }
    }

    // Combo decay
    if (this.combo > 1) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    // Missile cooldown
    if (this.missileTimer > 0) {
      this.missileTimer = Math.max(0, this.missileTimer - dt);
    }

    // Twin laser firing
    this.laserTimer -= dt;
    if (wantFire && this.laserTimer <= 0) {
      this.laserTimer = LASER_COOLDOWN;
      const [leftMuzzle, rightMuzzle] = this.player.getMuzzlePositions();
      this.projectiles.spawnPlayerLasers(leftMuzzle, rightMuzzle);
      this.player.triggerMuzzleFlash();
      if (this.onLaserFire) {
        this.onLaserFire();
      } else {
        this.audio.playLaser();
      }
    }

    // Update enemies & projectiles
    const activeEnemies = this.enemies.getActiveEnemies();
    this.projectiles.update(dt, activeEnemies, this.particles);
    this.enemies.update(dt, this.player.group.position, this.projectiles, (isBoss) =>
      this.audio.playEnemyFire(isBoss)
    );

    // Collisions
    this.resolveCollisions();

    // Target lock bracket selection + subtle lock chirp on new target
    this.lockedTarget = this.enemies.findBestConeTarget(this.player.group.position);
    if (this.lockBeepCooldown > 0) this.lockBeepCooldown -= dt;
    const nextLockedId = this.lockedTarget ? this.lockedTarget.id : null;
    if (nextLockedId !== null && nextLockedId !== this.lastLockedId && this.lockBeepCooldown <= 0) {
      this.audio.playTargetLock();
      this.lockBeepCooldown = 0.45;
    }
    this.lastLockedId = nextLockedId;

    // Adaptive music state progression
    const hasBoss = activeEnemies.some((e) => e.kind === 'gunship' && e.hp > 0);
    if (hasBoss) {
      this.audio.setMusicState('boss');
    } else if (activeEnemies.length >= 2 || wantFire) {
      this.audio.setMusicState('combat');
    } else if (activeEnemies.length === 1) {
      this.audio.setMusicState('detected');
    } else {
      this.audio.setMusicState('exploration');
    }

    // Level & Wave progression (Level 1: W1 -> W2 -> W3 -> Level 2: W1 -> W2 -> W3 -> Victory)
    if (this.enemies.isWaveCleared()) {
      const currentLevel = this.enemies.getLevel();
      const currentWave = this.enemies.getWave();
      if (currentWave < 3) {
        const nextWave = currentWave + 1;
        this.enemies.startWave(nextWave, currentLevel);
        this.audio.playWaveClear();
        this.savePersistence();

        this.hud.showWaveBanner({
          title: `LEVEL 0${currentLevel} • WAVE 0${nextWave}`,
          subtitle:
            nextWave === 2
              ? currentLevel === 1
                ? 'INTERCEPTORS ENGAGING'
                : currentLevel === 2
                ? 'ELITE DESERT INTERCEPTORS'
                : 'GLACIAL STRIKE INTERCEPTORS'
              : currentLevel === 1
              ? 'WARNING: VALLEY GUNSHIP'
              : currentLevel === 2
              ? 'WARNING: DESERT GUNSHIP'
              : 'WARNING: FROST GUNSHIP',
        });
      } else if (currentLevel === 1) {
        // Advance from Level 1 Wave 3 to Level 2 Desert Battlefield Wave 1
        this.env.loadLevel(LEVEL_2_DESERT);
        this.audio.setAmbienceLevel(2);
        this.enemies.startWave(1, 2);
        this.hull = Math.min(MAX_HULL, this.hull + 25);
        this.audio.playWaveClear();
        this.savePersistence();

        this.hud.showWaveBanner({
          title: 'LEVEL 02 • WAVE 01',
          subtitle: 'DESERT BATTLEFIELD',
        });
      } else if (currentLevel === 2) {
        // Advance from Level 2 Wave 3 to Level 3 Snow Mountain Region Wave 1
        this.env.loadLevel(LEVEL_3_SNOW);
        this.audio.setAmbienceLevel(3);
        this.enemies.startWave(1, 3);
        this.hull = Math.min(MAX_HULL, this.hull + 25);
        this.audio.playWaveClear();
        this.savePersistence();

        this.hud.showWaveBanner({
          title: 'LEVEL 03 • WAVE 01',
          subtitle: 'SNOW MOUNTAIN REGION',
        });
      } else {
        this.audio.playWaveClear();
        this.audio.setMusicState('victory');
        this.phase = 'victory';
        this.savePersistence();
      }
    }

    // Smooth chase camera + micro camera shake
    const targetCamX = this.player.group.position.x * 0.45;
    const targetCamY = this.player.group.position.y * 0.42 + 2.35;
    const targetCamZ = 6.2;

    const camLerp = 1 - Math.exp(-8 * dt);
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, targetCamX, camLerp);
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, targetCamY, camLerp);
    this.camera.position.z = targetCamZ;

    if (this.shakeIntensity > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.9);
    }

    this.camera.lookAt(
      this.player.group.position.x * 0.3,
      this.player.group.position.y * 0.25 + 0.3,
      -18
    );

    this.renderHud();
  }

  private resolveCollisions(): void {
    const activeEnemies = this.enemies.getActiveEnemies();
    const pPos = this.player.group.position;

    // 1. Player Lasers vs Enemies
    for (let li = 0; li < this.projectiles.lasers.length; li++) {
      const l = this.projectiles.lasers[li];
      if (!l.active) continue;

      for (let ei = 0; ei < activeEnemies.length; ei++) {
        const e = activeEnemies[ei];
        if (e.hp <= 0) continue;
        const distSq = (l.x - e.x) ** 2 + (l.y - e.y) ** 2 + (l.z - e.z) ** 2;
        const hitR = l.radius + e.radius;
        if (distSq <= hitR * hitR) {
          this.projectiles.deactivateLaser(li);
          this.particles.spawnHitSparks(l.x, l.y, l.z, 0x5ff7ff);
          const damaged = this.enemies.damageEnemy(e.id, 1);
          if (damaged && damaged.hp <= 0) {
            const isBoss = damaged.kind === 'gunship';
            this.particles.spawnExplosion(damaged.x, damaged.y, damaged.z, isBoss ? 2.1 : 1.0);
            this.registerKill(damaged.scoreValue, isBoss);
          } else {
            this.audio.playHit();
          }
          break;
        }
      }
    }

    // 2. Homing Missiles vs Enemies (with splash damage)
    for (const m of this.projectiles.missiles) {
      if (!m.active) continue;
      let hit = false;
      for (const e of activeEnemies) {
        if (e.hp <= 0) continue;
        const distSq = (m.x - e.x) ** 2 + (m.y - e.y) ** 2 + (m.z - e.z) ** 2;
        const hitR = 0.8 + e.radius;
        if (distSq <= hitR * hitR) {
          hit = true;
          break;
        }
      }
      if (hit) {
        m.active = false;
        m.mesh.visible = false;
        this.particles.spawnExplosion(m.x, m.y, m.z, 1.55);
        this.audio.playExplosion(true);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.32);

        // Splash damage to all enemies in radius
        for (const e of [...activeEnemies]) {
          if (e.hp <= 0) continue;
          const dist = Math.hypot(m.x - e.x, m.y - e.y, m.z - e.z);
          if (dist <= MISSILE_SPLASH_RADIUS + e.radius) {
            const damaged = this.enemies.damageEnemy(e.id, 8);
            if (damaged && damaged.hp <= 0) {
              const isBoss = damaged.kind === 'gunship';
              this.particles.spawnExplosion(damaged.x, damaged.y, damaged.z, isBoss ? 2.1 : 1.0);
              this.registerKill(damaged.scoreValue, isBoss);
            }
          }
        }
      }
    }

    // 3. Enemy Fiery Tracers vs Player (accurate local-space fuselage + wing hitbox)
    for (let bi = 0; bi < this.projectiles.enemyBolts.length; bi++) {
      const b = this.projectiles.enemyBolts[bi];
      if (!b.active) continue;
      if (this.player.containsProjectile(b.x, b.y, b.z, b.radius)) {
        this.projectiles.deactivateEnemyBolt(bi);
        this.particles.spawnHitSparks(b.x, b.y, b.z, 0xff8b2c);
        this.damagePlayer(5);
      }
    }

    // 4. Enemy Ship Ramming Player
    for (const e of [...activeEnemies]) {
      if (e.hp <= 0) continue;
      const distSq = (e.x - pPos.x) ** 2 + (e.y - pPos.y) ** 2 + (e.z - pPos.z) ** 2;
      const hitR = e.radius + this.player.hitRadius;
      if (distSq <= hitR * hitR) {
        this.enemies.damageEnemy(e.id, 999);
        this.particles.spawnExplosion(e.x, e.y, e.z, 1.1);
        this.damagePlayer(10);
      }
    }
  }

  private renderHud(): void {
    const lockScreenPos = { x: 0, y: 0, visible: false, distanceMeters: 0 };
    if (this.phase === 'playing' && this.lockedTarget) {
      this.projVec.set(this.lockedTarget.x, this.lockedTarget.y, this.lockedTarget.z);
      const dist = this.projVec.distanceTo(this.player.group.position);
      this.projVec.project(this.camera);
      if (this.projVec.z < 1) {
        lockScreenPos.x = (this.projVec.x * 0.5 + 0.5) * window.innerWidth;
        lockScreenPos.y = (-this.projVec.y * 0.5 + 0.5) * window.innerHeight;
        lockScreenPos.visible = true;
        lockScreenPos.distanceMeters = Math.max(10, Math.round(dist * 12));
      }
    }

    const snapshot: HudSnapshot = {
      phase: this.phase,
      hull: this.hull,
      maxHull: MAX_HULL,
      level: this.enemies.getLevel(),
      wave: this.enemies.getWave(),
      score: this.score,
      combo: this.combo,
      comboDecayRatio: this.combo > 1 ? this.comboTimer / COMBO_DECAY_SECONDS : 0,
      missileProgress: 1 - this.missileTimer / MISSILE_COOLDOWN,
      missileReady: this.missileTimer <= 0,
      muted: this.audio.isMuted(),
      quality: this.quality,
      bestScore: this.bestScore,
      bestWave: this.bestWave,
      lockScreenPos,
    };

    this.hud.render(snapshot);
  }

  public dispose(): void {
    window.cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.env.dispose();
    this.enemies.dispose();
    this.projectiles.dispose();
    this.particles.dispose();
    this.renderer.dispose();
  }
}

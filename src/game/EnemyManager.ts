import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import enemyGlbUrl from '../assets/enemy_fighter_textured.glb?url';
import type { Projectiles } from './Projectiles';
import type { EnemyKind, TargetableEnemy } from './types';

interface EnemyInstance extends TargetableEnemy {
  active: boolean;
  maxHp: number;
  scoreValue: number;
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  originalEmissives: THREE.Color[];
  hitFlashTimer: number;
  phaseOffset: number;
  baseX: number;
  baseY: number;
  targetZ: number;
  fireTimer: number;
  age: number;
}

export class EnemyManager {
  private readonly scene: THREE.Scene;
  private readonly enemies: EnemyInstance[] = [];
  private nextId = 1;

  private level = 1;
  private wave = 1;
  private waveSpawned = 0;
  private waveTargetCount = 8;
  private spawnTimer = 0.8;
  private bossSpawned = false;

  private enemyTemplate: THREE.Group | null = null;

  // Shared geometries disposed on cleanup
  private readonly disposableGeos: THREE.BufferGeometry[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.loadEnemyGlb();
  }

  private loadEnemyGlb(): void {
    const loader = new GLTFLoader();
    loader.load(enemyGlbUrl, (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;

      model.position.sub(center);
      model.scale.setScalar(1 / maxDim);

      const wrapper = new THREE.Group();
      wrapper.rotation.y = Math.PI; // Face +Z toward the player
      wrapper.add(model);
      this.enemyTemplate = wrapper;
    });
  }

  public reset(): void {
    for (const e of this.enemies) {
      this.scene.remove(e.group);
      for (const m of e.materials) m.dispose();
    }
    this.enemies.length = 0;
    this.level = 1;
    this.wave = 1;
    this.waveSpawned = 0;
    this.waveTargetCount = 8;
    this.spawnTimer = 0.8;
    this.bossSpawned = false;
  }

  public getLevel(): number {
    return this.level;
  }

  public getWave(): number {
    return this.wave;
  }

  public startWave(waveNum: number, levelNum = this.level): void {
    this.level = levelNum;
    this.wave = waveNum;
    this.waveSpawned = 0;
    this.bossSpawned = false;
    if (levelNum === 1) {
      if (waveNum === 1) {
        this.waveTargetCount = 8;
        this.spawnTimer = 0.6;
      } else if (waveNum === 2) {
        this.waveTargetCount = 12;
        this.spawnTimer = 0.7;
      } else {
        this.waveTargetCount = 9;
        this.spawnTimer = 0.75;
      }
    } else if (levelNum === 2) {
      if (waveNum === 1) {
        this.waveTargetCount = 10;
        this.spawnTimer = 0.6;
      } else if (waveNum === 2) {
        this.waveTargetCount = 14;
        this.spawnTimer = 0.62;
      } else {
        this.waveTargetCount = 11;
        this.spawnTimer = 0.7;
      }
    } else {
      // Level 3 Snow Mountain Region: apex enemy jets & heavy gunship
      if (waveNum === 1) {
        this.waveTargetCount = 12;
        this.spawnTimer = 0.56;
      } else if (waveNum === 2) {
        this.waveTargetCount = 16;
        this.spawnTimer = 0.58;
      } else {
        this.waveTargetCount = 13;
        this.spawnTimer = 0.65;
      }
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.disposableGeos.push(geo);
    return geo;
  }

  private createEnemyMesh(kind: EnemyKind): {
    group: THREE.Group;
    materials: THREE.MeshStandardMaterial[];
    originalEmissives: THREE.Color[];
  } {
    const group = new THREE.Group();
    const materials: THREE.MeshStandardMaterial[] = [];
    const originalEmissives: THREE.Color[] = [];

    const reg = (mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
      materials.push(mat);
      originalEmissives.push(mat.emissive.clone());
      return mat;
    };

    if (this.enemyTemplate) {
      const clone = this.enemyTemplate.clone(true);
      const isLv2 = this.level === 2;
      const isLv3 = this.level >= 3;
      const targetScale =
        kind === 'gunship'
          ? isLv3
            ? 10.6
            : isLv2
            ? 9.6
            : 8.4
          : kind === 'interceptor'
          ? isLv3
            ? 4.8
            : isLv2
            ? 4.4
            : 3.8
          : isLv3
          ? 3.6
          : isLv2
          ? 3.3
          : 2.9;
      clone.scale.setScalar(targetScale);

      clone.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const srcMats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats = srcMats.map((m) => {
          const cloned = m.clone();
          if (cloned instanceof THREE.MeshStandardMaterial) {
            cloned.roughness = Math.min(cloned.roughness, 0.48);
            cloned.metalness = Math.max(cloned.metalness, 0.28);
            if (kind === 'gunship') {
              cloned.emissive.setHex(isLv2 ? 0x541806 : 0x3a1204);
            } else if (isLv2) {
              cloned.emissive.setHex(0x1f0a06);
            }
            reg(cloned);
          }
          return cloned;
        });
        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
      });

      group.add(clone);
      return { group, materials, originalEmissives };
    }

    if (kind === 'gunship') {
      // Wave 3 Charcoal & Orange-Glow Gunship Mini-Boss
      const charcoal = reg(
        new THREE.MeshStandardMaterial({
          color: 0x353b47,
          roughness: 0.48,
          metalness: 0.35,
          flatShading: true,
        })
      );
      const darkArmor = reg(
        new THREE.MeshStandardMaterial({
          color: 0x20252e,
          roughness: 0.55,
          metalness: 0.4,
          flatShading: true,
        })
      );
      const orangeGlow = reg(
        new THREE.MeshStandardMaterial({
          color: 0xff8a2b,
          emissive: 0xff5a12,
          emissiveIntensity: 1.4,
          roughness: 0.3,
          flatShading: true,
        })
      );

      // Heavy central hull
      const hull = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.6, 1.15, 4.4)), charcoal);
      group.add(hull);

      // Armored nose bridge
      const nose = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.4, 0.75, 1.6)), darkArmor);
      nose.position.set(0, -0.1, 2.5);
      group.add(nose);

      // Swept heavy wings
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.4, 0.25, 1.8)), charcoal);
        wing.position.set(side * 2.6, 0.05, -0.2);
        wing.rotation.y = side * 0.28;
        wing.rotation.z = -side * 0.08;
        group.add(wing);

        // Twin angled tail fins
        const fin = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.18, 1.35, 1.1)), darkArmor);
        fin.position.set(side * 1.1, 0.85, -1.65);
        fin.rotation.z = -side * 0.38;
        group.add(fin);

        // Underwing orange thrusters / weapon pods
        const pod = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 1.4, 6)), orangeGlow);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(side * 1.55, -0.5, 0.6);
        group.add(pod);
      }
    } else {
      // Red-accented low-poly drone / interceptor
      const isInterceptor = kind === 'interceptor';
      const scale = isInterceptor ? 1.22 : 0.95;

      const redMat = reg(
        new THREE.MeshStandardMaterial({
          color: isInterceptor ? 0xc92c34 : 0xa8242b,
          roughness: 0.45,
          metalness: 0.22,
          flatShading: true,
        })
      );
      const darkMat = reg(
        new THREE.MeshStandardMaterial({
          color: 0x222630,
          roughness: 0.5,
          metalness: 0.35,
          flatShading: true,
        })
      );
      const glowMat = reg(
        new THREE.MeshStandardMaterial({
          color: 0xff7b2e,
          emissive: 0xff4512,
          emissiveIntensity: 1.2,
          roughness: 0.35,
          flatShading: true,
        })
      );

      const body = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.75 * scale, 0.34 * scale, 2.2 * scale)),
        redMat
      );
      group.add(body);

      const nose = new THREE.Mesh(
        this.trackGeo(new THREE.ConeGeometry(0.36 * scale, 1.05 * scale, 4)),
        darkMat
      );
      nose.rotateY(Math.PI / 4);
      nose.rotateX(Math.PI / 2);
      nose.scale.set(1, 0.55, 1);
      nose.position.set(0, -0.02, 1.55 * scale);
      group.add(nose);

      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(1.55 * scale, 0.08 * scale, 0.85 * scale)),
          redMat
        );
        wing.position.set(side * 1.05 * scale, 0, -0.15 * scale);
        wing.rotation.y = side * 0.42;
        group.add(wing);

        const fin = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(0.08 * scale, 0.52 * scale, 0.55 * scale)),
          darkMat
        );
        fin.position.set(side * 0.42 * scale, 0.3 * scale, -0.85 * scale);
        fin.rotation.z = -side * 0.35;
        group.add(fin);
      }

      const core = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(0.45 * scale, 0.22 * scale, 0.28 * scale)),
        glowMat
      );
      core.position.set(0, 0, -1.12 * scale);
      group.add(core);
    }

    return { group, materials, originalEmissives };
  }

  private spawnEnemy(kind: EnemyKind): void {
    const { group, materials, originalEmissives } = this.createEnemyMesh(kind);

    const isBoss = kind === 'gunship';
    const isLv2 = this.level === 2;
    const isLv3 = this.level >= 3;
    const baseX = isBoss ? 0 : (Math.random() - 0.5) * 14;
    const baseY = isBoss ? 1.4 : (Math.random() - 0.3) * 5.2;
    const startZ = isBoss ? -85 : -78 - Math.random() * 14;
    const targetZ = isBoss ? -35 : -16 - Math.random() * 16;

    group.position.set(baseX, baseY, startZ);
    this.scene.add(group);

    const hp = isBoss
      ? isLv3
        ? 120
        : isLv2
        ? 90
        : 64
      : kind === 'interceptor'
      ? isLv3
        ? 8
        : isLv2
        ? 6
        : 4
      : isLv3
      ? 4
      : isLv2
      ? 3
      : 2;
    const radius = isBoss
      ? isLv3
        ? 3.95
        : isLv2
        ? 3.6
        : 3.2
      : kind === 'interceptor'
      ? isLv3
        ? 1.62
        : isLv2
        ? 1.48
        : 1.25
      : isLv3
      ? 1.35
      : isLv2
      ? 1.22
      : 1.05;
    const scoreValue = isBoss
      ? isLv3
        ? 6500
        : isLv2
        ? 4500
        : 2800
      : kind === 'interceptor'
      ? isLv3
        ? 600
        : isLv2
        ? 450
        : 300
      : isLv3
      ? 300
      : isLv2
      ? 220
      : 150;

    this.enemies.push({
      id: this.nextId++,
      kind,
      x: baseX,
      y: baseY,
      z: startZ,
      radius,
      hp,
      maxHp: hp,
      scoreValue,
      active: true,
      group,
      materials,
      originalEmissives,
      hitFlashTimer: 0,
      phaseOffset: Math.random() * Math.PI * 2,
      baseX,
      baseY,
      targetZ,
      fireTimer: isBoss ? 1.6 : 1.3 + Math.random() * 1.4,
      age: 0,
    });
  }

  public damageEnemy(id: number, amount: number): EnemyInstance | null {
    const enemy = this.enemies.find((e) => e.id === id && e.active);
    if (!enemy) return null;

    enemy.hp -= amount;
    enemy.hitFlashTimer = 0.05;
    for (const mat of enemy.materials) {
      mat.emissive.setHex(0xffffff);
    }

    if (enemy.hp <= 0) {
      enemy.active = false;
      this.scene.remove(enemy.group);
      for (const mat of enemy.materials) mat.dispose();
    }
    return enemy;
  }

  public getActiveEnemies(): readonly EnemyInstance[] {
    return this.enemies;
  }

  public isWaveCleared(): boolean {
    return this.waveSpawned >= this.waveTargetCount && this.enemies.length === 0;
  }

  public findBestConeTarget(playerPos: THREE.Vector3): TargetableEnemy | null {
    let best: EnemyInstance | null = null;
    let bestScore = Infinity;

    for (const e of this.enemies) {
      if (!e.active || e.hp <= 0 || e.z > -4) continue;
      const dx = e.x - playerPos.x;
      const dy = e.y - playerPos.y;
      const dz = e.z - playerPos.z;
      const dist = Math.hypot(dx, dy, dz);
      const lateral = Math.hypot(dx, dy);
      // Cone check (~32 deg)
      if (lateral > Math.abs(dz) * 0.65) continue;
      const metric = lateral * 2.2 + dist * 0.35;
      if (metric < bestScore) {
        bestScore = metric;
        best = e;
      }
    }
    return best;
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    projectiles: Projectiles,
    onEnemyFire?: (isBoss: boolean) => void
  ): void {
    // Spawner logic
    if (this.waveSpawned < this.waveTargetCount) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        if (this.wave === 3 && !this.bossSpawned) {
          this.bossSpawned = true;
          this.spawnEnemy('gunship');
          this.waveSpawned++;
          this.spawnTimer = 2.4;
        } else {
          const kind: EnemyKind =
            this.level >= 2
              ? this.wave === 1
                ? Math.random() < 0.5 ? 'interceptor' : 'drone'
                : 'interceptor'
              : this.wave === 1
              ? 'drone'
              : this.wave === 2
              ? Math.random() < 0.6 ? 'interceptor' : 'drone'
              : 'interceptor';
          this.spawnEnemy(kind);
          this.waveSpawned++;
          this.spawnTimer =
            this.level >= 2
              ? this.wave === 1 ? 0.9 : this.wave === 2 ? 0.8 : 1.75
              : this.wave === 1 ? 1.1 : this.wave === 2 ? 0.95 : 1.95;
        }
      }
    }

    // Update active enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.active) {
        this.enemies.splice(i, 1);
        continue;
      }

      e.age += dt;

      // Hit-flash 50ms decay (per-instance materials only)
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer <= 0) {
          for (let m = 0; m < e.materials.length; m++) {
            e.materials[m].emissive.copy(e.originalEmissives[m]);
          }
        }
      }

      if (e.kind === 'gunship') {
        // Approach Z = -35 and strafe
        e.z = THREE.MathUtils.lerp(e.z, e.targetZ, 1 - Math.exp(-1.6 * dt));
        const nextX = Math.sin(e.age * 0.75) * 6.2;
        const nextY = 1.4 + Math.cos(e.age * 1.1) * 1.1;
        const vx = (nextX - e.x) / Math.max(dt, 0.001);
        e.x = nextX;
        e.y = nextY;
        e.group.rotation.z = THREE.MathUtils.clamp(-vx * 0.04, -0.35, 0.35);

        // Spread fiery tracer bursts (balanced intensity so players can advance smoothly)
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && e.z > -42) {
          e.fireTimer = this.level >= 2 ? 2.4 : 2.8;
          onEnemyFire?.(true);
          const dx = playerPos.x - e.x;
          const dy = playerPos.y - e.y;
          const dz = playerPos.z - e.z;
          const len = Math.hypot(dx, dy, dz) || 1;
          const baseSpeed = this.level >= 2 ? 24 : 21;
          const halfSpread = this.level >= 2 ? 2 : 1;
          for (let s = -halfSpread; s <= halfSpread; s++) {
            const spreadAngle = s * 0.14;
            const dirX = dx / len + Math.sin(spreadAngle) * 0.85;
            const dirY = dy / len;
            const dirZ = dz / len;
            projectiles.spawnEnemyBolt(
              e.x,
              e.y - 0.4,
              e.z + 2.2,
              dirX * baseSpeed,
              dirY * baseSpeed,
              dirZ * baseSpeed
            );
          }
        }
      } else {
        // Drones & interceptors weave toward targetZ then pass or strafe
        const speedZ = e.kind === 'interceptor' ? 18 : 14;
        if (e.z < e.targetZ) {
          e.z += speedZ * dt;
        } else {
          // Hold dogfight zone briefly, then fly past player
          const holdSpeed = e.age > 6.5 ? 19 : 2.2;
          e.z += holdSpeed * dt;
        }

        const weaveFreq = e.kind === 'interceptor' ? 2.1 : 1.5;
        const weaveAmp = e.kind === 'interceptor' ? 3.2 : 2.2;
        const nextX = THREE.MathUtils.clamp(
          e.baseX + Math.sin(e.age * weaveFreq + e.phaseOffset) * weaveAmp,
          -9,
          9
        );
        const nextY = THREE.MathUtils.clamp(
          e.baseY + Math.cos(e.age * 1.4 + e.phaseOffset) * 1.2,
          -3.2,
          4.2
        );
        const vx = (nextX - e.x) / Math.max(dt, 0.001);
        e.x = nextX;
        e.y = nextY;
        e.group.rotation.z = THREE.MathUtils.clamp(-vx * 0.05, -0.55, 0.55);

        // Aimed fiery tracer shot (reduced fire intensity for fair progression)
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && e.z > -46 && e.z < -8) {
          const baseCd = e.kind === 'interceptor' ? 2.5 : 3.2;
          e.fireTimer = this.level >= 2 ? baseCd * 0.88 : baseCd;
          onEnemyFire?.(false);
          const dx = playerPos.x - e.x;
          const dy = playerPos.y - e.y;
          const dz = playerPos.z - e.z;
          const len = Math.hypot(dx, dy, dz) || 1;
          const speed = (e.kind === 'interceptor' ? 23 : 19) + (this.level >= 2 ? 2.5 : 0);
          projectiles.spawnEnemyBolt(
            e.x,
            e.y,
            e.z + 1.4,
            (dx / len) * speed,
            (dy / len) * speed,
            (dz / len) * speed
          );
        }

        // Recycle if flown past camera
        if (e.z > 10) {
          e.active = false;
          this.scene.remove(e.group);
          for (const mat of e.materials) mat.dispose();
          this.enemies.splice(i, 1);
          continue;
        }
      }

      e.group.position.set(e.x, e.y, e.z);
    }
  }

  public dispose(): void {
    this.reset();
    for (const geo of this.disposableGeos) {
      geo.dispose();
    }
    this.disposableGeos.length = 0;
  }
}

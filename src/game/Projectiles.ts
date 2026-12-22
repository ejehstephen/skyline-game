import * as THREE from 'three';
import type { Particles } from './Particles';
import type { TargetableEnemy } from './types';

export interface ActiveLaser {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  radius: number;
}

export interface ActiveEnemyBolt {
  active: boolean;
  x: number;
  y: number;
  z: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  radius: number;
  trailTimer: number;
}

export interface ActiveMissile {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  targetId: number;
  smokeTimer: number;
  mesh: THREE.Group;
}

const LASER_POOL = 72;
const ENEMY_BOLT_POOL = 64;
const MISSILE_POOL = 6;

export class Projectiles {
  private readonly laserMesh: THREE.InstancedMesh;
  private readonly laserCoreMesh: THREE.InstancedMesh;
  private readonly enemyBoltMesh: THREE.InstancedMesh;
  private readonly enemyCoreMesh: THREE.InstancedMesh;

  public readonly lasers: ActiveLaser[] = [];
  public readonly enemyBolts: ActiveEnemyBolt[] = [];
  public readonly missiles: ActiveMissile[] = [];

  private readonly dummy = new THREE.Object3D();
  private readonly lookTarget = new THREE.Vector3();
  private readonly missileGeo: THREE.CylinderGeometry;
  private readonly missileTipGeo: THREE.ConeGeometry;
  private readonly missileBodyMat: THREE.MeshStandardMaterial;
  private readonly missileGlowMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    // Player twin autocannon tracers: bold, straight ballistic streaks anchored at barrel
    const laserGeo = new THREE.CylinderGeometry(0.068, 0.165, 6.4, 8);
    laserGeo.rotateX(Math.PI / 2);
    laserGeo.translate(0, 0, -3.2);
    const laserMat = new THREE.MeshBasicMaterial({
      color: 0x1eb8ff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.laserMesh = new THREE.InstancedMesh(laserGeo, laserMat, LASER_POOL);
    this.laserMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.laserMesh.frustumCulled = false;
    scene.add(this.laserMesh);

    const laserCoreGeo = new THREE.CylinderGeometry(0.032, 0.082, 5.2, 6);
    laserCoreGeo.rotateX(Math.PI / 2);
    laserCoreGeo.translate(0, 0, -2.6);
    const laserCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf0fdff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.laserCoreMesh = new THREE.InstancedMesh(laserCoreGeo, laserCoreMat, LASER_POOL);
    this.laserCoreMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.laserCoreMesh.frustumCulled = false;
    scene.add(this.laserCoreMesh);

    // Enemy fiery outer tracer streak (tapered dart oriented along velocity)
    const boltGeo = new THREE.ConeGeometry(0.18, 2.2, 8);
    boltGeo.rotateX(Math.PI / 2);
    const boltMat = new THREE.MeshBasicMaterial({
      color: 0xff5a14,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.enemyBoltMesh = new THREE.InstancedMesh(boltGeo, boltMat, ENEMY_BOLT_POOL);
    this.enemyBoltMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.enemyBoltMesh.frustumCulled = false;
    scene.add(this.enemyBoltMesh);

    // Hot white-gold inner fire core for enemy tracers
    const coreGeo = new THREE.ConeGeometry(0.08, 1.35, 6);
    coreGeo.rotateX(Math.PI / 2);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xffe28a,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.enemyCoreMesh = new THREE.InstancedMesh(coreGeo, coreMat, ENEMY_BOLT_POOL);
    this.enemyCoreMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.enemyCoreMesh.frustumCulled = false;
    scene.add(this.enemyCoreMesh);

    this.dummy.position.set(0, -9999, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();

    for (let i = 0; i < LASER_POOL; i++) {
      this.lasers.push({
        active: false,
        x: 0,
        y: -9999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        radius: 0.55,
      });
      this.laserMesh.setMatrixAt(i, this.dummy.matrix);
      this.laserCoreMesh.setMatrixAt(i, this.dummy.matrix);
    }

    for (let i = 0; i < ENEMY_BOLT_POOL; i++) {
      this.enemyBolts.push({
        active: false,
        x: 0,
        y: -9999,
        z: 0,
        prevX: 0,
        prevY: -9999,
        prevZ: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        radius: 0.22,
        trailTimer: 0,
      });
      this.enemyBoltMesh.setMatrixAt(i, this.dummy.matrix);
      this.enemyCoreMesh.setMatrixAt(i, this.dummy.matrix);
    }

    // Pre-allocated homing missile meshes
    this.missileGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.95, 6);
    this.missileGeo.rotateX(Math.PI / 2);
    this.missileTipGeo = new THREE.ConeGeometry(0.12, 0.35, 6);
    this.missileTipGeo.rotateX(-Math.PI / 2);
    this.missileBodyMat = new THREE.MeshStandardMaterial({
      color: 0xedf2f7,
      roughness: 0.4,
      flatShading: true,
    });
    this.missileGlowMat = new THREE.MeshBasicMaterial({ color: 0xff9f38 });

    for (let i = 0; i < MISSILE_POOL; i++) {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(this.missileGeo, this.missileBodyMat);
      const tip = new THREE.Mesh(this.missileTipGeo, this.missileGlowMat);
      tip.position.z = -0.62;
      grp.add(body, tip);
      grp.visible = false;
      scene.add(grp);

      this.missiles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: -52,
        life: 0,
        targetId: -1,
        smokeTimer: 0,
        mesh: grp,
      });
    }
  }

  public spawnPlayerLasers(leftPos: THREE.Vector3, rightPos: THREE.Vector3): void {
    const positions = [leftPos, rightPos];
    for (const pos of positions) {
      for (const l of this.lasers) {
        if (!l.active) {
          l.active = true;
          l.x = pos.x;
          l.y = pos.y;
          l.z = pos.z;
          l.vx = 0;
          l.vy = 0;
          l.vz = -105;
          l.life = 1.25;
          break;
        }
      }
    }
  }

  public spawnMissile(origin: THREE.Vector3, targetId: number): void {
    for (const m of this.missiles) {
      if (!m.active) {
        m.active = true;
        m.x = origin.x;
        m.y = origin.y - 0.15;
        m.z = origin.z - 0.8;
        m.vx = 0;
        m.vy = 0;
        m.vz = -54;
        m.life = 2.8;
        m.targetId = targetId;
        m.smokeTimer = 0;
        m.mesh.position.set(m.x, m.y, m.z);
        m.mesh.visible = true;
        break;
      }
    }
  }

  public spawnEnemyBolt(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number
  ): void {
    for (const b of this.enemyBolts) {
      if (!b.active) {
        b.active = true;
        b.x = x;
        b.y = y;
        b.z = z;
        b.prevX = x;
        b.prevY = y;
        b.prevZ = z;
        b.vx = vx;
        b.vy = vy;
        b.vz = vz;
        b.life = 3.2;
        b.trailTimer = 0;
        break;
      }
    }
  }

  public update(
    dt: number,
    enemies: readonly TargetableEnemy[],
    particles: Particles
  ): void {
    // Update player lasers
    let laserDirty = false;
    for (let i = 0; i < this.lasers.length; i++) {
      const l = this.lasers[i];
      if (!l.active) continue;
      laserDirty = true;
      l.life -= dt;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.z += l.vz * dt;

      if (l.life <= 0 || l.z < -130) {
        l.active = false;
        this.dummy.position.set(0, -9999, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.laserMesh.setMatrixAt(i, this.dummy.matrix);
        this.laserCoreMesh.setMatrixAt(i, this.dummy.matrix);
      } else {
        this.dummy.position.set(l.x, l.y, l.z);
        this.dummy.rotation.set(0, 0, 0);
        const pulse = 0.94 + Math.sin(l.life * 60 + i) * 0.12;
        this.dummy.scale.set(pulse, pulse, 1);
        this.dummy.updateMatrix();
        this.laserMesh.setMatrixAt(i, this.dummy.matrix);
        this.laserCoreMesh.setMatrixAt(i, this.dummy.matrix);
      }
    }
    if (laserDirty) {
      this.laserMesh.instanceMatrix.needsUpdate = true;
      this.laserCoreMesh.instanceMatrix.needsUpdate = true;
    }

    // Update enemy fiery tracers
    let boltDirty = false;
    for (let i = 0; i < this.enemyBolts.length; i++) {
      const b = this.enemyBolts[i];
      if (!b.active) continue;
      boltDirty = true;
      b.life -= dt;
      b.prevX = b.x;
      b.prevY = b.y;
      b.prevZ = b.z;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;

      if (b.life <= 0 || b.z > 12) {
        b.active = false;
        this.dummy.position.set(0, -9999, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.enemyBoltMesh.setMatrixAt(i, this.dummy.matrix);
        this.enemyCoreMesh.setMatrixAt(i, this.dummy.matrix);
      } else {
        // Orient fiery tracer dart along its velocity vector
        this.dummy.position.set(b.x, b.y, b.z);
        this.lookTarget.set(b.x + b.vx, b.y + b.vy, b.z + b.vz);
        this.dummy.lookAt(this.lookTarget);
        const flicker = 0.92 + Math.sin(b.life * 45 + i) * 0.14;
        this.dummy.scale.set(flicker, flicker, 1.0 + (flicker - 1.0) * 0.5);
        this.dummy.updateMatrix();
        this.enemyBoltMesh.setMatrixAt(i, this.dummy.matrix);
        this.enemyCoreMesh.setMatrixAt(i, this.dummy.matrix);

        // Emit subtle fiery ember trail
        b.trailTimer -= dt;
        if (b.trailTimer <= 0) {
          b.trailTimer = 0.045;
          particles.spawnRibbon(b.x, b.y, b.z - 0.35, 0xff7722, 0.55, 6);
        }
      }
    }
    if (boltDirty) {
      this.enemyBoltMesh.instanceMatrix.needsUpdate = true;
      this.enemyCoreMesh.instanceMatrix.needsUpdate = true;
    }

    // Update homing missiles
    for (const m of this.missiles) {
      if (!m.active) continue;
      m.life -= dt;
      if (m.life <= 0 || m.z < -120) {
        m.active = false;
        m.mesh.visible = false;
        continue;
      }

      const target = enemies.find((e) => e.id === m.targetId && e.hp > 0);
      if (target) {
        const dx = target.x - m.x;
        const dy = target.y - m.y;
        const dz = target.z - m.z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        const speed = 58;
        const steer = 1 - Math.exp(-8.5 * dt);
        m.vx = THREE.MathUtils.lerp(m.vx, (dx / dist) * speed, steer);
        m.vy = THREE.MathUtils.lerp(m.vy, (dy / dist) * speed, steer);
        m.vz = THREE.MathUtils.lerp(m.vz, (dz / dist) * speed, steer);
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.z += m.vz * dt;
      m.mesh.position.set(m.x, m.y, m.z);
      m.mesh.lookAt(m.x + m.vx, m.y + m.vy, m.z + m.vz);

      m.smokeTimer -= dt;
      if (m.smokeTimer <= 0) {
        m.smokeTimer = 0.02;
        particles.spawnRibbon(m.x, m.y, m.z + 0.4, 0xffb366, 0.9, 14);
      }
    }
  }

  public deactivateLaser(index: number): void {
    const l = this.lasers[index];
    if (!l) return;
    l.active = false;
    this.dummy.position.set(0, -9999, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    this.laserMesh.setMatrixAt(index, this.dummy.matrix);
    this.laserCoreMesh.setMatrixAt(index, this.dummy.matrix);
    this.laserMesh.instanceMatrix.needsUpdate = true;
    this.laserCoreMesh.instanceMatrix.needsUpdate = true;
  }

  public deactivateEnemyBolt(index: number): void {
    const b = this.enemyBolts[index];
    if (!b) return;
    b.active = false;
    this.dummy.position.set(0, -9999, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    this.enemyBoltMesh.setMatrixAt(index, this.dummy.matrix);
    this.enemyCoreMesh.setMatrixAt(index, this.dummy.matrix);
    this.enemyBoltMesh.instanceMatrix.needsUpdate = true;
    this.enemyCoreMesh.instanceMatrix.needsUpdate = true;
  }

  public clear(): void {
    this.dummy.position.set(0, -9999, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();

    for (let i = 0; i < this.lasers.length; i++) {
      this.lasers[i].active = false;
      this.laserMesh.setMatrixAt(i, this.dummy.matrix);
      this.laserCoreMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.laserMesh.instanceMatrix.needsUpdate = true;
    this.laserCoreMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.enemyBolts.length; i++) {
      this.enemyBolts[i].active = false;
      this.enemyBoltMesh.setMatrixAt(i, this.dummy.matrix);
      this.enemyCoreMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.enemyBoltMesh.instanceMatrix.needsUpdate = true;
    this.enemyCoreMesh.instanceMatrix.needsUpdate = true;

    for (const m of this.missiles) {
      m.active = false;
      m.mesh.visible = false;
    }
  }

  public dispose(): void {
    this.laserMesh.geometry.dispose();
    (this.laserMesh.material as THREE.Material).dispose();
    this.laserCoreMesh.geometry.dispose();
    (this.laserCoreMesh.material as THREE.Material).dispose();
    this.enemyBoltMesh.geometry.dispose();
    (this.enemyBoltMesh.material as THREE.Material).dispose();
    this.enemyCoreMesh.geometry.dispose();
    (this.enemyCoreMesh.material as THREE.Material).dispose();
    this.missileGeo.dispose();
    this.missileTipGeo.dispose();
    this.missileBodyMat.dispose();
    this.missileGlowMat.dispose();
  }
}

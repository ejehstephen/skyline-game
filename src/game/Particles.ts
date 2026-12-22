import * as THREE from 'three';
import type { GraphicsQuality } from './types';

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  baseScale: number;
  endScale: number;
  gravity: number;
}

interface ShockwaveSlot {
  active: boolean;
  life: number;
  maxLife: number;
  scale: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface BillboardingSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  startScale: number;
  endScale: number;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
}

const SPARK_POOL_SIZE = 320;
const DEBRIS_POOL_SIZE = 140;
const RIBBON_POOL_SIZE = 160;
const FIRE_PUFF_POOL_SIZE = 48;
const SMOKE_PUFF_POOL_SIZE = 64;
const SHOCKWAVE_POOL_SIZE = 10;

export class Particles {
  private readonly scene: THREE.Scene;
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly debrisMesh: THREE.InstancedMesh;
  private readonly ribbonMesh: THREE.InstancedMesh;

  private readonly sparks: ParticleSlot[] = [];
  private readonly debris: ParticleSlot[] = [];
  private readonly ribbons: ParticleSlot[] = [];
  private readonly firePuffs: BillboardingSlot[] = [];
  private readonly smokePuffs: BillboardingSlot[] = [];
  private readonly shockwaves: ShockwaveSlot[] = [];

  private readonly fireTex: THREE.CanvasTexture;
  private readonly smokeTex: THREE.CanvasTexture;
  private readonly shockwaveGeo: THREE.RingGeometry;
  private readonly flashLight: THREE.PointLight;
  private flashLightTimer = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private quality: GraphicsQuality = 'high';

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    this.fireTex = this.createFireballTexture();
    this.smokeTex = this.createSmokeTexture();
    this.shockwaveGeo = new THREE.RingGeometry(0.65, 1.0, 32);

    // Pooled dynamic explosion flash light
    this.flashLight = new THREE.PointLight(0xffb03b, 0, 38, 1.6);
    scene.add(this.flashLight);

    // 1. Sparks / Burning Embers (White-hot -> Yellow -> Flame Orange -> Deep Red)
    const sparkGeo = new THREE.OctahedronGeometry(0.22, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_POOL_SIZE);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;
    scene.add(this.sparkMesh);

    // 2. Irregular Metallic Aircraft Debris
    const debrisGeo = new THREE.DodecahedronGeometry(0.32, 0);
    debrisGeo.scale(1.35, 0.45, 0.9);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.78,
      flatShading: true,
    });
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, DEBRIS_POOL_SIZE);
    this.debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debrisMesh.frustumCulled = false;
    scene.add(this.debrisMesh);

    // 3. Exhaust & Missile/Tracer Ribbons
    const ribbonGeo = new THREE.DodecahedronGeometry(0.18, 0);
    const ribbonMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.ribbonMesh = new THREE.InstancedMesh(ribbonGeo, ribbonMat, RIBBON_POOL_SIZE);
    this.ribbonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.ribbonMesh.frustumCulled = false;
    scene.add(this.ribbonMesh);

    this.initPool(this.sparks, this.sparkMesh, SPARK_POOL_SIZE);
    this.initPool(this.debris, this.debrisMesh, DEBRIS_POOL_SIZE);
    this.initPool(this.ribbons, this.ribbonMesh, RIBBON_POOL_SIZE);

    // 4. Additive Fireball & White-Hot Flash Sprites
    for (let i = 0; i < FIRE_PUFF_POOL_SIZE; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.fireTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.firePuffs.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 1,
        endScale: 3,
        sprite,
        mat,
      });
    }

    // 5. Expanding Dark Grey & Black Smoke Clouds (#343434 -> #181818)
    for (let i = 0; i < SMOKE_PUFF_POOL_SIZE; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: 0x343434,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      this.scene.add(sprite);
      this.smokePuffs.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 1,
        endScale: 4,
        sprite,
        mat,
      });
    }

    // 6. Expanding Shockwave Rings
    for (let i = 0; i < SHOCKWAVE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff2b0,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({
        active: false,
        life: 0,
        maxLife: 0.36,
        scale: 1,
        mesh,
        mat,
      });
    }
  }

  private createFireballTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    // Multi-lobe turbulent radial fireball
    const puffs = [
      { x: 128, y: 128, r: 96, c0: 'rgba(255,255,255,1)', c1: 'rgba(255,242,0,0.9)', c2: 'rgba(255,101,0,0.55)' },
      { x: 102, y: 112, r: 64, c0: 'rgba(255,242,0,0.85)', c1: 'rgba(255,176,0,0.7)', c2: 'rgba(217,35,15,0.4)' },
      { x: 154, y: 140, r: 62, c0: 'rgba(255,242,0,0.85)', c1: 'rgba(255,101,0,0.7)', c2: 'rgba(217,35,15,0.4)' },
      { x: 132, y: 98, r: 54, c0: 'rgba(255,255,255,0.8)', c1: 'rgba(255,176,0,0.65)', c2: 'rgba(217,35,15,0.35)' },
    ];
    for (const p of puffs) {
      const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
      grad.addColorStop(0, p.c0);
      grad.addColorStop(0.35, p.c1);
      grad.addColorStop(0.7, p.c2);
      grad.addColorStop(1, 'rgba(217,35,15,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    return new THREE.CanvasTexture(canvas);
  }

  private createSmokeTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    const puffs = [
      { x: 128, y: 128, r: 92 },
      { x: 96, y: 118, r: 64 },
      { x: 158, y: 138, r: 66 },
      { x: 122, y: 156, r: 58 },
      { x: 138, y: 96, r: 56 },
    ];
    for (const p of puffs) {
      const grad = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, p.r);
      grad.addColorStop(0, 'rgba(52, 52, 52, 0.85)');
      grad.addColorStop(0.55, 'rgba(34, 34, 34, 0.55)');
      grad.addColorStop(1, 'rgba(20, 20, 20, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    return new THREE.CanvasTexture(canvas);
  }

  private initPool(pool: ParticleSlot[], mesh: THREE.InstancedMesh, size: number): void {
    this.dummy.position.set(0, -9999, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    for (let i = 0; i < size; i++) {
      pool.push({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -9999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        baseScale: 1,
        endScale: 0,
        gravity: 0,
      });
      mesh.setMatrixAt(i, this.dummy.matrix);
      mesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
  }

  private allocSlot(pool: ParticleSlot[]): number {
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) return i;
    }
    return Math.floor(Math.random() * pool.length);
  }

  private allocBillboardingSlot(pool: BillboardingSlot[]): BillboardingSlot {
    for (const slot of pool) {
      if (!slot.active) return slot;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  public spawnExplosion(x: number, y: number, z: number, scale = 1): void {
    // 1. Dynamic explosion point-light flash
    this.flashLight.position.set(x, y, z);
    this.flashLight.intensity = 22 * scale;
    this.flashLightTimer = 0.24;

    // 2. Expanding Shockwave Ring
    const sw = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    sw.active = true;
    sw.maxLife = 0.34;
    sw.life = sw.maxLife;
    sw.scale = scale;
    sw.mesh.position.set(x, y, z);
    sw.mesh.rotation.set(Math.random() * 0.4, Math.random() * 0.4, 0);
    sw.mesh.scale.setScalar(0.5 * scale);
    sw.mesh.visible = true;

    // 3. White-Hot Central Flash + Layered Fireball Plumes
    const fireCount = this.quality === 'high' ? 6 : 3;
    for (let i = 0; i < fireCount; i++) {
      const f = this.allocBillboardingSlot(this.firePuffs);
      const isCore = i === 0;
      f.active = true;
      f.maxLife = isCore ? 0.24 : 0.42 + Math.random() * 0.24;
      f.life = f.maxLife;
      f.x = x + (isCore ? 0 : (Math.random() - 0.5) * 1.4 * scale);
      f.y = y + (isCore ? 0 : (Math.random() - 0.5) * 1.4 * scale);
      f.z = z + (isCore ? 0 : (Math.random() - 0.5) * 1.2 * scale);
      f.vx = isCore ? 0 : (Math.random() - 0.5) * 5.0 * scale;
      f.vy = isCore ? 0 : (Math.random() - 0.3) * 4.5 * scale;
      f.vz = 9 + Math.random() * 4;
      f.startScale = (isCore ? 3.2 : 2.2) * scale;
      f.endScale = (isCore ? 6.8 : 5.4) * scale;
      f.mat.color.setHex(isCore ? 0xffffff : i % 2 === 0 ? 0xfff200 : 0xff6500);
      f.sprite.position.set(f.x, f.y, f.z);
      f.sprite.scale.setScalar(f.startScale);
      f.sprite.visible = true;
    }

    // 4. Expanding Dark Grey & Black Smoke Clouds (#343434)
    const smokeCount = this.quality === 'high' ? 9 : 5;
    for (let i = 0; i < smokeCount; i++) {
      const sm = this.allocBillboardingSlot(this.smokePuffs);
      sm.active = true;
      sm.maxLife = 1.05 + Math.random() * 0.65;
      sm.life = sm.maxLife;
      sm.x = x + (Math.random() - 0.5) * 2.2 * scale;
      sm.y = y + (Math.random() - 0.5) * 2.0 * scale;
      sm.z = z + (Math.random() - 0.5) * 1.8 * scale;
      sm.vx = (Math.random() - 0.5) * 6.5 * scale;
      sm.vy = (Math.random() - 0.25) * 5.5 * scale;
      sm.vz = 11 + Math.random() * 6;
      sm.startScale = 2.2 * scale;
      sm.endScale = (6.8 + Math.random() * 3.0) * scale;
      sm.mat.color.setHex(i % 2 === 0 ? 0x343434 : 0x1e1e1e);
      sm.sprite.position.set(sm.x, sm.y, sm.z);
      sm.sprite.scale.setScalar(sm.startScale);
      sm.sprite.visible = true;
    }

    // 5. Glowing Sparks & Embers (#FFFFFF, #FFF200, #FFB000, #FF6500, #D9230F)
    const sparkCount = this.quality === 'high' ? Math.round(32 * scale) : Math.round(16 * scale);
    const sparkPalette = [0xffffff, 0xfff200, 0xffb000, 0xff6500, 0xd9230f];
    for (let i = 0; i < sparkCount; i++) {
      const idx = this.allocSlot(this.sparks);
      const s = this.sparks[idx];
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = (8 + Math.random() * 19) * scale;

      s.active = true;
      s.maxLife = 0.35 + Math.random() * 0.55;
      s.life = s.maxLife;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = Math.sin(phi) * Math.cos(theta) * speed;
      s.vy = Math.sin(phi) * Math.sin(theta) * speed;
      s.vz = Math.cos(phi) * speed + 11;
      s.rx = Math.random() * Math.PI;
      s.ry = Math.random() * Math.PI;
      s.rz = 0;
      s.vrx = 8;
      s.vry = 8;
      s.vrz = 0;
      s.baseScale = (0.55 + Math.random() * 1.15) * scale;
      s.endScale = 0;
      s.gravity = -6;

      this.tmpColor.setHex(sparkPalette[i % sparkPalette.length]);
      this.sparkMesh.setColorAt(idx, this.tmpColor);
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

    // 6. Irregular Dark Metallic Aircraft Debris
    const debrisCount = this.quality === 'high' ? Math.round(16 * scale) : Math.round(8 * scale);
    const debrisPalette = [0x22252c, 0x383d47, 0x181a20, 0x5c2b1c];
    for (let i = 0; i < debrisCount; i++) {
      const idx = this.allocSlot(this.debris);
      const d = this.debris[idx];
      const theta = Math.random() * Math.PI * 2;
      const speed = (6 + Math.random() * 15) * scale;

      d.active = true;
      d.maxLife = 0.75 + Math.random() * 0.65;
      d.life = d.maxLife;
      d.x = x;
      d.y = y;
      d.z = z;
      d.vx = Math.cos(theta) * speed;
      d.vy = (Math.random() - 0.15) * speed;
      d.vz = (Math.random() - 0.3) * speed + 12;
      d.rx = Math.random() * Math.PI;
      d.ry = Math.random() * Math.PI;
      d.rz = Math.random() * Math.PI;
      d.vrx = (Math.random() - 0.5) * 16;
      d.vry = (Math.random() - 0.5) * 16;
      d.vrz = (Math.random() - 0.5) * 16;
      d.baseScale = (0.65 + Math.random() * 0.95) * scale;
      d.endScale = 0;
      d.gravity = -18;

      this.tmpColor.setHex(debrisPalette[i % debrisPalette.length]);
      this.debrisMesh.setColorAt(idx, this.tmpColor);
    }
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
  }

  public spawnHitSparks(x: number, y: number, z: number, colorHex = 0x5ff7ff): void {
    const count = this.quality === 'high' ? 6 : 3;
    for (let i = 0; i < count; i++) {
      const idx = this.allocSlot(this.sparks);
      const s = this.sparks[idx];
      s.active = true;
      s.maxLife = 0.16 + Math.random() * 0.14;
      s.life = s.maxLife;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = (Math.random() - 0.5) * 10;
      s.vy = (Math.random() - 0.5) * 10;
      s.vz = 6 + Math.random() * 8;
      s.rx = 0;
      s.ry = 0;
      s.rz = 0;
      s.vrx = 8;
      s.vry = 8;
      s.vrz = 0;
      s.baseScale = 0.55 + Math.random() * 0.5;
      s.endScale = 0;
      s.gravity = 0;
      this.tmpColor.setHex(colorHex);
      this.sparkMesh.setColorAt(idx, this.tmpColor);
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  public spawnRibbon(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    scale = 0.8,
    vz = 26
  ): void {
    const idx = this.allocSlot(this.ribbons);
    const r = this.ribbons[idx];
    r.active = true;
    r.maxLife = 0.24 + Math.random() * 0.14;
    r.life = r.maxLife;
    r.x = x + (Math.random() - 0.5) * 0.08;
    r.y = y + (Math.random() - 0.5) * 0.08;
    r.z = z;
    r.vx = (Math.random() - 0.5) * 0.8;
    r.vy = (Math.random() - 0.5) * 0.8;
    r.vz = vz;
    r.rx = 0;
    r.ry = 0;
    r.rz = 0;
    r.vrx = 2;
    r.vry = 2;
    r.vrz = 0;
    r.baseScale = scale;
    r.endScale = 0;
    r.gravity = 0;

    this.tmpColor.setHex(colorHex);
    this.ribbonMesh.setColorAt(idx, this.tmpColor);
    if (this.ribbonMesh.instanceColor) this.ribbonMesh.instanceColor.needsUpdate = true;
  }

  private updatePool(pool: ParticleSlot[], mesh: THREE.InstancedMesh, dt: number): void {
    let dirty = false;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      dirty = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.position.set(0, -9999, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      const t = p.life / p.maxLife;
      const s = p.baseScale * t;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rx, p.ry, p.rz);
      this.dummy.scale.setScalar(Math.max(0.01, s));
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private updateBillboards(pool: BillboardingSlot[], dt: number, isFire: boolean): void {
    for (const b of pool) {
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        b.sprite.visible = false;
        continue;
      }

      const progress = 1 - b.life / b.maxLife;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.sprite.position.set(b.x, b.y, b.z);

      const scale = THREE.MathUtils.lerp(b.startScale, b.endScale, progress);
      b.sprite.scale.setScalar(scale);

      if (isFire) {
        // White-hot -> Bright Yellow -> Flame Orange -> Deep Red
        if (progress < 0.25) {
          b.mat.color.setHex(0xffffff).lerp(this.tmpColor.setHex(0xfff200), progress * 4);
        } else if (progress < 0.6) {
          b.mat.color.setHex(0xffb000).lerp(this.tmpColor.setHex(0xff6500), (progress - 0.25) / 0.35);
        } else {
          b.mat.color.setHex(0xff6500).lerp(this.tmpColor.setHex(0xd9230f), (progress - 0.6) / 0.4);
        }
        b.mat.opacity = Math.pow(1 - progress, 1.4);
      } else {
        // Smoke expands and fades gently
        const fadeIn = THREE.MathUtils.smoothstep(progress, 0, 0.14);
        const fadeOut = 1 - THREE.MathUtils.smoothstep(progress, 0.3, 1.0);
        b.mat.opacity = fadeIn * fadeOut * 0.72;
      }
    }
  }

  public update(dt: number): void {
    if (this.flashLightTimer > 0) {
      this.flashLightTimer = Math.max(0, this.flashLightTimer - dt);
      this.flashLight.intensity *= Math.exp(-16 * dt);
      if (this.flashLightTimer <= 0) {
        this.flashLight.intensity = 0;
      }
    }

    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      const radius = (0.8 + p * 8.2) * sw.scale;
      sw.mesh.scale.setScalar(radius);
      sw.mat.opacity = (1 - p) * 0.85;
    }

    this.updateBillboards(this.firePuffs, dt, true);
    this.updateBillboards(this.smokePuffs, dt, false);
    this.updatePool(this.sparks, this.sparkMesh, dt);
    this.updatePool(this.debris, this.debrisMesh, dt);
    this.updatePool(this.ribbons, this.ribbonMesh, dt);
  }

  public clear(): void {
    this.sparks.length = 0;
    this.debris.length = 0;
    this.ribbons.length = 0;
    this.initPool(this.sparks, this.sparkMesh, SPARK_POOL_SIZE);
    this.initPool(this.debris, this.debrisMesh, DEBRIS_POOL_SIZE);
    this.initPool(this.ribbons, this.ribbonMesh, RIBBON_POOL_SIZE);

    for (const f of this.firePuffs) {
      f.active = false;
      f.sprite.visible = false;
    }
    for (const sm of this.smokePuffs) {
      sm.active = false;
      sm.sprite.visible = false;
    }
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
    this.flashLight.intensity = 0;
    this.flashLightTimer = 0;
  }

  public dispose(): void {
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.debrisMesh.geometry.dispose();
    (this.debrisMesh.material as THREE.Material).dispose();
    this.ribbonMesh.geometry.dispose();
    (this.ribbonMesh.material as THREE.Material).dispose();

    this.fireTex.dispose();
    this.smokeTex.dispose();
    this.shockwaveGeo.dispose();

    for (const f of this.firePuffs) f.mat.dispose();
    for (const sm of this.smokePuffs) sm.mat.dispose();
    for (const sw of this.shockwaves) sw.mat.dispose();
  }
}

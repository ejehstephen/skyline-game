import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import fighterGlbUrl from '../assets/friendly_fighter_textured.glb?url';

const BOUND_X = 8;
const BOUND_Y_MIN = -3.5;
const BOUND_Y_MAX = 4.5;
const MOVE_SPEED_X = 16.5;
const MOVE_SPEED_Y = 12.5;
const TARGET_JET_SPAN = 5.4;

export class PlayerJet {
  public readonly group = new THREE.Group();
  public readonly hitRadius = 1.05;

  private readonly modelRoot = new THREE.Group();
  private readonly bodyMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly originalEmissives: THREE.Color[] = [];
  private readonly plumes: THREE.Mesh[] = [];
  private readonly plumeMats: THREE.ShaderMaterial[] = [];
  private readonly nozzleRings: THREE.Mesh[] = [];
  private readonly muzzleFlashes: THREE.Mesh[] = [];
  private readonly tmpLocalPt = new THREE.Vector3();
  private muzzleFlashTimer = 0;
  private hitFlashTimer = 0;

  private velX = 0;
  private velY = 0;
  private pulseTime = 0;
  private targetThrottle = 0.45;
  private currentThrottle = 0.45;

  constructor(scene: THREE.Scene) {
    this.group.add(this.modelRoot);
    this.loadFighterGlb();
    this.buildAfterburners();
    this.group.position.set(0, 0, 0);
    scene.add(this.group);
  }

  private createPlumeShaderMaterial(phaseOffset: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: phaseOffset },
        uThrottle: { value: 0.45 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uThrottle;

        void main() {
          vUv = uv;
          vec3 pos = position;
          float tip = 1.0 - uv.y;
          float flutter = sin(uTime * 48.0 + uv.y * 14.0) * 0.035 * tip * (0.4 + uThrottle);
          pos.x += flutter;
          pos.y += cos(uTime * 41.0 + uv.y * 12.0) * 0.035 * tip * (0.4 + uThrottle);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uThrottle;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          float along = 1.0 - vUv.y;

          float flow1 = noise(vec2(vUv.x * 10.0, along * 7.0 - uTime * (16.0 + uThrottle * 12.0)));
          float flow2 = noise(vec2(vUv.x * 20.0 + 3.1, along * 14.0 - uTime * (24.0 + uThrottle * 14.0)));
          float streak = flow1 * 0.65 + flow2 * 0.35;

          float machFreq = 16.0 + uThrottle * 8.0;
          float machWave = pow(max(0.0, sin(along * machFreq - uTime * 4.0)), 4.0);
          float machMask = smoothstep(0.02, 0.25, along) * (1.0 - smoothstep(0.35, 0.88, along));
          float shock = machWave * machMask * (0.35 + uThrottle * 0.85);

          // Core (#F0FDFF) -> glowing white-cyan (#5CEBFF) -> electric blue (#0099FF)
          vec3 whiteHot = vec3(0.941, 0.992, 1.0);
          vec3 brightCyan = vec3(0.361, 0.922, 1.0);
          vec3 electricBlue = vec3(0.0, 0.6, 1.0);

          vec3 col = mix(whiteHot, brightCyan, smoothstep(0.04, 0.42, along));
          col = mix(col, electricBlue, smoothstep(0.45, 0.96, along));
          col += whiteHot * shock * 0.72;

          float nozzleFade = smoothstep(0.0, 0.06, along);
          float tailFade = 1.0 - smoothstep(0.28, 1.0, along + (streak - 0.5) * 0.24);
          float alpha = nozzleFade * tailFade * (0.52 + 0.48 * uThrottle) * (0.65 + 0.55 * streak + shock * 0.4);

          gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        }
      `,
    });
  }

  private loadFighterGlb(): void {
    const loader = new GLTFLoader();
    loader.load(fighterGlbUrl, (gltf) => {
      const model = gltf.scene;

      // Center & normalize scale to match gameplay bounds
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = TARGET_JET_SPAN / maxDim;

      model.position.sub(center);
      model.scale.setScalar(scale);

      // GLB already faces -Z forward
      this.modelRoot.rotation.y = 0;
      this.modelRoot.add(model);

      // Calibrate GLB vertex colors to exact palette:
      // - Primary Hull: #DCE3EA -> #E8EDF2 (shadow tone #8E9AA8)
      // - Secondary Armor / Flaps / Shrouds / Decals: #222831 -> #2C333E
      // - Accent Cyan: #1EB8FF -> #38D4FF
      // - Cockpit Canopy Obsidian: #141A24
      const hullLight = new THREE.Color(0xe8edf2);
      const hullBase = new THREE.Color(0xdce3ea);
      const hullShadow = new THREE.Color(0x8e9aa8);
      const armorDark = new THREE.Color(0x222831);
      const armorLight = new THREE.Color(0x2c333e);
      const cyanDeep = new THREE.Color(0x1eb8ff);
      const cyanBright = new THREE.Color(0x38d4ff);
      const canopyObsidian = new THREE.Color(0x141a24);
      const outCol = new THREE.Color();

      model.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;

        const colorAttr = obj.geometry.getAttribute('color');
        const posAttr = obj.geometry.getAttribute('position');
        if (colorAttr instanceof THREE.BufferAttribute) {
          // BufferAttribute.getX/setXYZ automatically handle normalization when colorAttr.normalized is true.
          const unnormScale = colorAttr.normalized
            ? 1
            : colorAttr.array instanceof Uint8Array
            ? 255
            : colorAttr.array instanceof Uint16Array
            ? 65535
            : 1;

          for (let i = 0; i < colorAttr.count; i++) {
            const r = colorAttr.getX(i) / unnormScale;
            const g = colorAttr.getY(i) / unnormScale;
            const b = colorAttr.getZ(i) / unnormScale;

            // Sample local position (normalized to jet hull space) for fin/wingtip accents
            const px = posAttr ? (posAttr.getX(i) - center.x) * scale : 0;
            const py = posAttr ? (posAttr.getY(i) - center.y) * scale : 0;
            const pz = posAttr ? (posAttr.getZ(i) - center.z) * scale : 0;

            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const trueCyan = b - r > 0.24 && g - r > 0.12 && lum > 0.22;

            const isFinTipCap = py > 0.68 && Math.abs(px) > 0.85;
            const isWingOuterCyan =
              Math.abs(px) > 1.95 && py > -0.32 && py < 0.05 && pz > 0.45 && pz < 1.05;
            const isCanopyZone =
              Math.abs(px) < 0.36 && py > 0.05 && pz > -1.3 && pz < 0.15;
            const isExhaustShroud =
              Math.abs(px) > 0.26 && Math.abs(px) < 0.78 && pz > 1.15 && pz < 1.55;

            if (isExhaustShroud) {
              outCol.copy(armorDark);
            } else if (isFinTipCap || isWingOuterCyan || trueCyan) {
              const t = THREE.MathUtils.clamp((lum - 0.25) / 0.55, 0, 1);
              outCol.copy(cyanDeep).lerp(cyanBright, t);
            } else if (isCanopyZone && lum < 0.36) {
              outCol.copy(canopyObsidian);
            } else if (lum < 0.34) {
              // Dark charcoal / gunmetal control surfaces, shrouds, panels & flaps
              const t = THREE.MathUtils.clamp(lum / 0.34, 0, 1);
              outCol.copy(armorDark).lerp(armorLight, t);
            } else if (lum < 0.56) {
              // Cool bevel shadow tone (#8E9AA8 -> #DCE3EA)
              const t = THREE.MathUtils.clamp((lum - 0.34) / 0.22, 0, 1);
              outCol.copy(hullShadow).lerp(hullBase, t);
            } else {
              // Matte off-white / cool light gray primary hull (#DCE3EA -> #E8EDF2)
              const t = THREE.MathUtils.clamp((lum - 0.56) / 0.35, 0, 1);
              outCol.copy(hullBase).lerp(hullLight, t);
            }

            colorAttr.setXYZ(
              i,
              outCol.r * unnormScale,
              outCol.g * unnormScale,
              outCol.b * unnormScale
            );
          }
          colorAttr.needsUpdate = true;
        }

        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat instanceof THREE.MeshStandardMaterial) {
            mat.color.setHex(0xffffff);
            mat.roughness = 0.44;
            mat.metalness = 0.24;
            mat.needsUpdate = true;
            this.bodyMaterials.push(mat);
            this.originalEmissives.push(mat.emissive.clone());
          }
        }
      });
    });
  }

  private buildAfterburners(): void {
    // Anchor right at the measured GLB nozzle collars (z ≈ 1.38) so the
    // roaring exhaust plumes completely envelop the baked-in model exhaust stubs.
    const nozzles: [number, number, number][] = [
      [-0.51, -0.35, 1.36],
      [0.51, -0.33, 1.36],
    ];

    const shroudMat = new THREE.MeshStandardMaterial({
      color: 0x222831,
      roughness: 0.36,
      metalness: 0.65,
      flatShading: true,
    });
    const innerCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf0fdff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    for (let i = 0; i < nozzles.length; i++) {
      const [nx, ny, nz] = nozzles[i];

      // Dark charcoal/gunmetal nozzle shroud collar covering the stub base
      const shroudGeo = new THREE.CylinderGeometry(0.28, 0.32, 0.55, 14);
      shroudGeo.rotateX(Math.PI / 2);
      const shroud = new THREE.Mesh(shroudGeo, shroudMat);
      shroud.position.set(nx, ny, nz + 0.08);
      this.group.add(shroud);

      // Wide glowing inner nozzle throat disc/ring (#5CEBFF) tucked inside the collar
      const ringGeo = new THREE.CircleGeometry(0.27, 16);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x5cebff,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(nx, ny, nz + 0.36);
      this.nozzleRings.push(ring);
      this.group.add(ring);

      // Wide shader-driven outer afterburner plume engulfing the entire stub (z=1.36..3.9+)
      const plumeGeo = new THREE.CylinderGeometry(0.31, 0.06, 2.75, 18, 12, true);
      plumeGeo.rotateX(Math.PI / 2);
      plumeGeo.translate(0, 0, 1.375);
      const plumeMat = this.createPlumeShaderMaterial((i === 0 ? -1 : 1) * 1.7);
      const plume = new THREE.Mesh(plumeGeo, plumeMat);
      plume.position.set(nx, ny, nz + 0.25);

      // Solid-glowing white-cyan inner core cone nested inside to mask the stub silhouette
      const coreGeo = new THREE.ConeGeometry(0.25, 2.05, 14, 1, false);
      coreGeo.rotateX(Math.PI / 2);
      coreGeo.translate(0, 0, 1.025);
      const core = new THREE.Mesh(coreGeo, innerCoreMat);
      plume.add(core);

      this.plumes.push(plume);
      this.plumeMats.push(plumeMat);
      this.group.add(plume);
    }

    // Rectangular wingtip navigation/energy lights (#5CEBFF outer / #F0FDFF core)
    const navOuterGeo = new THREE.BoxGeometry(0.16, 0.05, 0.34);
    const navOuterMat = new THREE.MeshBasicMaterial({
      color: 0x5cebff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const navCoreGeo = new THREE.BoxGeometry(0.08, 0.03, 0.22);
    const navCoreMat = new THREE.MeshBasicMaterial({
      color: 0xf0fdff,
    });

    const wingTips: [number, number, number][] = [
      [-2.5, -0.17, 0.28],
      [2.5, -0.17, 0.28],
    ];
    for (const [wx, wy, wz] of wingTips) {
      const outer = new THREE.Mesh(navOuterGeo, navOuterMat);
      outer.position.set(wx, wy, wz);
      const core = new THREE.Mesh(navCoreGeo, navCoreMat);
      core.position.set(wx, wy, wz);
      this.group.add(outer, core);
    }

    // Directional muzzle flash spears anchored directly at underwing cannons
    const flashGeo = new THREE.ConeGeometry(0.18, 1.85, 8);
    flashGeo.rotateX(-Math.PI / 2);
    flashGeo.translate(0, 0, -0.925);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xd8fcff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const muzzles: [number, number, number][] = [
      [-1.29, -0.44, -0.66],
      [1.29, -0.44, -0.66],
    ];
    for (const [mx, my, mz] of muzzles) {
      const flash = new THREE.Mesh(flashGeo, flashMat);
      flash.position.set(mx, my, mz);
      this.muzzleFlashes.push(flash);
      this.group.add(flash);
    }
  }

  public setThrottle(throttle: number): void {
    this.targetThrottle = THREE.MathUtils.clamp(throttle, 0, 1);
  }

  public triggerMuzzleFlash(): void {
    this.muzzleFlashTimer = 0.045;
    for (const f of this.muzzleFlashes) {
      const mat = f.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.92;
      f.scale.set(1, 1, 0.85 + Math.random() * 0.45);
    }
  }

  public flashHit(): void {
    this.hitFlashTimer = 0.05;
    for (const mat of this.bodyMaterials) {
      mat.emissive.setHex(0xffffff);
    }
  }

  public reset(): void {
    this.group.visible = true;
    this.group.position.set(0, 0, 0);
    this.group.rotation.set(0, 0, 0);
    this.velX = 0;
    this.velY = 0;
    this.hitFlashTimer = 0;
    this.targetThrottle = 1.0;
    this.currentThrottle = 1.0;
    for (let i = 0; i < this.bodyMaterials.length; i++) {
      this.bodyMaterials[i].emissive.copy(this.originalEmissives[i]);
    }
  }

  public update(dt: number, inputX: number, inputY: number): void {
    this.pulseTime += dt;
    this.currentThrottle = THREE.MathUtils.lerp(
      this.currentThrottle,
      this.targetThrottle,
      1 - Math.exp(-8 * dt)
    );

    const targetVx = inputX * MOVE_SPEED_X;
    const targetVy = inputY * MOVE_SPEED_Y;
    const lerpFactor = 1 - Math.exp(-12 * dt);

    this.velX = THREE.MathUtils.lerp(this.velX, targetVx, lerpFactor);
    this.velY = THREE.MathUtils.lerp(this.velY, targetVy, lerpFactor);

    this.group.position.x = THREE.MathUtils.clamp(
      this.group.position.x + this.velX * dt,
      -BOUND_X,
      BOUND_X
    );
    this.group.position.y = THREE.MathUtils.clamp(
      this.group.position.y + this.velY * dt,
      BOUND_Y_MIN,
      BOUND_Y_MAX
    );

    const targetRoll = -this.velX * 0.042;
    const targetPitch = this.velY * 0.028;
    const rotLerp = 1 - Math.exp(-10 * dt);
    this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, targetRoll, rotLerp);
    this.group.rotation.x = THREE.MathUtils.lerp(this.group.rotation.x, targetPitch, rotLerp);

    // Speed-reactive shader plume scaling & flicker (keep base >= 0.92 so stubs stay covered)
    const flicker = Math.sin(this.pulseTime * 44) * 0.07 + Math.cos(this.pulseTime * 67) * 0.04;
    const lengthScale = 0.92 + this.currentThrottle * 0.95 + flicker;
    const radiusScale = 0.98 + this.currentThrottle * 0.22;

    for (let i = 0; i < this.plumes.length; i++) {
      this.plumes[i].scale.set(radiusScale, radiusScale, lengthScale);
      this.plumeMats[i].uniforms.uTime.value = this.pulseTime + i * 1.3;
      this.plumeMats[i].uniforms.uThrottle.value = this.currentThrottle;

      const ringMat = this.nozzleRings[i].material as THREE.MeshBasicMaterial;
      ringMat.opacity = 0.65 + this.currentThrottle * 0.35 + flicker * 0.4;
    }

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      const t = Math.max(0, this.muzzleFlashTimer / 0.045);
      for (const f of this.muzzleFlashes) {
        (f.material as THREE.MeshBasicMaterial).opacity = t * 0.92;
      }
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      if (this.hitFlashTimer <= 0) {
        for (let i = 0; i < this.bodyMaterials.length; i++) {
          this.bodyMaterials[i].emissive.copy(this.originalEmissives[i]);
        }
      }
    }
  }

  public containsProjectile(worldX: number, worldY: number, worldZ: number, radius: number): boolean {
    this.tmpLocalPt.set(worldX, worldY, worldZ);
    this.group.worldToLocal(this.tmpLocalPt);
    const lx = Math.abs(this.tmpLocalPt.x);
    const ly = this.tmpLocalPt.y;
    const lz = this.tmpLocalPt.z;

    // 1. Tight fuselage + nose + rear engine body check
    const hitFuselage =
      lx <= 0.58 + radius &&
      Math.abs(ly + 0.04) <= 0.38 + radius &&
      lz >= -2.35 - radius &&
      lz <= 1.35 + radius;

    // 2. Tight swept main wing check
    const hitWing =
      lx <= 2.28 + radius &&
      Math.abs(ly + 0.12) <= 0.22 + radius &&
      lz >= -0.35 - radius &&
      lz <= 1.15 + radius;

    return hitFuselage || hitWing;
  }

  public getThrottle(): number {
    return this.currentThrottle;
  }

  public getMuzzlePositions(): [THREE.Vector3, THREE.Vector3] {
    const left = new THREE.Vector3(-1.29, -0.44, -0.66);
    const right = new THREE.Vector3(1.29, -0.44, -0.66);
    this.group.localToWorld(left);
    this.group.localToWorld(right);
    return [left, right];
  }

  public getExhaustPositions(): [THREE.Vector3, THREE.Vector3] {
    const left = new THREE.Vector3(-0.51, -0.35, 2.75);
    const right = new THREE.Vector3(0.51, -0.33, 2.75);
    this.group.localToWorld(left);
    this.group.localToWorld(right);
    return [left, right];
  }
}

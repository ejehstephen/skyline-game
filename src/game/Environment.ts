import * as THREE from 'three';
import { LEVEL_1_VALLEY } from './environments/level1Valley';
import type { EnvironmentConfig } from './environments/types';

const CHUNK_WIDTH = 280;
const CHUNK_LENGTH = 70;
const CHUNK_COUNT = 5;
const TOTAL_LENGTH = CHUNK_COUNT * CHUNK_LENGTH;
const SCROLL_SPEED = 42;

export class Environment {
  public readonly group = new THREE.Group();
  private readonly scene: THREE.Scene;

  private config: EnvironmentConfig = LEVEL_1_VALLEY;
  private readonly chunks: THREE.Group[] = [];
  private readonly terrainGeoList: THREE.BufferGeometry[] = [];
  private terrainMat: THREE.ShaderMaterial | null = null;

  private skyMesh: THREE.Mesh | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;

  private waterMesh: THREE.Mesh | null = null;
  private waterMat: THREE.ShaderMaterial | null = null;

  private treeGeo: THREE.BufferGeometry | null = null;
  private treeMat: THREE.MeshStandardMaterial | null = null;
  private readonly treeInstances: THREE.InstancedMesh[] = [];

  private houseWallGeo: THREE.BufferGeometry | null = null;
  private houseRoofGeo: THREE.BufferGeometry | null = null;
  private houseWallMat: THREE.MeshStandardMaterial | null = null;
  private houseRoofMat: THREE.MeshStandardMaterial | null = null;
  private readonly houseInstances: THREE.InstancedMesh[] = [];

  private cloudGroup: THREE.Group | null = null;
  private cloudTex: THREE.CanvasTexture | null = null;
  private cloudMat: THREE.SpriteMaterial | null = null;

  private readonly mistPlanes: THREE.Mesh[] = [];
  private mistMat: THREE.MeshBasicMaterial | null = null;

  private dustPoints: THREE.Points | null = null;
  private dustGeo: THREE.BufferGeometry | null = null;
  private dustMat: THREE.PointsMaterial | null = null;

  private snowPoints: THREE.Points | null = null;
  private snowGeo: THREE.BufferGeometry | null = null;
  private snowMat: THREE.PointsMaterial | null = null;

  private time = 0;

  constructor(scene: THREE.Scene, initialConfig: EnvironmentConfig = LEVEL_1_VALLEY) {
    this.scene = scene;
    scene.add(this.group);
    this.loadLevel(initialConfig);
  }

  public getConfig(): EnvironmentConfig {
    return this.config;
  }

  public loadLevel(config: EnvironmentConfig): void {
    this.clearLevel();
    this.config = config;

    // Atmospheric distance haze
    this.scene.fog = new THREE.FogExp2(config.fog.color, config.fog.density);

    // Lighting for aircraft & instanced forests
    const hemiLight = new THREE.HemisphereLight(
      config.lighting.hemiSkyColor,
      config.lighting.hemiGroundColor,
      config.lighting.hemiIntensity
    );
    this.group.add(hemiLight);

    const sunDir = new THREE.Vector3(...config.sky.sunDirection).normalize();
    const sunLight = new THREE.DirectionalLight(
      config.lighting.sunColor,
      config.lighting.sunIntensity
    );
    sunLight.position.copy(sunDir).multiplyScalar(110);
    this.group.add(sunLight);

    const rimLight = new THREE.DirectionalLight(
      config.lighting.rimColor,
      config.lighting.rimIntensity
    );
    rimLight.position.set(-45, 24, 35);
    this.group.add(rimLight);

    this.buildSky(config, sunDir);
    this.terrainMat =
      config.terrainStyle === 'desert'
        ? this.createDesertTerrainMaterial(config, sunDir)
        : config.terrainStyle === 'snow'
        ? this.createSnowTerrainMaterial(config, sunDir)
        : this.createRealisticTerrainMaterial(config, sunDir);

    if (config.trees.enabled) {
      this.treeGeo = this.createCanopyGeometry();
      this.treeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.0,
        flatShading: false,
      });

      // Tiny alpine village cottages with limestone walls (#E8F0EB) & terracotta roofs (#A13F21)
      this.houseWallGeo = new THREE.BoxGeometry(1.1, 0.72, 1.35);
      this.houseWallGeo.translate(0, 0.36, 0);
      this.houseRoofGeo = new THREE.ConeGeometry(0.95, 0.62, 4);
      this.houseRoofGeo.rotateY(Math.PI / 4);
      this.houseRoofGeo.translate(0, 1.0, 0);
      this.houseWallMat = new THREE.MeshStandardMaterial({
        color: 0xe8f0eb,
        roughness: 0.85,
        metalness: 0.02,
      });
      this.houseRoofMat = new THREE.MeshStandardMaterial({
        color: 0xa13f21,
        roughness: 0.78,
        metalness: 0.04,
      });
    }

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const zOffset = -i * CHUNK_LENGTH;
      const chunkGroup = new THREE.Group();
      chunkGroup.position.set(0, 0, zOffset);

      const geo = this.buildTerrainChunkGeometry(zOffset);
      this.terrainGeoList.push(geo);
      const terrainMesh = new THREE.Mesh(geo, this.terrainMat);
      chunkGroup.add(terrainMesh);

      if (config.trees.enabled && this.treeGeo && this.treeMat) {
        const trees = this.buildChunkTrees(zOffset, config);
        this.treeInstances.push(trees);
        chunkGroup.add(trees);

        if (
          config.village &&
          this.houseWallGeo &&
          this.houseRoofGeo &&
          this.houseWallMat &&
          this.houseRoofMat
        ) {
          const [walls, roofs] = this.buildChunkVillage(zOffset, config);
          this.houseInstances.push(walls, roofs);
          chunkGroup.add(walls, roofs);
        }
      }

      this.chunks.push(chunkGroup);
      this.group.add(chunkGroup);
    }

    if (config.water.enabled) {
      this.buildWater(config, sunDir);
    }

    if (config.clouds.enabled) {
      this.buildClouds(config);
    }

    if (config.dust?.enabled) {
      this.buildDustParticles(config);
    }

    if (config.snow?.enabled) {
      this.buildSnowParticles(config);
    }

    // Soft valley mist / desert heat-haze / icy mist wisps
    const mistGeo = new THREE.PlaneGeometry(64, 30);
    mistGeo.rotateX(-Math.PI / 2);
    this.mistMat = new THREE.MeshBasicMaterial({
      color:
        config.terrainStyle === 'desert'
          ? 0xe6be91
          : config.terrainStyle === 'snow'
          ? 0xdceeff
          : 0xeaf4ff,
      transparent: true,
      opacity: config.terrainStyle === 'desert' ? 0.095 : 0.08,
      depthWrite: false,
    });
    for (let i = 0; i < 6; i++) {
      const mist = new THREE.Mesh(mistGeo, this.mistMat);
      const side = i % 2 === 0 ? -1 : 1;
      mist.position.set(side * (26 + (i % 3) * 10), -5.0, -i * 55 - 20);
      this.mistPlanes.push(mist);
      this.group.add(mist);
    }
  }

  private buildSky(config: EnvironmentConfig, sunDir: THREE.Vector3): void {
    const skyGeo = new THREE.SphereGeometry(420, 40, 28);
    const zenith = new THREE.Color(config.sky.zenithColor);
    const mid = new THREE.Color(config.sky.midColor);
    const horizon = new THREE.Color(config.sky.horizonColor);
    const sunCol = new THREE.Color(config.sky.sunColor);

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: zenith },
        uMid: { value: mid },
        uHorizon: { value: horizon },
        uSunCol: { value: sunCol },
        uSunDir: { value: sunDir },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 worldPos = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunCol;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.22, h));
          col = mix(col, uZenith, smoothstep(0.18, 0.72, h));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunCol * pow(sunDot, 10.0) * 0.24;
          col += uSunCol * pow(sunDot, 180.0) * 0.95;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.group.add(this.skyMesh);
  }

  private createRealisticTerrainMaterial(
    config: EnvironmentConfig,
    sunDir: THREE.Vector3
  ): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: sunDir },
        uSunCol: { value: new THREE.Color(config.lighting.sunColor) },
        uHemiSky: { value: new THREE.Color(config.lighting.hemiSkyColor) },
        uFogColor: { value: new THREE.Color(config.fog.color) },
        uFogDensity: { value: config.fog.density },
        uWaterLevel: { value: config.water.level },
        uScrollZ: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vNormal;
        varying float vViewDepth;

        void main() {
          vLocalPos = position;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          vec4 mvPos = viewMatrix * wp;
          vViewDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uSunCol;
        uniform vec3 uHemiSky;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uWaterLevel;
        uniform float uScrollZ;

        varying vec3 vWorldPos;
        varying vec3 vLocalPos;
        varying vec3 vNormal;
        varying float vViewDepth;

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

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          // Use scrolled-invariant world coordinates for surface detail
          vec2 uvDetail = vec2(vWorldPos.x, vWorldPos.z - uScrollZ);
          float nMacro = fbm(uvDetail * 0.08);
          float nMicro = fbm(uvDetail * 0.55);
          float nFine  = noise(uvDetail * 2.4);

          // Perturb normal slightly for pixel-level rock crevices & grass roughness
          vec3 n = normalize(vNormal + vec3((nMicro - 0.5) * 0.28, 0.0, (nFine - 0.5) * 0.22));
          float slope = 1.0 - clamp(n.y, 0.0, 1.0);
          float y = vWorldPos.y;

          // Alpine Valley palette (Meadow / Secondary Forest / Limestone / Neutral)
          vec3 meadowLight = vec3(0.557, 0.722, 0.329); // #8EB854 Meadow-70
          vec3 meadowDeep  = vec3(0.267, 0.412, 0.031); // #446908 Meadow-40
          vec3 forestFloor = vec3(0.118, 0.318, 0.133); // #1E5122 Secondary-30
          vec3 pebbleBank  = vec3(0.863, 0.894, 0.875); // #DCE4DF Neutral-90
          vec3 rockDark    = vec3(0.345, 0.376, 0.361); // #58605C Neutral-40
          vec3 rockLight   = vec3(0.753, 0.784, 0.769); // #C0C8C4 Neutral-80
          vec3 snowCol     = vec3(0.953, 0.984, 0.965); // #F3FBF6

          // Meadow & forest variation
          vec3 grass = mix(meadowDeep, meadowLight, clamp(nMacro * 1.15 + (nMicro - 0.5) * 0.3, 0.0, 1.0));
          grass *= (0.86 + nFine * 0.26);

          float forestMask = smoothstep(-8.8, 2.0, y) * (0.45 + 0.55 * nMacro);
          vec3 baseCol = mix(grass, forestFloor, forestMask * 0.85);

          // Pebble/sand riverbanks
          float bankMask = 1.0 - smoothstep(uWaterLevel - 0.1, uWaterLevel + 0.85, y);
          baseCol = mix(baseCol, pebbleBank * (0.85 + nFine * 0.25), bankMask * 0.9);

          // Limestone rock strata on steep cliffs & high peaks
          float strata = sin(y * 2.2 + nMicro * 4.0) * 0.5 + 0.5;
          vec3 rock = mix(rockDark, rockLight, clamp(strata * 0.6 + nMicro * 0.5, 0.0, 1.0));
          rock *= (0.82 + nFine * 0.32);

          float rockMask = max(
            smoothstep(0.14, 0.34, slope + (nMacro - 0.5) * 0.12),
            smoothstep(4.5, 16.0, y + (nMacro - 0.5) * 4.0)
          );
          baseCol = mix(baseCol, rock, rockMask);

          // Snow in high alpine gullies & peaks
          float snowMask = smoothstep(16.0, 26.0, y + (nMacro - 0.5) * 5.0) * smoothstep(0.45, 0.15, slope);
          baseCol = mix(baseCol, snowCol, snowMask);

        // Subtle ambient occlusion in deep gullies & crisp directional sun contrast
          float ao = smoothstep(-12.0, -4.0, y) * 0.22 + 0.78;
          float ndotl = max(dot(n, normalize(uSunDir)), 0.0);
          float backLight = max(dot(n, normalize(vec3(-uSunDir.x, 0.35, -uSunDir.z))), 0.0);
          vec3 diffuse = baseCol * ao * (
            uSunCol * ndotl * 1.18 +
            uHemiSky * (0.40 + backLight * 0.14) +
            vec3(0.06, 0.09, 0.06)
          );

          // Alpine aerial perspective haze (soft sky-blue separation on distant peaks)
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vViewDepth * vViewDepth);
          vec3 aerialCol = mix(uFogColor, vec3(0.45, 0.68, 0.92), smoothstep(0.0, 28.0, y) * 0.45);
          vec3 finalCol = mix(diffuse, aerialCol, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });
  }

  private riverCenterX(worldZ: number): number {
    const p = (worldZ / TOTAL_LENGTH) * Math.PI * 2;
    return Math.sin(p * 2.0) * 10.5 + Math.cos(p * 3.0) * 5.0;
  }

  private createDesertTerrainMaterial(
    config: EnvironmentConfig,
    sunDir: THREE.Vector3
  ): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: sunDir },
        uSunCol: { value: new THREE.Color(config.lighting.sunColor) },
        uHemiSky: { value: new THREE.Color(config.lighting.hemiSkyColor) },
        uFogColor: { value: new THREE.Color(config.fog.color) },
        uFogDensity: { value: config.fog.density },
        uScrollZ: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vViewDepth;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          vec4 mvPos = viewMatrix * wp;
          vViewDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uSunCol;
        uniform vec3 uHemiSky;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uScrollZ;

        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vViewDepth;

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

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.04;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 uvDetail = vec2(vWorldPos.x, vWorldPos.z - uScrollZ);
          float nMacro = fbm(uvDetail * 0.065);
          float nMicro = fbm(uvDetail * 0.48);
          float nFine  = noise(uvDetail * 2.2);

          // Wind-rippled desert sand normal perturbation
          float duneRipple = sin(uvDetail.x * 0.9 + uvDetail.y * 0.4 + nMacro * 3.0) * 0.08;
          vec3 n = normalize(vNormal + vec3((nMicro - 0.5) * 0.34 + duneRipple, 0.0, (nFine - 0.5) * 0.24));
          float slope = 1.0 - clamp(n.y, 0.0, 1.0);
          float y = vWorldPos.y;

          // IMG_4559.PNG desert canyon & mesa palette (with lavender-grey shale band)
          vec3 dryBed      = vec3(0.74, 0.62, 0.46); // sandy dry arroyo
          vec3 sandGold    = vec3(0.79, 0.56, 0.34); // sunlit golden sand
          vec3 sandOchre   = vec3(0.58, 0.37, 0.21); // deep desert floor
          vec3 terracotta  = vec3(0.72, 0.32, 0.16); // red-rock canyon wall
          vec3 burntRust   = vec3(0.38, 0.15, 0.08); // deep iron-oxide crevices
          vec3 shaleGrey   = vec3(0.62, 0.57, 0.56); // pale lavender-grey canyon band
          vec3 capBuff     = vec3(0.84, 0.67, 0.47); // sunlit sandstone caprock
          vec3 scrubOlive  = vec3(0.30, 0.31, 0.16); // sparse plateau scrub

          // Base dunes & floor
          vec3 floorCol = mix(sandOchre, sandGold, clamp(nMacro * 1.15 + duneRipple * 2.0, 0.0, 1.0));
          floorCol *= (0.82 + nFine * 0.28);

          // Winding dry riverbed arroyo floor
          float arroyoMask = 1.0 - smoothstep(-10.8, -8.8, y);
          floorCol = mix(floorCol, dryBed * (0.88 + nFine * 0.22), arroyoMask * 0.82);

          // Multi-band sedimentary sandstone strata + vertical erosion streaks
          float erosion = noise(vec2(uvDetail.x * 1.6, uvDetail.y * 0.35));
          float strataWave = sin(y * 2.1 + nMicro * 2.4 + erosion * 0.6) * 0.5 + 0.5;
          float shaleBand = smoothstep(0.72, 0.92, sin(y * 0.68 + nMacro * 1.2 + 0.8));
          vec3 cliffCol = mix(burntRust, terracotta, strataWave);
          cliffCol = mix(cliffCol, shaleGrey, shaleBand * 0.78);
          cliffCol *= (0.76 + erosion * 0.24 + nFine * 0.22);

          // Cliffs on steep slopes & elevated mesa flanks
          float cliffMask = max(
            smoothstep(0.09, 0.26, slope + (nMacro - 0.5) * 0.1),
            smoothstep(-3.4, 4.0, y) * smoothstep(0.07, 0.22, slope)
          );
          vec3 baseCol = mix(floorCol, cliffCol, cliffMask);

          // Flat mesa tops: warm caprock sandstone with sparse arid scrub
          float mesaTopMask = smoothstep(6.2, 12.8, y) * smoothstep(0.28, 0.08, slope);
          vec3 topCol = mix(capBuff, scrubOlive, smoothstep(0.46, 0.76, nMacro) * 0.65);
          baseCol = mix(baseCol, topCol, mesaTopMask * 0.88);

          // Hot low-angle golden directional sun + crisp rim lighting + deep canyon AO
          float ao = smoothstep(-12.5, -1.5, y) * 0.34 + 0.66;
          float ndotl = max(dot(n, normalize(uSunDir)), 0.0);
          float rim = pow(1.0 - max(dot(n, vec3(0.0, 1.0, 0.0)), 0.0), 2.5) * 0.18;
          vec3 diffuse = baseCol * ao * (
            uSunCol * ndotl * 1.42 +
            uHemiSky * (0.32 + rim) +
            vec3(0.10, 0.05, 0.025)
          );

          // Warm golden dust aerial haze
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vViewDepth * vViewDepth);
          vec3 finalCol = mix(diffuse, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });
  }

  private createSnowTerrainMaterial(
    config: EnvironmentConfig,
    sunDir: THREE.Vector3
  ): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: sunDir },
        uSunCol: { value: new THREE.Color(config.lighting.sunColor) },
        uHemiSky: { value: new THREE.Color(config.lighting.hemiSkyColor) },
        uFogColor: { value: new THREE.Color(config.fog.color) },
        uFogDensity: { value: config.fog.density },
        uScrollZ: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vViewDepth;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          vec4 mvPos = viewMatrix * wp;
          vViewDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uSunCol;
        uniform vec3 uHemiSky;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uScrollZ;

        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vViewDepth;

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

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.05;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 uvDetail = vec2(vWorldPos.x, vWorldPos.z - uScrollZ);
          float nMacro = fbm(uvDetail * 0.075);
          float nMicro = fbm(uvDetail * 0.52);
          float nFine  = noise(uvDetail * 2.5);

          vec3 n = normalize(vNormal + vec3((nMicro - 0.5) * 0.34, 0.0, (nFine - 0.5) * 0.28));
          float slope = 1.0 - clamp(n.y, 0.0, 1.0);
          float y = vWorldPos.y;

          // IMG_4560.PNG crisp glacial mountain palette
          vec3 slateDark   = vec3(0.14, 0.19, 0.26); // #243042 dark granite cliffs
          vec3 slateMid    = vec3(0.28, 0.34, 0.42); // #47576B rocky ridge faces
          vec3 snowShade   = vec3(0.54, 0.69, 0.85); // cold icy blue snow shadow
          vec3 snowBright  = vec3(0.95, 0.98, 1.0);  // crisp sunlit snowfield
          vec3 glacierIce  = vec3(0.62, 0.84, 0.96); // frozen valley ice

          // Snow clings to gentler slopes & high ridges, exposes dark granite on steep faces
          float snowMask = smoothstep(0.46, 0.18, slope + (nMacro - 0.5) * 0.16);
          snowMask = max(snowMask, smoothstep(10.0, 22.0, y) * smoothstep(0.62, 0.25, slope));

          vec3 rockCol = mix(slateDark, slateMid, clamp(nMicro * 1.1 + nFine * 0.25, 0.0, 1.0));
          vec3 snowCol = mix(snowShade, snowBright, clamp(0.45 + nMicro * 0.5 + (nFine - 0.5) * 0.15, 0.0, 1.0));
          vec3 baseCol = mix(rockCol, snowCol, snowMask);

          // Frozen glacial ice floor in the deep gorge
          float iceMask = 1.0 - smoothstep(-10.4, -8.2, y);
          baseCol = mix(baseCol, glacierIce * (0.85 + nFine * 0.22), iceMask * 0.72);

          // Crisp cold directional lighting + subtle snow sparkle
          float ao = smoothstep(-12.5, 0.0, y) * 0.32 + 0.68;
          float ndotl = max(dot(n, normalize(uSunDir)), 0.0);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
          float sparkle = pow(max(dot(n, halfVec), 0.0), 64.0) * snowMask * 0.28 * step(0.72, nFine);

          vec3 diffuse = baseCol * ao * (
            uSunCol * ndotl * 1.25 +
            uHemiSky * 0.44 +
            vec3(0.05, 0.08, 0.12)
          ) + vec3(sparkle);

          // Cold blue-white aerial perspective
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vViewDepth * vViewDepth);
          vec3 finalCol = mix(diffuse, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });
  }

  private sampleHeight(x: number, worldZ: number): number {
    if (this.config.terrainStyle === 'desert') {
      return this.sampleDesertHeight(x, worldZ);
    }
    if (this.config.terrainStyle === 'snow') {
      return this.sampleSnowHeight(x, worldZ);
    }
    const p = (worldZ / TOTAL_LENGTH) * Math.PI * 2;
    const riverX = this.riverCenterX(worldZ);
    const distToRiver = Math.abs(x - riverX);

    // Winding river channel
    const riverHalfWidth = 5.6;
    const bankMask = THREE.MathUtils.smoothstep(distToRiver, riverHalfWidth * 0.5, riverHalfWidth + 7.5);
    const riverBed = -11.6;
    const valleyFloor = -9.4;

    const meadowUndulation =
      Math.sin(x * 0.07 + p * 2.0) * 0.65 +
      Math.cos(x * 0.15 - p * 3.0) * 0.4;

    const baseValley = THREE.MathUtils.lerp(riverBed, valleyFloor + meadowUndulation, bankMask);

    // Towering alpine mountain ranges on both sides (matching IMG_4558.PNG scale)
    const absX = Math.abs(x);
    const ridgeMask = THREE.MathUtils.smoothstep(absX, 17, 62);
    const highPeakMask = THREE.MathUtils.smoothstep(absX, 38, 110);

    const r1 = 1.0 - Math.abs(Math.sin(x * 0.048 + p * 2.0));
    const r2 = 1.0 - Math.abs(Math.cos(x * 0.095 - p * 4.0));
    const r3 = Math.sin(x * 0.21 + p * 7.0) * 0.5 + 0.5;
    const mountain = (r1 * r1 * 26.0 + r2 * 12.0 + r3 * 3.4) * ridgeMask;
    const distantPeaks =
      (1.0 - Math.abs(Math.sin(x * 0.036 - p * 3.0))) * 22.0 * highPeakMask;

    return baseValley + mountain + distantPeaks;
  }

  private sampleDesertHeight(x: number, worldZ: number): number {
    const p = (worldZ / TOTAL_LENGTH) * Math.PI * 2;
    const arroyoX = Math.sin(p * 2.0 + 0.4) * 14.0 + Math.cos(p * 3.0) * 6.0;
    const distToArroyo = Math.abs(x - arroyoX);

    // Winding dry canyon riverbed cutting through flat desert floor
    const bedMask = THREE.MathUtils.smoothstep(distToArroyo, 2.8, 12.5);
    const arroyoFloor = -11.2;
    const desertFloor = -9.2;

    // Wind-carved dunes across open basin
    const dunes =
      Math.sin(x * 0.09 + p * 3.0) * 0.85 +
      Math.cos(x * 0.17 - p * 2.0) * 0.55;
    const base = THREE.MathUtils.lerp(arroyoFloor, desertFloor + dunes, bedMask);

    // Dramatic flat-topped mesas, stepped canyon plateaus & erosion gullies
    const absX = Math.abs(x);
    const canyonMask = THREE.MathUtils.smoothstep(absX, 17, 50);
    const farMesaMask = THREE.MathUtils.smoothstep(absX, 40, 90);

    const rawMesa =
      (Math.sin(x * 0.055 + p * 2.0) * 0.5 + 0.5) * 0.62 +
      (Math.cos(x * 0.11 - p * 3.0) * 0.5 + 0.5) * 0.38;
    const erosionGully =
      Math.sin(x * 0.36 + p * 6.0) * 0.65 * THREE.MathUtils.smoothstep(rawMesa, 0.28, 0.55);

    const mesaPlateau =
      THREE.MathUtils.smoothstep(rawMesa, 0.30, 0.44) * 14.5 +
      THREE.MathUtils.smoothstep(rawMesa, 0.66, 0.76) * 9.5 +
      erosionGully;

    const farButte =
      THREE.MathUtils.smoothstep(
        Math.sin(x * 0.042 - p * 4.0) * 0.5 + 0.5,
        0.38,
        0.54
      ) * 20.5;

    return base + mesaPlateau * canyonMask + farButte * farMesaMask;
  }

  private sampleSnowHeight(x: number, worldZ: number): number {
    const p = (worldZ / TOTAL_LENGTH) * Math.PI * 2;
    const gorgeX = Math.sin(p * 2.0 - 0.3) * 11.0 + Math.cos(p * 3.0) * 4.5;
    const distToGorge = Math.abs(x - gorgeX);

    // Deep shadowy glacial valley floor
    const valleyMask = THREE.MathUtils.smoothstep(distToGorge, 4.0, 16.0);
    const gorgeFloor = -11.4;
    const base = THREE.MathUtils.lerp(gorgeFloor, -8.5, valleyMask);

    // Jagged razor-sharp snow-capped alpine peaks stretching across both flanks
    const absX = Math.abs(x);
    const ridgeMask = THREE.MathUtils.smoothstep(absX, 15, 52);
    const highMask = THREE.MathUtils.smoothstep(absX, 32, 98);

    const r1 = 1.0 - Math.abs(Math.sin(x * 0.06 + p * 3.0));
    const r2 = 1.0 - Math.abs(Math.cos(x * 0.12 - p * 4.0));
    const r3 = 1.0 - Math.abs(Math.sin(x * 0.24 + p * 7.0));
    const peaks = (r1 * r1 * 28.0 + r2 * r2 * 14.5 + r3 * 4.2) * ridgeMask;
    const distant = (1.0 - Math.abs(Math.sin(x * 0.045 - p * 2.0))) * 24.0 * highMask;

    return base + peaks + distant;
  }

  private buildTerrainChunkGeometry(chunkZOffset: number): THREE.BufferGeometry {
    const segX = 104;
    const segZ = 34;
    const plane = new THREE.PlaneGeometry(CHUNK_WIDTH, CHUNK_LENGTH, segX, segZ);
    plane.rotateX(-Math.PI / 2);

    const pos = plane.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const localZ = pos.getZ(i);
      const worldZ = localZ + chunkZOffset;
      pos.setY(i, this.sampleHeight(x, worldZ));
    }

    plane.computeVertexNormals();
    return plane;
  }

  private createCanopyGeometry(): THREE.BufferGeometry {
    // Organic rounded foliage cluster (no pointy low-poly cones)
    const geo = new THREE.DodecahedronGeometry(1.15, 1);
    geo.scale(1.05, 1.35, 1.05);
    geo.translate(0, 1.2, 0);
    return geo;
  }

  private buildChunkTrees(chunkZOffset: number, config: EnvironmentConfig): THREE.InstancedMesh {
    const count = config.trees.perChunk;
    const mesh = new THREE.InstancedMesh(this.treeGeo!, this.treeMat!, count);
    const dummy = new THREE.Object3D();
    const colA = new THREE.Color(config.trees.colorA);
    const colB = new THREE.Color(config.trees.colorB);
    const col = new THREE.Color();

    let placed = 0;
    let attempts = 0;
    while (placed < count && attempts < count * 6) {
      attempts++;
      const x = (Math.random() - 0.5) * (CHUNK_WIDTH * 0.68);
      const localZ = (Math.random() - 0.5) * CHUNK_LENGTH;
      const worldZ = localZ + chunkZOffset;

      const distToRiver = Math.abs(x - this.riverCenterX(worldZ));
      if (distToRiver < 6.8) continue;

      const y = this.sampleHeight(x, worldZ);
      if (config.terrainStyle === 'desert') {
        if (y < -10.3 || y > -6.0) continue; // Sparse scrub near arroyo banks & basin
      } else {
        if (y < config.water.level + 0.55 || y > 5.5) continue;
      }

      const s =
        config.terrainStyle === 'desert'
          ? 0.42 + Math.random() * 0.45
          : 0.75 + Math.random() * 1.1;
      dummy.position.set(x, y - 0.25, localZ);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.scale.set(s, s * (0.85 + Math.random() * 0.55), s);
      dummy.updateMatrix();
      mesh.setMatrixAt(placed, dummy.matrix);

      col.copy(colA).lerp(colB, Math.random());
      mesh.setColorAt(placed, col);
      placed++;
    }

    dummy.position.set(0, -9999, 0);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    for (let i = placed; i < count; i++) {
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return mesh;
  }

  private buildChunkVillage(
    chunkZOffset: number,
    config: EnvironmentConfig
  ): [THREE.InstancedMesh, THREE.InstancedMesh] {
    const count = 14;
    const walls = new THREE.InstancedMesh(this.houseWallGeo!, this.houseWallMat!, count);
    const roofs = new THREE.InstancedMesh(this.houseRoofGeo!, this.houseRoofMat!, count);
    const dummy = new THREE.Object3D();

    let placed = 0;
    let attempts = 0;
    while (placed < count && attempts < 140) {
      attempts++;
      const side = Math.random() < 0.5 ? -1 : 1;
      const offsetFromRiver = 7.4 + Math.random() * 8.5;
      const localZ = (Math.random() - 0.5) * CHUNK_LENGTH;
      const worldZ = localZ + chunkZOffset;
      const x = this.riverCenterX(worldZ) + side * offsetFromRiver;

      const y = this.sampleHeight(x, worldZ);
      if (y < config.water.level + 0.5 || y > -6.5) continue;

      const s = 0.72 + Math.random() * 0.42;
      dummy.position.set(x, y - 0.08, localZ);
      dummy.rotation.y = Math.random() * Math.PI * 2;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      walls.setMatrixAt(placed, dummy.matrix);
      roofs.setMatrixAt(placed, dummy.matrix);
      placed++;
    }

    dummy.position.set(0, -9999, 0);
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    for (let i = placed; i < count; i++) {
      walls.setMatrixAt(i, dummy.matrix);
      roofs.setMatrixAt(i, dummy.matrix);
    }
    walls.instanceMatrix.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;
    return [walls, roofs];
  }

  private buildWater(config: EnvironmentConfig, sunDir: THREE.Vector3): void {
    const waterGeo = new THREE.PlaneGeometry(76, TOTAL_LENGTH, 20, 64);
    waterGeo.rotateX(-Math.PI / 2);

    this.waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uScrollZ: { value: 0 },
        uTotalLength: { value: TOTAL_LENGTH },
        uSunDir: { value: sunDir },
        uShallow: { value: new THREE.Color(config.water.shallowColor) },
        uDeep: { value: new THREE.Color(config.water.deepColor) },
        uSkyRefl: { value: new THREE.Color(config.sky.midColor) },
        uFogColor: { value: new THREE.Color(config.fog.color) },
        uFogDensity: { value: config.fog.density },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        varying float vViewDepth;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec4 mvPos = viewMatrix * wp;
          vViewDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uScrollZ;
        uniform float uTotalLength;
        uniform vec3 uSunDir;
        uniform vec3 uShallow;
        uniform vec3 uDeep;
        uniform vec3 uSkyRefl;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec3 vWorldPos;
        varying float vViewDepth;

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
          float worldZ = vWorldPos.z - uScrollZ;
          float p = (worldZ / uTotalLength) * 6.2831853;
          float riverCenter = sin(p * 2.0) * 10.5 + cos(p * 3.0) * 5.0;
          float distFromCenter = abs(vWorldPos.x - riverCenter);

          // Multi-layer flowing water ripples
          vec2 flowUv1 = vec2(vWorldPos.x * 0.85, worldZ * 0.55 - uTime * 3.4);
          vec2 flowUv2 = vec2(vWorldPos.x * 1.6 + 2.3, worldZ * 1.15 - uTime * 5.2);
          float r1 = noise(flowUv1);
          float r2 = noise(flowUv2);
          float ripple = r1 * 0.6 + r2 * 0.4;

          // Shallow-to-deep glacial turquoise-jade gradient
          float depthT = smoothstep(1.2, 5.2, distFromCenter);
          vec3 waterCol = mix(uDeep, uShallow, clamp(depthT + (ripple - 0.5) * 0.25, 0.0, 1.0));

          // Whitewater foam & rapids along shallow riverbanks
          float shoreNoise = noise(vec2(vWorldPos.x * 2.2, worldZ * 1.4 - uTime * 4.0));
          float foamMask = smoothstep(3.8, 5.8, distFromCenter + (shoreNoise - 0.5) * 1.6);
          waterCol = mix(waterCol, vec3(0.92, 0.98, 0.99), foamMask * 0.68);

          // Fresnel sky reflection + crisp sun specular sparkle
          vec3 n = normalize(vec3((r1 - 0.5) * 0.28, 1.0, (r2 - 0.5) * 0.28));
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.2);
          waterCol = mix(waterCol, uSkyRefl, fresnel * 0.48);

          vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
          float spec = pow(max(dot(n, halfVec), 0.0), 72.0);
          waterCol += vec3(1.0, 0.98, 0.92) * spec * 1.1;

          // Distance atmospheric fog
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vViewDepth * vViewDepth);
          vec3 finalCol = mix(waterCol, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(finalCol, 0.94);
        }
      `,
    });

    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.position.set(0, config.water.level, -TOTAL_LENGTH * 0.38);
    this.group.add(this.waterMesh);
  }

  private createCloudTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.clearRect(0, 0, size, size);
    const puffs = [
      { x: 128, y: 126, r: 68, a: 0.9 },
      { x: 82, y: 136, r: 52, a: 0.82 },
      { x: 174, y: 136, r: 54, a: 0.82 },
      { x: 108, y: 102, r: 50, a: 0.88 },
      { x: 152, y: 106, r: 46, a: 0.85 },
    ];

    for (const p of puffs) {
      const grad = ctx.createRadialGradient(p.x, p.y - p.r * 0.25, p.r * 0.12, p.x, p.y, p.r);
      grad.addColorStop(0, `rgba(255, 255, 255, ${p.a})`);
      grad.addColorStop(0.55, `rgba(236, 245, 255, ${p.a * 0.72})`);
      grad.addColorStop(1, 'rgba(210, 228, 245, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    return new THREE.CanvasTexture(canvas);
  }

  private buildClouds(config: EnvironmentConfig): void {
    this.cloudGroup = new THREE.Group();
    this.cloudTex = this.createCloudTexture();
    this.cloudMat = new THREE.SpriteMaterial({
      map: this.cloudTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      fog: true,
    });

    for (let i = 0; i < config.clouds.count; i++) {
      const sprite = new THREE.Sprite(this.cloudMat);
      sprite.position.set(
        (Math.random() - 0.5) * 260,
        30 + Math.random() * 24,
        -40 - Math.random() * 270
      );
      const w = 36 + Math.random() * 34;
      sprite.scale.set(w, w * 0.52, 1);
      this.cloudGroup.add(sprite);
    }

    this.group.add(this.cloudGroup);
  }

  private buildDustParticles(config: EnvironmentConfig): void {
    const dustCfg = config.dust!;
    const count = dustCfg.count;
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = -8 + Math.random() * 20;
      positions[i * 3 + 2] = 10 - Math.random() * 180;
    }

    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: dustCfg.color,
      size: 0.42,
      transparent: true,
      opacity: dustCfg.opacity,
      depthWrite: false,
    });

    this.dustPoints = new THREE.Points(this.dustGeo, this.dustMat);
    this.group.add(this.dustPoints);
  }

  private buildSnowParticles(config: EnvironmentConfig): void {
    const snowCfg = config.snow!;
    const count = snowCfg.count;
    const positions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = -8 + Math.random() * 26;
      positions[i * 3 + 2] = 12 - Math.random() * 170;
    }

    this.snowGeo = new THREE.BufferGeometry();
    this.snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.snowMat = new THREE.PointsMaterial({
      color: snowCfg.color,
      size: 0.34,
      transparent: true,
      opacity: snowCfg.opacity,
      depthWrite: false,
    });

    this.snowPoints = new THREE.Points(this.snowGeo, this.snowMat);
    this.group.add(this.snowPoints);
  }

  public update(dt: number, speedMultiplier = 1): void {
    this.time += dt;

    const dz = SCROLL_SPEED * speedMultiplier * dt;
    if (this.terrainMat) {
      this.terrainMat.uniforms.uScrollZ.value += dz;
    }
    if (this.waterMat) {
      this.waterMat.uniforms.uTime.value = this.time;
      this.waterMat.uniforms.uScrollZ.value += dz;
    }

    for (const chunk of this.chunks) {
      chunk.position.z += dz;
      if (chunk.position.z > CHUNK_LENGTH) {
        chunk.position.z -= TOTAL_LENGTH;
      }
    }

    if (this.cloudGroup) {
      const cloudDz = dz * 0.22;
      for (const sprite of this.cloudGroup.children) {
        sprite.position.z += cloudDz;
        if (sprite.position.z > 40) {
          sprite.position.z -= 310;
        }
      }
    }

    for (const mist of this.mistPlanes) {
      mist.position.z += dz * 0.65;
      if (mist.position.z > 20) {
        mist.position.z -= 310;
      }
    }

    if (this.dustPoints && this.dustGeo) {
      const pos = this.dustGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i) + Math.sin(this.time * 0.9 + i) * dt * 1.8;
        let z = pos.getZ(i) + dz * 1.15;
        if (z > 16) z -= 180;
        if (x > 48) x = -48;
        if (x < -48) x = 48;
        pos.setX(i, x);
        pos.setZ(i, z);
      }
      pos.needsUpdate = true;
    }

    if (this.snowPoints && this.snowGeo) {
      const pos = this.snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i) + Math.sin(this.time * 1.4 + i) * dt * 2.2;
        let y = pos.getY(i) - dt * 4.5;
        let z = pos.getZ(i) + dz * 0.95;
        if (y < -10) y = 18;
        if (z > 16) z -= 170;
        if (x > 48) x = -48;
        if (x < -48) x = 48;
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true;
    }
  }

  private clearLevel(): void {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    for (const geo of this.terrainGeoList) geo.dispose();
    this.terrainGeoList.length = 0;
    this.chunks.length = 0;
    this.treeInstances.length = 0;

    if (this.mistPlanes[0]) this.mistPlanes[0].geometry.dispose();
    this.mistPlanes.length = 0;
    this.mistMat?.dispose();
    this.mistMat = null;

    this.terrainMat?.dispose();
    this.terrainMat = null;

    this.skyMesh?.geometry.dispose();
    this.skyMat?.dispose();
    this.skyMesh = null;
    this.skyMat = null;

    this.waterMesh?.geometry.dispose();
    this.waterMat?.dispose();
    this.waterMesh = null;
    this.waterMat = null;

    this.treeGeo?.dispose();
    this.treeMat?.dispose();
    this.treeGeo = null;
    this.treeMat = null;

    this.houseWallGeo?.dispose();
    this.houseRoofGeo?.dispose();
    this.houseWallMat?.dispose();
    this.houseRoofMat?.dispose();
    this.houseWallGeo = null;
    this.houseRoofGeo = null;
    this.houseWallMat = null;
    this.houseRoofMat = null;
    this.houseInstances.length = 0;

    this.cloudTex?.dispose();
    this.cloudMat?.dispose();
    this.cloudTex = null;
    this.cloudMat = null;
    this.cloudGroup = null;

    this.dustGeo?.dispose();
    this.dustMat?.dispose();
    this.dustGeo = null;
    this.dustMat = null;
    this.dustPoints = null;

    this.snowGeo?.dispose();
    this.snowMat?.dispose();
    this.snowGeo = null;
    this.snowMat = null;
    this.snowPoints = null;
  }

  public dispose(): void {
    this.clearLevel();
  }
}

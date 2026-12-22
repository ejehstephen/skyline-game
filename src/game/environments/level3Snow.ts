import type { EnvironmentConfig } from './types';

export const LEVEL_3_SNOW: EnvironmentConfig = {
  id: 3,
  name: 'Snow Mountain Region',
  terrainStyle: 'snow',
  sky: {
    zenithColor: 0x0b3b75,    // Deep high-altitude cobalt sky
    midColor: 0x2e74bd,       // Crisp alpine blue
    horizonColor: 0xbce0fa,   // Pale icy horizon glare
    sunColor: 0xf7fbff,
    sunDirection: [-0.52, 0.36, -0.77],
  },
  lighting: {
    hemiSkyColor: 0xa6d2ff,   // Cold sky fill
    hemiGroundColor: 0x2a3b52, // Deep glacial shadow bounce
    hemiIntensity: 1.1,
    sunColor: 0xf2f7ff,
    sunIntensity: 2.5,
    rimColor: 0x7cb8ff,
    rimIntensity: 0.78,
  },
  fog: {
    color: 0xb4d6f2,          // Cold icy aerial haze
    density: 0.0038,
  },
  water: {
    enabled: true,
    level: -10.5,
    shallowColor: 0x99d9f2,   // Frozen glacial ice
    deepColor: 0x265980,      // Deep ice lake blue
  },
  clouds: {
    enabled: true,
    count: 10,
    topColor: 0xf4f9ff,
    bottomColor: 0xbcd4eb,
  },
  trees: {
    enabled: false,
    perChunk: 0,
    colorA: 0x22382c,
    colorB: 0x2f473a,
  },
  village: false,
  snow: {
    enabled: true,
    count: 520,
    color: 0xffffff,
    opacity: 0.85,
  },
};

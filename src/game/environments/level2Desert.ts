import type { EnvironmentConfig } from './types';

export const LEVEL_2_DESERT: EnvironmentConfig = {
  id: 2,
  name: 'Desert Battlefield',
  terrainStyle: 'desert',
  sky: {
    zenithColor: 0x5c7fa3,    // Warm dusty high-altitude sky
    midColor: 0xcfa982,       // Sun-bleached amber-sand mid sky
    horizonColor: 0xf2d1a7,   // Hot desert horizon glare
    sunColor: 0xfff0cc,
    sunDirection: [0.62, 0.24, -0.74],
  },
  lighting: {
    hemiSkyColor: 0xf0cfa8,   // Warm dusty skylight
    hemiGroundColor: 0x7a472a, // Red sandstone bounce
    hemiIntensity: 1.05,
    sunColor: 0xffdfb0,
    sunIntensity: 2.65,
    rimColor: 0xe69f68,
    rimIntensity: 0.72,
  },
  fog: {
    color: 0xdfb78d,          // Warm golden dust haze
    density: 0.0044,
  },
  water: {
    enabled: false,
    level: -10.8,
    shallowColor: 0xc7a37e,
    deepColor: 0x8a6443,
  },
  clouds: {
    enabled: true,
    count: 14,
    topColor: 0xfff3e0,
    bottomColor: 0xd9b38c,
  },
  trees: {
    enabled: true,
    perChunk: 95,
    colorA: 0x595732,         // Arid desert scrub olive
    colorB: 0x736a3d,         // Dry sage bush
  },
  village: false,
  dust: {
    enabled: true,
    count: 420,
    color: 0xe8c399,
    opacity: 0.55,
  },
};

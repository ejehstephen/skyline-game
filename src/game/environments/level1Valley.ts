import type { EnvironmentConfig } from './types';

export const LEVEL_1_VALLEY: EnvironmentConfig = {
  id: 1,
  name: 'Green Mountain Valley',
  terrainStyle: 'alpine',
  village: true,
  sky: {
    zenithColor: 0x004880,   // Tertiary-30
    midColor: 0x2b7ac6,      // Tertiary-50
    horizonColor: 0xd3e4ff,  // Tertiary-90
    sunColor: 0xfff8e6,
    sunDirection: [0.46, 0.42, -0.78],
  },
  lighting: {
    hemiSkyColor: 0xa1c9ff,  // Tertiary-80
    hemiGroundColor: 0x366938, // Secondary-40
    hemiIntensity: 1.15,
    sunColor: 0xfff5e0,
    sunIntensity: 2.35,
    rimColor: 0x4c94e2,      // Tertiary-60
    rimIntensity: 0.65,
  },
  fog: {
    color: 0xa1c9ff,          // Tertiary-80 atmospheric haze
    density: 0.0034,
  },
  water: {
    enabled: true,
    level: -10.35,
    shallowColor: 0x68d8d3,  // Primary-80
    deepColor: 0x006764,     // Primary (River)
  },
  clouds: {
    enabled: true,
    count: 26,
    topColor: 0xf3fbf6,
    bottomColor: 0xd3e4ff,
  },
  trees: {
    enabled: true,
    perChunk: 340,
    colorA: 0x1e5122,        // Secondary-30
    colorB: 0x4f834e,        // Secondary-50
  },
};

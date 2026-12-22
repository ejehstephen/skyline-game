import type * as THREE from 'three';

export type TerrainStyle = 'alpine' | 'desert' | 'snow';

export interface EnvironmentConfig {
  id: number;
  name: string;
  terrainStyle: TerrainStyle;
  sky: {
    zenithColor: THREE.ColorRepresentation;
    midColor: THREE.ColorRepresentation;
    horizonColor: THREE.ColorRepresentation;
    sunColor: THREE.ColorRepresentation;
    sunDirection: [number, number, number];
  };
  lighting: {
    hemiSkyColor: THREE.ColorRepresentation;
    hemiGroundColor: THREE.ColorRepresentation;
    hemiIntensity: number;
    sunColor: THREE.ColorRepresentation;
    sunIntensity: number;
    rimColor: THREE.ColorRepresentation;
    rimIntensity: number;
  };
  fog: {
    color: THREE.ColorRepresentation;
    density: number;
  };
  water: {
    enabled: boolean;
    level: number;
    shallowColor: THREE.ColorRepresentation;
    deepColor: THREE.ColorRepresentation;
  };
  clouds: {
    enabled: boolean;
    count: number;
    topColor: THREE.ColorRepresentation;
    bottomColor: THREE.ColorRepresentation;
  };
  trees: {
    enabled: boolean;
    perChunk: number;
    colorA: THREE.ColorRepresentation;
    colorB: THREE.ColorRepresentation;
  };
  village?: boolean;
  dust?: {
    enabled: boolean;
    count: number;
    color: THREE.ColorRepresentation;
    opacity: number;
  };
  snow?: {
    enabled: boolean;
    count: number;
    color: THREE.ColorRepresentation;
    opacity: number;
  };
}

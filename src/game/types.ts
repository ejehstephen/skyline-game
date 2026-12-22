export type GamePhase = 'title' | 'playing' | 'gameover' | 'victory';

export type GraphicsQuality = 'low' | 'high';

export type EnemyKind = 'drone' | 'interceptor' | 'gunship';

export interface HudSnapshot {
  phase: GamePhase;
  hull: number;
  maxHull: number;
  level: number;
  wave: number;
  score: number;
  combo: number;
  comboDecayRatio: number;
  missileProgress: number; // 0..1, 1 = ready
  missileReady: boolean;
  muted: boolean;
  quality: GraphicsQuality;
  bestScore: number;
  bestWave: number;
  lockScreenPos: { x: number; y: number; visible: boolean; distanceMeters: number };
}

export interface WaveBannerInfo {
  title: string;
  subtitle: string;
}

export interface TargetableEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  z: number;
  radius: number;
  hp: number;
}

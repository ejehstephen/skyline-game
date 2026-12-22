import './style.css';
import { Engine } from './game/Engine';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root');

if (!canvas || !hudRoot) {
  throw new Error('Skyline Strike failed to initialize: missing canvas or HUD root.');
}

const engine = new Engine(canvas, hudRoot, {
  onLaserFire: () => engine.audio.playLaser(),
});
engine.start();

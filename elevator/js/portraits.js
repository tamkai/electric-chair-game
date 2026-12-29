import { PerspectiveCamera, Scene, WebGLRenderer } from '../../static/framework/kit/3d/three.js';
import { lightUp } from '../../static/framework/kit/3d/view.js';
import { CAST } from './cast.js';
import { Character } from './models.js';

/** 全キャラクターの顔写真（data URL）。1枚の画面を使い回して撮る。 */
let photos = null;
export function portraits() {
  if (photos) return photos;
  photos = {};
  try {
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(176, 176, false);
    const scene = new Scene();
    lightUp(renderer, scene);
    const camera = new PerspectiveCamera(26, 1, 0.1, 20);
    camera.position.set(0.55, 1.15, 3.1);
    camera.lookAt(0, 0.93, 0);
    for (const { id } of CAST) {
      const who = new Character(id);
      who.blink = 9;
      who.update(0.016, 0);
      scene.add(who.group);
      renderer.render(scene, camera);
      photos[id] = renderer.domElement.toDataURL('image/png');
      scene.remove(who.group);
    }
    renderer.dispose();
    renderer.forceContextLoss();
  } catch (e) { console.warn('顔写真を作れません:', e); }
  return photos;
}

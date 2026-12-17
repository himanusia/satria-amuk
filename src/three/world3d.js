// Stage world loader: builds 3D arenas and manages scene fog / background.
import * as THREE from 'three';
import { buildStage1 } from './world_stage1.js';
import { buildStage2 } from './world_stage2.js';
import { buildStage3 } from './world_stage3.js';

export class World3D {
  constructor(scene) {
    this.scene = scene;
    this.current = null;
    this.stageId = null;
    this.meta = null;
  }

  load(stageId) {
    this.unload();
    const builder = stageId === 2 ? buildStage2 : stageId === 3 ? buildStage3 : buildStage1;
    const meta = builder(this.scene);
    this.current = meta; this.stageId = stageId; this.meta = meta;
    if (meta.fog) this.scene.fog = new THREE.Fog(meta.fog.color, meta.fog.near, meta.fog.far);
    else this.scene.fog = null;
    if (meta.background !== undefined) this.scene.background = new THREE.Color(meta.background);
    return meta;
  }

  update(dt, time) {
    if (this.current && this.current.update) this.current.update(dt, time);
  }

  unload() {
    if (this.current) {
      try {
        if (this.current.group && this.current.group.parent) this.current.group.parent.remove(this.current.group);
        if (this.current.dispose) this.current.dispose();
      } catch (e) { console.warn('world unload', e); }
      this.current = null; this.stageId = null; this.meta = null;
    }
  }
}

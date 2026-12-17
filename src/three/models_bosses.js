// Facade for 3D grunt & boss rigs.
import { createTikus3D } from './models_grunt_tikus.js';
import { createPenjarah3D } from './models_grunt_penjarah.js';
import { createPerisai3D } from './models_grunt_perisai.js';
import { createPreman3D } from './models_boss_preman.js';
import { createTaipan3D } from './models_boss_taipan.js';
import { createKoruptor3D } from './models_boss_koruptor.js';
import { createRaksasa3D } from './models_boss_raksasa.js';

export function createGrunt3D(kind, variant = 0, opts = {}) {
  if (kind === 'penjarah') return createPenjarah3D(variant, opts);
  if (kind === 'perisai') return createPerisai3D(variant, opts);
  return createTikus3D(variant, opts);
}

export function createBoss3D(kind) {
  if (kind === 'taipan') return createTaipan3D();
  if (kind === 'koruptor') return createKoruptor3D();
  if (kind === 'raksasa') return createRaksasa3D();
  return createPreman3D();
}

// Facade for 3D hero rigs.
import { createLodaya3D } from './models_hero_lodaya.js';
import { createKenari3D } from './models_hero_kenari.js';
import { createBaruna3D } from './models_hero_baruna.js';

export function createHero3D(heroId) {
  if (heroId === 'kenari') return createKenari3D();
  if (heroId === 'baruna') return createBaruna3D();
  return createLodaya3D();
}

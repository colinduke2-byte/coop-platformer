// The overworld regions. The Hollow Reach is the first; the others open as the story reaches them.
// Each region is one streamed map (see world/worldgen.js for its definition) with its own fog, campfires and waypoints.
import { S } from '../systems/state.js';

import { MAPS } from './maps.js';

export const REGION_ORDER = ['reach', 'ashen', 'coast', 'kingdom', 'fens', 'highlands', 'glasswood', 'underdeep', 'vale', 'sunscorch'];
export const REGIONS = {
  reach: { id: 'reach', map: 'forest', name: 'The Hollow Reach', locked: () => false },
  ashen: { id: 'ashen', map: 'ashen', name: 'The Ashen Peaks', locked: () => !S.flags.regions?.ashen },
  coast: { id: 'coast', map: 'coast', name: 'The Frozen Coast', locked: () => !S.flags.regions?.coast },
  kingdom: { id: 'kingdom', map: 'kingdom', name: 'The Old Kingdom', locked: () => !S.flags.regions?.kingdom },
  fens: { id: 'fens', map: 'fens', name: 'The Weeping Fens', locked: () => false },
  highlands: { id: 'highlands', map: 'highlands', name: 'The Stormcrown Highlands', locked: () => false },
  glasswood: { id: 'glasswood', map: 'glasswood', name: 'The Glasswood', locked: () => false },
  vale: { id: 'vale', map: 'vale', name: 'The Embergreen Vale', locked: () => false },
  sunscorch: { id: 'sunscorch', map: 'sunscorch', name: 'The Sunscorch Reach', locked: () => false },
  underdeep: { id: 'underdeep', map: 'underdeep', name: 'The Underdeep', locked: () => !S.flags.regions?.ashen },
};
export const unlockRegion = (id) => { S.flags.regions = S.flags.regions || {}; S.flags.regions[id] = true; };
// Where you stand on the region's own map: your spot when you are out there, the gate outside when you are in one of its
// towns, else (a building, a cave) the middle of the land. `reg` is the built region, `p` the player. In tiles.
export function spotOnRegion(mapId, reg, p) {
  const map = REGIONS[regionOfMap(mapId)].map;
  if (map === mapId) return p ? { map, x: p.x / 16, y: p.y / 16 } : { map, x: reg.w / 2, y: reg.h / 2 };
  const way = reg.entities.find((e) => e.t === 'exit' && e.to === mapId);
  return { map, x: way ? way.x : reg.w / 2, y: way ? way.y : reg.h / 2 };
}
export const regionUnlocked = (id) => !!REGIONS[id] && !REGIONS[id].locked();
export const unlockedRegions = () => REGION_ORDER.filter(regionUnlocked);
// Which region a map belongs to (the village and the Reach's dungeons count as the Reach).
const ASHEN_MAPS = new Set(['emberhold', 'forge', 'forgehall', 'runehouse', 'courthall', 'guildhall', 'lantern', 'wardpost', 'emberhouse']);
export function regionOfMap(mapId) {
  const m = MAPS[mapId];
  if (m?.region) return m.region;
  if (ASHEN_MAPS.has(mapId) || mapId.startsWith('mines')) return 'ashen';
  for (const id of REGION_ORDER) if (REGIONS[id].map === mapId) return id;
  return 'reach';
}

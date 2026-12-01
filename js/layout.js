/** Layered-pile layouts and “is this token free?” overlap tests. */

import { TYPE_IDS } from "./types.js";

export const TILE = 56;
export const STEP = 40; // overlap: 56-40 = 16px overlap

export function rectsOverlap(a, b, inset = 10) {
  return !(
    a.x + a.w - inset <= b.x + inset ||
    b.x + b.w - inset <= a.x + inset ||
    a.y + a.h - inset <= b.y + inset ||
    b.y + b.h - inset <= a.y + inset
  );
}

export function isFree(tile, all) {
  if (tile.gone) return false;
  const a = { x: tile.x, y: tile.y, w: TILE, h: TILE };
  for (const other of all) {
    if (other.id === tile.id || other.gone) continue;
    if (other.z <= tile.z) continue;
    const b = { x: other.x, y: other.y, w: TILE, h: TILE };
    if (rectsOverlap(a, b)) return false;
  }
  return true;
}

export function freeTiles(all) {
  return all.filter((t) => isFree(t, all));
}

export function buriedTiles(all) {
  return all.filter((t) => !t.gone && !isFree(t, all));
}

function shuffle(arr, rnd) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Build a solvable (multiples of 3) layered pile.
 * policy: boost = shallower, more free triples; later waves = denser.
 */
export function generateWave(wave, policy, rnd = Math.random) {
  const w = Math.max(1, wave | 0);
  const typeN = Math.min(6 + Math.floor((w - 1) / 2), 12);
  // triples of tiles per type, at least 1
  const triplesEach = w === 1 ? 1 : w < 4 ? 1 + (w % 2) : 2;
  const types = shuffle(TYPE_IDS, rnd).slice(0, typeN);
  const bag = [];
  for (const id of types) {
    const n = 3 * (typeof triplesEach === "number" ? triplesEach : 1);
    for (let i = 0; i < n; i++) bag.push(id);
  }
  // Extra triples on later waves
  if (w >= 3) {
    const extra = shuffle(types, rnd).slice(0, Math.min(3, types.length));
    for (const id of extra) for (let i = 0; i < 3; i++) bag.push(id);
  }
  const tokens = shuffle(bag, rnd);
  const layers = policy === "boost" || policy === "under_hs" || policy === "help" ? 3 : Math.min(3 + Math.floor(w / 3), 6);
  const cols = Math.min(6, 4 + Math.floor(w / 2));
  const rows = Math.ceil(tokens.length / (cols * Math.max(1, layers - 1)));

  const tiles = [];
  let i = 0;
  const colW = STEP;
  const rowH = STEP;
  const layerShift = 14;
  for (let z = 0; z < layers && i < tokens.length; z++) {
    const colsZ = cols - (z % 2);
    const rowsZ = Math.max(2, rows - (z > 0 ? 1 : 0));
    for (let r = 0; r < rowsZ && i < tokens.length; r++) {
      for (let c = 0; c < colsZ && i < tokens.length; c++) {
        const jitterX = (rnd() - 0.5) * 6;
        const jitterY = (rnd() - 0.5) * 6;
        tiles.push({
          id: "t" + i + "-" + z + "-" + r + "-" + c,
          type: tokens[i++],
          x: c * colW + z * layerShift + jitterX,
          y: r * rowH + (z % 2) * (rowH / 2) + jitterY,
          z: z * 20 + r,
          gone: false,
        });
      }
    }
  }
  // If leftovers, sprinkle on top layer
  while (i < tokens.length) {
    const c = i % cols;
    const r = ((i / cols) | 0) % Math.max(3, rows);
    tiles.push({
      id: "t-extra-" + i,
      type: tokens[i++],
      x: c * colW + 8,
      y: r * rowH + 8,
      z: layers * 20 + i,
      gone: false,
    });
  }
  return tiles;
}

export function boundsOf(tiles) {
  let maxX = 0, maxY = 0;
  for (const t of tiles) {
    if (t.gone) continue;
    maxX = Math.max(maxX, t.x + TILE);
    maxY = Math.max(maxY, t.y + TILE);
  }
  return { w: Math.max(maxX, TILE * 3), h: Math.max(maxY, TILE * 3) };
}

/** Count remaining tiles of each type (not gone). */
export function typeCounts(tiles) {
  const m = {};
  for (const t of tiles) {
    if (t.gone) continue;
    m[t.type] = (m[t.type] || 0) + 1;
  }
  return m;
}

/**
 * Rearrange types / z so the board follows the rigging policy
 * given the current tray (array of type ids).
 */
export function rigBoard(tiles, tray, policy, rnd = Math.random) {
  const live = tiles.filter((t) => !t.gone);
  if (!live.length) return false;
  const counts = {};
  for (const id of tray) counts[id] = (counts[id] || 0) + 1;
  const completing = new Set(Object.keys(counts).filter((k) => counts[k] === 2));
  const inTray = new Set(Object.keys(counts));

  const markFree = () => {
    for (const t of live) t._free = isFree(t, tiles);
  };
  markFree();

  const swapTypes = (a, b) => {
    const tmp = a.type;
    a.type = b.type;
    b.type = tmp;
  };

  if (policy === "help" || policy === "boost" || policy === "under_hs") {
    // If the tray has a pair, try to expose a matching third.
    if (completing.size) {
      for (const type of completing) {
        const buried = live.filter((t) => !t._free && t.type === type);
        const freeJunk = live.filter((t) => t._free && t.type !== type);
        if (buried.length && freeJunk.length) {
          // Raise the buried third by swapping z with a free junk tile, and swap positions slightly
          const b = buried[0];
          const f = freeJunk[0];
          const z = b.z;
          b.z = f.z + 5;
          f.z = z - 1;
          markFree();
          return true;
        }
      }
    }
    return false;
  }

  if (policy === "stuff" || policy === "punish_fast" || policy === "punish_over") {
    // Hide completing thirds; keep free tiles from completing a set.
    for (const type of completing) {
      const freeMatch = live.filter((t) => t._free && t.type === type);
      const buriedJunk = live.filter((t) => !t._free && !completing.has(t.type));
      for (const f of freeMatch) {
        if (!buriedJunk.length) break;
        const b = buriedJunk.pop();
        const z = f.z;
        f.z = Math.min(f.z, b.z) - 2;
        b.z = z + 6;
      }
    }
    markFree();
    return true;
  }

  if (policy === "death") {
    // Bury every completing third and any last copy that would still help.
    // Free tiles should be types that fill the tray without clearing.
    const useful = new Set([...completing]);
    for (const k of inTray) if (counts[k] === 1) useful.add(k);
    const freeUseful = live.filter((t) => t._free && useful.has(t.type));
    const buriedJunk = live.filter((t) => !t._free && !useful.has(t.type));
    // First try z-bury
    for (const f of freeUseful) {
      if (!buriedJunk.length) break;
      const b = buriedJunk.pop();
      const z = f.z;
      f.z = Math.min(f.z, b.z) - 3;
      b.z = z + 8;
    }
    markFree();
    // If useful tiles are still free, swap their types with buried junk
    const still = live.filter((t) => isFree(t, tiles) && useful.has(t.type));
    const junk = live.filter((t) => !isFree(t, tiles) && !useful.has(t.type));
    for (let i = 0; i < still.length && i < junk.length; i++) {
      swapTypes(still[i], junk[i]);
    }
    return true;
  }

  return false;
}

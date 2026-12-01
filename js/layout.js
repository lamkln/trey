/** Layered-pile layouts and “is this token free?” overlap tests. */

import { TYPE_IDS } from "./types.js";

export const TILE = 56;
export const HALF = TILE / 2; // layers sit in the pockets of the layer below
export const STEP = TILE; // same-layer tiles abut; no in-layer overlap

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
 * Pick a rectangular pyramid that fills the play area.
 * Layer z is inset by z cells and offset by z * HALF so it sits
 * in the pockets of the layer below (Tile Match / Zen Match).
 */
function waveShape(wave, policy) {
  const w = Math.max(1, wave | 0);
  const easy = policy === "boost" || policy === "under_hs" || policy === "help";
  // Wave 1 is a 6×5 × 3-layer pyramid (~63 tiles, ~12 free) so the
  // pile fills the board and is still easy to start.
  // Portrait 6×8 pyramid fills a phone's play area (full width, ~70% height).
  let cols = 6, rows = 8, layers = 3;
  if (w >= 4 && !easy) layers = 4;
  return { cols, rows, layers };
}

/**
 * Build a solvable (multiples of 3) layered pile.
 * policy: boost = slightly more free tiles; later waves = denser.
 */
export function generateWave(wave, policy, rnd = Math.random) {
  const { cols, rows, layers } = waveShape(wave, policy);
  const tiles = [];
  let i = 0;
  for (let z = 0; z < layers; z++) {
    const colsZ = cols - z;
    const rowsZ = rows - z;
    if (colsZ < 1 || rowsZ < 1) break;
    const ox = z * HALF;
    const oy = z * HALF;
    for (let r = 0; r < rowsZ; r++) {
      for (let c = 0; c < colsZ; c++) {
        tiles.push({
          id: "t" + i + "-" + z + "-" + r + "-" + c,
          type: null,
          x: ox + c * TILE,
          y: oy + r * TILE,
          z: z * 100 + r * 2 + c,
          gone: false,
        });
        i += 1;
      }
    }
  }

  // Keep the count a multiple of 3: add a centered capstone, or drop a top-layer corner.
  const rem = tiles.length % 3;
  if (rem === 2) {
    tiles.push({
      id: "t-cap-" + i,
      type: null,
      x: (cols * TILE - TILE) / 2,
      y: (rows * TILE - TILE) / 2,
      z: layers * 100 + 50,
      gone: false,
    });
  } else if (rem === 1) {
    tiles.pop();
  }

  const triples = tiles.length / 3;
  const typeN = Math.min(TYPE_IDS.length, Math.max(6, Math.min(12, Math.round(triples / 2) || 6)));
  const types = shuffle(TYPE_IDS, rnd).slice(0, typeN);
  const bag = [];
  let left = triples;
  types.forEach((id, idx) => {
    const n = Math.ceil(left / (types.length - idx));
    for (let k = 0; k < n * 3; k++) bag.push(id);
    left -= n;
  });
  const tokens = shuffle(bag, rnd);
  for (let t = 0; t < tiles.length; t++) tiles[t].type = tokens[t];
  return tiles;
}

export function boundsOf(tiles) {
  let maxX = 0, maxY = 0;
  for (const t of tiles) {
    if (t.gone) continue;
    maxX = Math.max(maxX, t.x + TILE);
    maxY = Math.max(maxY, t.y + TILE);
  }
  return { w: Math.max(maxX + 4, TILE * 3), h: Math.max(maxY + 4, TILE * 3) };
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

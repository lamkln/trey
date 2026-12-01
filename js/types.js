/** Twelve original token types. Shape is the main cue; color is extra. */

export const TYPES = [
  { id: "sun", color: "#ff8a2a", svg: `<circle cx="12" cy="12" r="5"/>` },
  { id: "moon", color: "#5b8def", svg: `<path d="M14 4.5a7 7 0 1 0 5.5 11.2 6 6 0 1 1-5.5-11.2z"/>` },
  { id: "leaf", color: "#3ecf6a", svg: `<path d="M12 4c6 3 8 8 8 12-4 0-9-2-12-8 2-2 4-4 4-4zm0 6v10"/>` },
  { id: "drop", color: "#2ec4d4", svg: `<path d="M12 3.5S6.5 11 6.5 15a5.5 5.5 0 0 0 11 0C17.5 11 12 3.5 12 3.5z"/>` },
  { id: "star", color: "#ffd23f", svg: `<path d="M12 3.5l2.1 6.4H21l-5.3 4 2 6.6L12 16.7 6.3 20.5l2-6.6L3 9.9h6.9z"/>` },
  { id: "tri", color: "#ff5a5a", svg: `<path d="M12 4.5l8 15H4z"/>` },
  { id: "dia", color: "#c45dff", svg: `<path d="M12 3.5 20.5 12 12 20.5 3.5 12z"/>` },
  { id: "ring", color: "#6d7cff", svg: `<circle cx="12" cy="12" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/>` },
  { id: "plus", color: "#ff7a3d", svg: `<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>` },
  { id: "bars", color: "#2eb872", svg: `<path d="M5 6h14v3H5zm0 4.5h14v3H5zm0 4.5h14v3H5z"/>` },
  { id: "chev", color: "#e85cad", svg: `<path d="M5 8l7 8 7-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "hex", color: "#1dbf9a", svg: `<path d="M12 3.5 19 8v8l-7 4.5L5 16V8z"/>` },
];

export const TYPE_IDS = TYPES.map((t) => t.id);

export const TYPE_MAP = Object.fromEntries(TYPES.map((t) => [t.id, t]));

export function iconSvg(type, size = 28) {
  const t = TYPE_MAP[type];
  if (!t) return "";
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="currentColor">${t.svg}</svg>`;
}

export function gemHTML(type, iconSize = 28) {
  const t = TYPE_MAP[type];
  if (!t) return "";
  return `<span class="gem" style="--c:${t.color}">${iconSvg(type, iconSize)}</span>`;
}

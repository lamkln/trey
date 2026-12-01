/** Twelve original token types. Color is the main cue; a small glyph is backup. */

export const TYPES = [
  { id: "sun", color: "#ff6a12", svg: `<circle cx="12" cy="12" r="4.5"/>` },
  { id: "moon", color: "#3d6fea", svg: `<path d="M14 5a6.5 6.5 0 1 0 4.8 10.4 5.5 5.5 0 1 1-4.8-10.4z"/>` },
  { id: "leaf", color: "#2dcc4e", svg: `<path d="M12 5c5 2.5 7 7 7 11-3.5 0-8-1.8-11-7.2C10 7.2 12 5 12 5zm0 5.5v9"/>` },
  { id: "drop", color: "#2ec8f0", svg: `<path d="M12 4.5S7 11 7 14.5a5 5 0 0 0 10 0C17 11 12 4.5 12 4.5z"/>` },
  { id: "star", color: "#ffc400", svg: `<path d="M12 4.2l1.7 5.1H19l-4.3 3.2 1.6 5.2L12 14.8 7.7 17.7l1.6-5.2L5 9.3h5.3z"/>` },
  { id: "tri", color: "#ee3b3b", svg: `<path d="M12 5l7.2 13.2H4.8z"/>` },
  { id: "dia", color: "#b44ae0", svg: `<path d="M12 4.5 19.5 12 12 19.5 4.5 12z"/>` },
  { id: "ring", color: "#5a4dff", svg: `<circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="2.4"/>` },
  { id: "plus", color: "#8ee22a", svg: `<path d="M10.2 5h3.6v5.2H19v3.6h-5.2V19h-3.6v-5.2H5v-3.6h5.2z"/>` },
  { id: "bars", color: "#14c9a0", svg: `<path d="M6 6.2h12v2.8H6zm0 4.4h12v2.8H6zm0 4.4h12v2.8H6z"/>` },
  { id: "chev", color: "#ee4aad", svg: `<path d="M6 8.2l6 7.6 6-7.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` },
  { id: "hex", color: "#c45a22", svg: `<path d="M12 4.2 18.5 8v8L12 19.8 5.5 16V8z"/>` },
];

export const TYPE_IDS = TYPES.map((t) => t.id);

export const TYPE_MAP = Object.fromEntries(TYPES.map((t) => [t.id, t]));

export function iconSvg(type, size = 18) {
  const t = TYPE_MAP[type];
  if (!t) return "";
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="currentColor" stroke="rgba(40,16,8,0.4)" stroke-width="1.15" paint-order="stroke fill">${t.svg}</svg>`;
}

export function gemHTML(type, iconSize = 18) {
  const t = TYPE_MAP[type];
  if (!t) return "";
  return `<span class="gem" style="--c:${t.color}"><i class="gem-body" aria-hidden="true"></i>${iconSvg(type, iconSize)}</span>`;
}

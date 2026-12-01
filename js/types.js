/** Seven color-only cubes. Original plastic-bevel art, no glyphs. */

export const TYPES = [
  { id: "yellow", color: "#f3b705", src: "./assets/cubes/yellow-128.png" },
  { id: "blue",   color: "#3276ec", src: "./assets/cubes/blue-128.png" },
  { id: "orange", color: "#ff7a16", src: "./assets/cubes/orange-128.png" },
  { id: "green",  color: "#20c72f", src: "./assets/cubes/green-128.png" },
  { id: "purple", color: "#9252e3", src: "./assets/cubes/purple-128.png" },
  { id: "cyan",   color: "#18c4f0", src: "./assets/cubes/cyan-128.png" },
  { id: "red",    color: "#f6611e", src: "./assets/cubes/red-128.png" },
];

export const TYPE_IDS = TYPES.map((t) => t.id);

export const TYPE_MAP = Object.fromEntries(TYPES.map((t) => [t.id, t]));

export function gemHTML(type, _iconSize = 18) {
  const t = TYPE_MAP[type];
  if (!t) return "";
  return `<span class="gem" style="--c:${t.color}"><img class="gem-art" src="${t.src}" alt="" draggable="false"></span>`;
}

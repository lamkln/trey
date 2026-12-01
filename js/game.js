import { TYPE_MAP, iconSvg } from "./types.js";
import {
  TILE,
  generateWave,
  isFree,
  freeTiles,
  boundsOf,
  rigBoard,
} from "./layout.js";
import { createBrain } from "./algorithm.js";
import { playRewardedAd } from "./ads.js";
import { createAudio } from "./audio.js";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const TRAY_SIZE = 7;
const brain = createBrain();
const audio = createAudio();
audio.setMuted(!!brain.store.muted);

const el = {
  menu: document.getElementById("menu"),
  play: document.getElementById("play"),
  pile: document.getElementById("pile"),
  tray: document.getElementById("tray"),
  score: document.getElementById("score"),
  best: document.getElementById("best"),
  wave: document.getElementById("wave"),
  toast: document.getElementById("toast"),
  menuBest: document.getElementById("menu-best"),
  dead: document.getElementById("overlay-dead"),
  deadSub: document.getElementById("dead-sub"),
  explain: document.getElementById("overlay-explain"),
  explainBody: document.getElementById("explain-body"),
  about: document.getElementById("overlay-about"),
  btnPlay: document.getElementById("btn-play"),
  btnAbout: document.getElementById("btn-about"),
  btnAboutClose: document.getElementById("btn-about-close"),
  btnHome: document.getElementById("btn-home"),
  btnMute: document.getElementById("btn-mute"),
  btnRestart: document.getElementById("btn-restart"),
  btnRevive: document.getElementById("btn-revive"),
  btnEnd: document.getElementById("btn-end"),
  btnWhat: document.getElementById("btn-what"),
  btnExplainClose: document.getElementById("btn-explain-close"),
  pileWrap: document.querySelector(".pile-wrap"),
};

const state = {
  screen: "menu",
  tiles: [],
  nodes: new Map(),
  tray: [],
  score: 0,
  combo: 0,
  dry: 0,
  wave: 1,
  over: false,
  busy: false,
  scale: 1,
  lastPickAt: 0,
  riggedDeath: false,
};

function format(n) {
  return Number(n || 0).toLocaleString("en-US");
}

function showScreen(name) {
  state.screen = name;
  el.menu.hidden = name !== "menu";
  el.play.hidden = name !== "play";
}

function updateMuteIcon() {
  const muted = audio.isMuted();
  el.btnMute.setAttribute("aria-label", muted ? "Unmute" : "Mute");
  el.btnMute.innerHTML = muted
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 9H5v6h4l6 4V5L9 9z"/><path d="M16 9l6 6M22 9l-6 6"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 9H5v6h4l6 4V5L9 9z"/></svg>`;
}

function refreshScores() {
  el.score.textContent = format(state.score);
  const hs = Math.max(brain.getHighScore(), state.screen === "play" ? state.score : 0);
  el.best.textContent = "Best " + format(hs);
  const stored = brain.getHighScore();
  el.menuBest.textContent = stored ? "Best " + format(stored) : "No runs yet";
  el.wave.textContent = "Wave " + state.wave;
}

function toast(text) {
  el.toast.textContent = text;
  el.toast.classList.remove("is-on");
  void el.toast.offsetWidth;
  el.toast.classList.add("is-on");
}

function rndFn() {
  return brain.run && brain.run.rnd ? brain.run.rnd : Math.random;
}

function startGame() {
  closeOverlays();
  audio.unlock();
  brain.startRun();
  state.tiles = [];
  state.nodes.clear();
  state.tray = [];
  state.score = 0;
  state.combo = 0;
  state.dry = 0;
  state.wave = 1;
  state.over = false;
  state.busy = false;
  state.riggedDeath = false;
  state.lastPickAt = 0;
  showScreen("play");
  dealWave();
  refreshScores();
  paintTray();
}

function currentPolicy() {
  return brain.policy({ trayCount: state.tray.length });
}

function dealWave() {
  const policy = currentPolicy();
  state.tiles = generateWave(state.wave, policy, rndFn());
  state.pileBounds = boundsOf(state.tiles);
  state.riggedDeath = false;
  buildPile();
  maybeRig();
  refreshFree();
  layoutPile();
}

function buildPile() {
  el.pile.innerHTML = "";
  state.nodes.clear();
  for (const tile of state.tiles) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "token";
    btn.dataset.id = tile.id;
    btn.style.background = TYPE_MAP[tile.type].color;
    btn.innerHTML = iconSvg(tile.type, 28);
    btn.style.transform = `translate3d(${tile.x}px, ${tile.y}px, 0)`;
    btn.style.zIndex = String(tile.z);
    btn.addEventListener("click", onTap, { passive: true });
    el.pile.appendChild(btn);
    state.nodes.set(tile.id, btn);
  }
}

function paintToken(tile) {
  const node = state.nodes.get(tile.id);
  if (!node || tile.gone) return;
  node.style.background = TYPE_MAP[tile.type].color;
  node.innerHTML = iconSvg(tile.type, 28);
  node.style.zIndex = String(tile.z);
  node.style.transform = `translate3d(${tile.x}px, ${tile.y}px, 0)`;
}

function refreshFree() {
  for (const tile of state.tiles) {
    if (tile.gone) continue;
    const node = state.nodes.get(tile.id);
    if (!node) continue;
    const free = isFree(tile, state.tiles);
    const next = free ? "token is-free" : "token is-buried";
    if (node.className !== next) node.className = next;
    node.disabled = !free;
    node.setAttribute("aria-label", (free ? "Play " : "Covered ") + tile.type);
  }
}

function layoutPile() {
  const b = state.pileBounds || boundsOf(state.tiles);
  const w = b.w;
  const h = b.h;
  const wrap = el.pileWrap.getBoundingClientRect();
  const pad = 8;
  const scale = Math.min(1, (wrap.width - pad * 2) / Math.max(w, 1), (wrap.height - pad * 2) / Math.max(h, 1));
  state.scale = scale;
  // Size the layout box to the scaled size so the unscaled tokens
  // cannot overflow the page and clip the tray.
  el.pile.style.width = w * scale + "px";
  el.pile.style.height = h * scale + "px";
  el.pile.style.transform = `scale(${scale})`;
  el.pile.style.transformOrigin = "top left";
}

function maybeRig() {
  const policy = currentPolicy();
  if (policy === "fair" || policy === "boost" || policy === "under_hs" || policy === "help") {
    const changed = rigBoard(state.tiles, state.tray, policy, rndFn());
    if (changed) {
      for (const t of state.tiles) if (!t.gone) paintToken(t);
    }
    return;
  }
  if (policy === "stuff" || policy === "punish_fast" || policy === "punish_over" || policy === "death") {
    const changed = rigBoard(state.tiles, state.tray, policy, rndFn());
    if (changed) {
      for (const t of state.tiles) if (!t.gone) paintToken(t);
    }
    if (policy === "death") state.riggedDeath = true;
  }
}

function trayCounts() {
  const m = {};
  for (const id of state.tray) m[id] = (m[id] || 0) + 1;
  return m;
}

function canAccept(type) {
  if (state.tray.length < TRAY_SIZE) return true;
  return (trayCounts()[type] || 0) === 2;
}

function groupedTray(tray) {
  // Keep insertion order but cluster identical types when a new one arrives.
  return tray.slice();
}

function paintTray(clearingType = null) {
  el.tray.innerHTML = "";
  for (let i = 0; i < TRAY_SIZE; i++) {
    const slot = document.createElement("div");
    slot.className = "slot";
    const type = state.tray[i];
    if (type) {
      const chip = document.createElement("div");
      chip.className = "chip" + (clearingType && type === clearingType ? " is-out" : "");
      chip.style.background = TYPE_MAP[type].color;
      chip.innerHTML = iconSvg(type, 22);
      slot.appendChild(chip);
    }
    el.tray.appendChild(slot);
  }
}

function findTile(id) {
  return state.tiles.find((t) => t.id === id);
}

function onTap(ev) {
  if (state.over || state.busy) return;
  const id = ev.currentTarget.dataset.id;
  const tile = findTile(id);
  if (!tile || tile.gone || !isFree(tile, state.tiles)) return;
  pickTile(tile);
}

function slotRect(index) {
  const slot = el.tray.children[Math.min(index, TRAY_SIZE - 1)];
  return slot ? slot.getBoundingClientRect() : el.tray.getBoundingClientRect();
}

function pickTile(tile) {
  if (!canAccept(tile.type)) {
    endRun("tray-full");
    return;
  }

  const node = state.nodes.get(tile.id);
  const from = node.getBoundingClientRect();
  const insertAt = insertIndex(tile.type);
  const dest = slotRect(Math.min(insertAt, state.tray.length));

  tile.gone = true;
  // Insert, grouping with existing same types when present.
  if (insertAt === state.tray.length) state.tray.push(tile.type);
  else state.tray.splice(insertAt, 0, tile.type);

  const t = Date.now();
  const interval = state.lastPickAt ? t - state.lastPickAt : 2000;
  state.lastPickAt = t;

  const fly = () => {
    if (!reduced && node) {
      const dx = dest.left + dest.width / 2 - (from.left + from.width / 2);
      const dy = dest.top + dest.height / 2 - (from.top + from.height / 2);
      // Convert screen delta into pile-local px (pile is scaled)
      const s = state.scale || 1;
      node.classList.add("is-flying");
      node.style.zIndex = "80";
      node.style.transform = `translate3d(${tile.x + dx / s}px, ${tile.y + dy / s}px, 0) scale(${0.72})`;
      node.style.opacity = "0.15";
    }
    const done = () => {
      if (node) node.remove();
      state.nodes.delete(tile.id);
      resolveTray(interval);
    };
    if (reduced || !node) done();
    else setTimeout(done, 200);
  };
  requestAnimationFrame(fly);
}

function insertIndex(type) {
  const last = state.tray.lastIndexOf(type);
  return last === -1 ? state.tray.length : last + 1;
}

function resolveTray(interval) {
  const counts = trayCounts();
  let cleared = null;
  for (const [type, n] of Object.entries(counts)) {
    if (n >= 3) {
      cleared = type;
      break;
    }
  }

  if (cleared) {
    paintTray(cleared);
    const next = [];
    let removed = 0;
    for (const id of state.tray) {
      if (id === cleared && removed < 3) removed += 1;
      else next.push(id);
    }
    const finish = () => {
      state.tray = next;
      paintTray();
      state.combo = state.dry === 0 && state.combo >= 1 ? state.combo + 1 : 1;
      state.dry = 0;
      const gained = (30 + 10 * Math.max(0, state.combo - 1)) * Math.max(1, state.combo);
      state.score += gained;
      if (brain.run) brain.run.score = state.score;
      brain.notePlacement({ score: state.score, combo: state.combo, lineCount: 1, interval });
      audio.clear(1);
      if (state.combo >= 2) {
        audio.combo();
        toast("Combo ×" + state.combo);
      }
      afterMove();
    };
    if (reduced) finish();
    else setTimeout(finish, 180);
  } else {
    paintTray();
    state.dry += 1;
    state.combo = 0;
    state.score += 1;
    if (brain.run) brain.run.score = state.score;
    brain.notePlacement({ score: state.score, combo: 0, lineCount: 0, interval });
    audio.place();
    afterMove();
  }
}

function remaining() {
  return state.tiles.filter((t) => !t.gone);
}

function afterMove() {
  refreshScores();
  if (!remaining().length) {
    const bonus = 200;
    state.score += bonus;
    if (brain.run) brain.run.score = state.score;
    audio.allClear();
    toast("Clear");
    state.wave += 1;
    refreshScores();
    dealWave();
    return;
  }
  maybeRig();
  refreshFree();
  // If every free token would overflow a full tray, that's a loss even before the tap.
  if (state.tray.length >= TRAY_SIZE) {
    const free = freeTiles(state.tiles);
    if (!free.length || !free.some((t) => canAccept(t.type))) {
      endRun("tray-full");
    }
  }
}

function endRun(reason) {
  if (state.over) return;
  state.over = true;
  audio.dead();
  brain.noteGameOver({ score: state.score, reason });
  refreshScores();
  el.deadSub.textContent = format(state.score) + " · best " + format(brain.getHighScore());
  el.dead.hidden = false;
}

async function revive() {
  el.dead.hidden = true;
  const ad = brain.peekAd();
  await playRewardedAd({ host: document.body, ad, muted: audio.isMuted() });
  const { bump, score } = brain.onReviveAccepted();
  state.score = score;
  state.over = false;
  state.busy = false;
  // Mercy: drop up to three tokens from the tray and un-bury some thirds.
  state.tray = state.tray.slice(0, Math.max(0, state.tray.length - 3));
  state.riggedDeath = false;
  if (brain.run) brain.run.deathDealt = false;
  paintTray();
  maybeRig();
  // Force a help-ish expose after revive
  rigBoard(state.tiles, state.tray, "help", rndFn());
  for (const t of state.tiles) if (!t.gone) paintToken(t);
  refreshFree();
  refreshScores();
  void bump;
}

function finishRun() {
  brain.onReviveDeclined();
  el.dead.hidden = true;
  showScreen("menu");
  refreshScores();
}

function showExplain() {
  const info = brain.explain();
  el.explainBody.innerHTML = info.lines
    .map((l) => `<article><h3>${escapeHtml(l.title)}</h3><p>${escapeHtml(l.body)}</p></article>`)
    .join("");
  el.explain.hidden = false;
}

function closeOverlays() {
  el.dead.hidden = true;
  el.explain.hidden = true;
  el.about.hidden = true;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[c]);
}

el.btnPlay.addEventListener("click", () => {
  audio.unlock();
  startGame();
});
el.btnAbout.addEventListener("click", () => {
  el.about.hidden = false;
});
el.btnAboutClose.addEventListener("click", () => {
  el.about.hidden = true;
});
el.btnHome.addEventListener("click", () => {
  closeOverlays();
  showScreen("menu");
  refreshScores();
});
el.btnRestart.addEventListener("click", startGame);
el.btnMute.addEventListener("click", () => {
  const next = !audio.isMuted();
  audio.setMuted(next);
  brain.setMuted(next);
  updateMuteIcon();
});
el.btnRevive.addEventListener("click", () => {
  audio.unlock();
  revive();
});
el.btnEnd.addEventListener("click", finishRun);
el.btnWhat.addEventListener("click", showExplain);
el.btnExplainClose.addEventListener("click", () => {
  el.explain.hidden = true;
});

window.addEventListener("resize", () => {
  if (state.screen === "play") layoutPile();
}, { passive: true });

brain.setVibrationOff(typeof navigator.vibrate !== "function");
refreshScores();
updateMuteIcon();
showScreen("menu");

window.__TREY__ = {
  start: startGame,
  getState() {
    return {
      screen: state.screen,
      score: state.score,
      combo: state.combo,
      over: state.over,
      wave: state.wave,
      tray: state.tray.slice(),
      remaining: remaining().length,
      free: freeTiles(state.tiles).map((t) => ({ id: t.id, type: t.type })),
      highScore: brain.getHighScore(),
      policy: brain.run ? brain.policy({ trayCount: state.tray.length }) : null,
      deathDealt: !!brain.run?.deathDealt,
    };
  },
  tap(id) {
    const tile = findTile(id);
    if (!tile) return false;
    if (state.over || state.busy) return false;
    if (!isFree(tile, state.tiles)) return false;
    pickTile(tile);
    return true;
  },
  tapFirstFree() {
    const f = freeTiles(state.tiles)[0];
    if (!f) return false;
    return this.tap(f.id);
  },
  /** Play legally until n picks or a stop. Resolves after animations. */
  async play(n = 8) {
    let picks = 0;
    let matches = 0;
    for (let i = 0; i < n; i++) {
      if (state.over) break;
      const s = this.getState();
      const choice = s.free.find((t) => canAccept(t.type)) || s.free[0];
      if (!choice) break;
      const before = state.score;
      this.tap(choice.id);
      picks += 1;
      await new Promise((r) => setTimeout(r, reduced ? 20 : 240));
      if (state.score - before > 2) matches += 1;
    }
    return { picks, matches, ...this.getState() };
  },
  fillTray() {
    // Force a full tray of mixed types for death tests (no triple).
    const ids = ["sun", "moon", "leaf", "drop", "star", "tri", "dia"];
    state.tray = ids.slice();
    paintTray();
    return this.getState();
  },
  forceDeath() {
    if (!brain.run) startGame();
    brain.store.highScore = Math.min(brain.store.highScore || 0, Math.max(0, state.score - 1));
    const hs = brain.store.highScore || 0;
    state.score = Math.max(state.score, hs + 1000);
    brain.run.score = state.score;
    brain.run.harvestArmed = true;
    brain.run.harvestEligible = true;
    brain.run.deathDealt = false;
    brain.run.gateReachedAt = Date.now() - 1;
    brain.run.extraTraysLeft = 0;
    brain.run.arm = { id: "immediate", label: "kill as soon as the gate is met", delayMs: 0 };
    this.fillTray();
    maybeRig();
    refreshFree();
    refreshScores();
    afterMove();
    return this.getState();
  },
  explain: () => brain.explain(),
  brain,
};

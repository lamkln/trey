import { TYPE_MAP, gemHTML } from "./types.js";
import {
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
const FLY_MS = 260;
const CLEAR_MS = 200;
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
  btnSettings: document.getElementById("btn-settings"),
  btnSettingsClose: document.getElementById("btn-settings-close"),
  settings: document.getElementById("overlay-settings"),
  pileWrap: document.querySelector(".pile-wrap"),
  board: document.getElementById("board"),
  stage: document.getElementById("stage"),
  fx: document.getElementById("fx"),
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

let shownScore = 0;
let scoreRaf = 0;
let lastTapId = null;
let lastTapAt = 0;
const particles = [];
let particleRaf = 0;
let fxW = 0;
let fxH = 0;
let fxDpr = 1;

function format(n) {
  return Number(n || 0).toLocaleString("en-US");
}

function haptic(pattern) {
  if (typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {}
}

function showScreen(name) {
  state.screen = name;
  el.menu.hidden = name !== "menu";
  el.play.hidden = name !== "play";
}

function updateMuteIcon() {
  const muted = audio.isMuted();
  el.btnMute.setAttribute("aria-label", muted ? "Unmute" : "Mute");
  el.btnMute.textContent = muted ? "Sound off" : "Sound on";
}

function tickScore() {
  const diff = state.score - shownScore;
  if (diff <= 0) {
    shownScore = state.score;
    scoreRaf = 0;
  } else {
    shownScore += Math.max(1, Math.ceil(diff * 0.22));
    if (shownScore >= state.score) {
      shownScore = state.score;
      scoreRaf = 0;
    } else {
      scoreRaf = requestAnimationFrame(tickScore);
    }
  }
  el.score.textContent = format(shownScore);
}

function refreshScores(animate = true) {
  const hs = Math.max(brain.getHighScore(), state.screen === "play" ? state.score : 0);
  el.best.textContent = format(hs);
  const stored = brain.getHighScore();
  el.menuBest.textContent = stored ? "Best " + format(stored) : "No runs yet";
  el.wave.textContent = "Wave " + state.wave;
  if (!animate || reduced) {
    shownScore = state.score;
    if (scoreRaf) {
      cancelAnimationFrame(scoreRaf);
      scoreRaf = 0;
    }
    el.score.textContent = format(shownScore);
    return;
  }
  if (!scoreRaf) scoreRaf = requestAnimationFrame(tickScore);
}

function comboWord(n) {
  if (n <= 1) return "Good!";
  if (n === 2) return "Great!";
  if (n === 3) return "Excellent!";
  if (n === 4) return "Amazing!";
  return "Unreal!";
}

function comboTier(n) {
  if (n <= 1) return "good";
  if (n === 2) return "great";
  if (n === 3) return "excellent";
  return "amazing";
}

function toast(text, tier = "") {
  el.toast.textContent = text;
  el.toast.className = "toast" + (tier ? " is-" + tier : "");
  requestAnimationFrame(() => {
    el.toast.classList.add("is-on");
  });
}

function sizeFx() {
  if (!el.fx || !el.stage) return;
  const r = el.stage.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  fxW = r.width;
  fxH = r.height;
  fxDpr = dpr;
  el.fx.width = Math.max(1, Math.round(r.width * dpr));
  el.fx.height = Math.max(1, Math.round(r.height * dpr));
  el.fx.style.width = r.width + "px";
  el.fx.style.height = r.height + "px";
}

function burstAt(clientX, clientY, color, n = 10) {
  if (reduced || !el.fx) return;
  const r = el.stage.getBoundingClientRect();
  const x = clientX - r.left;
  const y = clientY - r.top;
  n = Math.min(n, 12);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
    const sp = 2.2 + Math.random() * 3.4;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 1.4,
      life: 1,
      decay: 0.018 + Math.random() * 0.012,
      size: 3 + Math.random() * 3.5,
      color,
    });
  }
  if (particles.length > 36) particles.splice(0, particles.length - 36);
  if (!particleRaf) particleRaf = requestAnimationFrame(tickParticles);
}

function tickParticles() {
  const ctx = el.fx.getContext("2d");
  ctx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
  ctx.clearRect(0, 0, fxW, fxH);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.12;
    p.life -= p.decay;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + p.life * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (particles.length) particleRaf = requestAnimationFrame(tickParticles);
  else {
    ctx.clearRect(0, 0, fxW, fxH);
    particleRaf = 0;
  }
}

function shake() {
  if (reduced || !el.stage) return;
  el.stage.classList.remove("is-shake");
  requestAnimationFrame(() => {
    el.stage.classList.add("is-shake");
  });
}

function floatPts(n, clientX, clientY) {
  if (!el.stage) return;
  const r = el.stage.getBoundingClientRect();
  const d = document.createElement("div");
  d.className = "float-score";
  d.textContent = "+" + format(n);
  d.style.left = clientX - r.left + "px";
  d.style.top = clientY - r.top + "px";
  el.stage.appendChild(d);
  setTimeout(() => d.remove(), 700);
}

function rndFn() {
  return brain.run && brain.run.rnd ? brain.run.rnd : Math.random;
}

function abandonRun(reason) {
  if (!state.over && brain.run && Object.keys(brain.run).length) {
    brain.noteGameOver({ score: state.score, reason });
    state.over = true;
  }
}

function startGame() {
  abandonRun("restart");
  closeOverlays();
  audio.unlock();
  brain.startRun();
  state.tiles = [];
  state.nodes.clear();
  state.tray = [];
  state.score = 0;
  shownScore = 0;
  state.combo = 0;
  state.dry = 0;
  state.wave = 1;
  state.over = false;
  state.busy = false;
  state.riggedDeath = false;
  state.lastPickAt = 0;
  showScreen("play");
  dealWave();
  refreshScores(false);
  paintTray();
  sizeFx();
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
  requestAnimationFrame(() => layoutPile());
}

function buildPile() {
  el.pile.innerHTML = "";
  state.nodes.clear();
  for (const tile of state.tiles) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "token";
    btn.dataset.id = tile.id;
    btn.innerHTML = gemHTML(tile.type, 28);
    btn.style.transform = `translate3d(${tile.x}px, ${tile.y}px, 0)`;
    btn.style.zIndex = String(tile.z);
    btn.addEventListener("pointerdown", onTap);
    btn.addEventListener("click", onTap);
    el.pile.appendChild(btn);
    state.nodes.set(tile.id, btn);
  }
}

function paintToken(tile) {
  const node = state.nodes.get(tile.id);
  if (!node || tile.gone) return;
  node.innerHTML = gemHTML(tile.type, 28);
  node.style.zIndex = String(tile.z);
  if (!node.classList.contains("is-flying")) {
    node.style.transform = `translate3d(${tile.x}px, ${tile.y}px, 0)`;
  }
}

function refreshFree() {
  for (const tile of state.tiles) {
    if (tile.gone) continue;
    const node = state.nodes.get(tile.id);
    if (!node) continue;
    const free = isFree(tile, state.tiles);
    node.classList.toggle("is-free", free);
    node.classList.toggle("is-buried", !free);
    node.disabled = !free;
    node.setAttribute("aria-label", (free ? "Play " : "Covered ") + tile.type);
  }
}

function layoutPile() {
  const b = state.pileBounds || boundsOf(state.tiles);
  const w = b.w;
  const h = b.h;
  const wrap = el.pileWrap.getBoundingClientRect();
  const pad = 12;
  const availW = Math.max(1, wrap.width - pad * 2);
  const availH = Math.max(1, wrap.height - pad * 2);
  let scale = Math.min(availW / Math.max(w, 1), availH / Math.max(h, 1));
  if (wrap.width < 8 || wrap.height < 8) scale = 1;
  state.scale = scale;
  el.pile.style.width = w * scale + "px";
  el.pile.style.height = h * scale + "px";
  el.pile.style.transform = `scale(${scale})`;
  el.pile.style.transformOrigin = "top left";
  if (el.board) {
    const inset = 10;
    el.board.style.width = w * scale + inset * 2 + "px";
    el.board.style.height = h * scale + inset * 2 + "px";
  }
  sizeFx();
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

function pendingClearCount() {
  let rem = 0;
  for (const n of Object.values(trayCounts())) {
    if (n >= 3) rem += 3 * Math.floor(n / 3);
  }
  return rem;
}

function liveCounts() {
  const m = trayCounts();
  for (const k of Object.keys(m)) {
    if (m[k] >= 3) m[k] %= 3;
  }
  return m;
}

function canAccept(type) {
  const live = liveCounts();
  const liveLen = Object.values(live).reduce((a, b) => a + b, 0);
  if (liveLen < TRAY_SIZE) return true;
  return (live[type] || 0) === 2;
}

function ensureTraySlots() {
  if (el.tray.childElementCount === TRAY_SIZE) return;
  el.tray.innerHTML = "";
  for (let i = 0; i < TRAY_SIZE; i++) {
    const slot = document.createElement("div");
    slot.className = "slot";
    el.tray.appendChild(slot);
  }
}

function paintTray({ clearingType = null, landIndex = -1 } = {}) {
  ensureTraySlots();
  const counts = trayCounts();
  for (let i = 0; i < TRAY_SIZE; i++) {
    const slot = el.tray.children[i];
    const type = state.tray[i] || "";
    const classes = ["chip"];
    if (type && clearingType && type === clearingType) classes.push("is-out");
    if (type && landIndex === i && !clearingType) classes.push("is-land");
    if (type && !clearingType && counts[type] === 2) classes.push("is-pair");
    const className = classes.join(" ");
    if (!type) {
      if (slot.firstElementChild) slot.innerHTML = "";
      slot.dataset.type = "";
      continue;
    }
    const chip = slot.firstElementChild;
    if (!chip || slot.dataset.type !== type) {
      slot.innerHTML = "";
      const n = document.createElement("div");
      n.className = className;
      n.innerHTML = gemHTML(type, 22);
      slot.appendChild(n);
      slot.dataset.type = type;
    } else if (chip.className !== className) {
      chip.className = className;
    }
  }
}

function findTile(id) {
  return state.tiles.find((t) => t.id === id);
}

function onTap(ev) {
  if (state.over || state.busy) return;
  if (ev.type === "pointerdown" && ev.button != null && ev.button !== 0) return;
  const id = ev.currentTarget.dataset.id;
  if (ev.type === "click" && lastTapId === id && Date.now() - lastTapAt < 400) return;
  lastTapId = id;
  lastTapAt = Date.now();
  const tile = findTile(id);
  if (!tile || tile.gone || !isFree(tile, state.tiles)) return;
  pickTile(tile);
}

function slotRect(index) {
  const slot = el.tray.children[Math.min(index, TRAY_SIZE - 1)];
  return slot ? slot.getBoundingClientRect() : el.tray.getBoundingClientRect();
}

function pickTile(tile) {
  if (state.busy || state.over) return;
  if (!canAccept(tile.type)) {
    endRun("tray-full");
    return;
  }

  state.busy = true;
  const node = state.nodes.get(tile.id);
  const from = node
    ? node.getBoundingClientRect()
    : { left: 0, top: 0, width: 0, height: 0 };
  const insertAt = insertIndex(tile.type);
  const dest = slotRect(Math.min(insertAt, state.tray.length));

  tile.gone = true;
  refreshFree();
  if (insertAt === state.tray.length) state.tray.push(tile.type);
  else state.tray.splice(insertAt, 0, tile.type);

  const t = Date.now();
  const interval = state.lastPickAt ? t - state.lastPickAt : 2000;
  state.lastPickAt = t;

  if (node) node.classList.add("is-press");
  haptic(8);

  const fly = () => {
    if (!reduced && node) {
      const dx = dest.left + dest.width / 2 - (from.left + from.width / 2);
      const dy = dest.top + dest.height / 2 - (from.top + from.height / 2);
      const s = state.scale || 1;
      node.classList.add("is-flying");
      node.style.zIndex = "80";
      node.style.transform = `translate3d(${tile.x + dx / s}px, ${tile.y + dy / s}px, 0) scale(0.72)`;
      node.style.opacity = "0.15";
    }
    const done = () => {
      if (node) node.remove();
      state.nodes.delete(tile.id);
      resolveTray(interval, insertAt);
    };
    if (reduced || !node) done();
    else setTimeout(done, FLY_MS);
  };
  requestAnimationFrame(fly);
}

function insertIndex(type) {
  const last = state.tray.lastIndexOf(type);
  return last === -1 ? state.tray.length : last + 1;
}

function resolveTray(interval, insertAt) {
  const counts = trayCounts();
  let cleared = null;
  for (const [type, n] of Object.entries(counts)) {
    if (n >= 3) {
      cleared = type;
      break;
    }
  }

  if (cleared) {
    paintTray({ clearingType: cleared });
    const color = TYPE_MAP[cleared]?.color || "#ffc14a";
    el.tray.querySelectorAll(".chip.is-out").forEach((c) => {
      const r = c.getBoundingClientRect();
      burstAt(r.left + r.width / 2, r.top + r.height / 2, color, 10);
    });
    shake();
    const nextCombo = state.dry === 0 && state.combo >= 1 ? state.combo + 1 : 1;
    const gained = (30 + 10 * Math.max(0, nextCombo - 1)) * Math.max(1, nextCombo);
    haptic(nextCombo >= 3 ? [16, 24, 16, 24, 24] : [12, 30, 18]);
    const finish = () => {
      let removed = 0;
      state.tray = state.tray.filter((id) => {
        if (id === cleared && removed < 3) {
          removed += 1;
          return false;
        }
        return true;
      });
      paintTray();
      state.combo = nextCombo;
      state.dry = 0;
      state.score += gained;
      if (brain.run) brain.run.score = state.score;
      brain.notePlacement({ score: state.score, combo: state.combo, lineCount: 1, interval });
      audio.clear(state.combo);
      const tr = el.tray.getBoundingClientRect();
      floatPts(gained, tr.left + tr.width / 2, tr.top + 8);
      toast(comboWord(state.combo), comboTier(state.combo));
      afterMove();
    };
    if (reduced) finish();
    else setTimeout(finish, CLEAR_MS);
  } else {
    paintTray({ landIndex: insertAt });
    state.dry += 1;
    state.combo = 0;
    state.score += 1;
    if (brain.run) brain.run.score = state.score;
    brain.notePlacement({ score: state.score, combo: 0, lineCount: 0, interval });
    audio.place();
    const near = state.tray.length >= 6 && Object.values(trayCounts()).some((n) => n === 2);
    if (near) {
      toast("So close!", "tease");
      audio.tease();
    }
    afterMove();
  }
}

function remaining() {
  return state.tiles.filter((t) => !t.gone);
}

function afterMove() {
  try {
  refreshScores();
  if (!remaining().length) {
    const bonus = 200;
    state.score += bonus;
    if (brain.run) brain.run.score = state.score;
    audio.allClear();
    haptic([10, 20, 10, 20, 30]);
    toast("Clear", "excellent");
    const tr = el.tray.getBoundingClientRect();
    floatPts(bonus, tr.left + tr.width / 2, tr.top + 8);
    state.wave += 1;
    refreshScores();
    dealWave();
    return;
  }
  maybeRig();
  refreshFree();
  const liveLen = state.tray.length - pendingClearCount();
  if (liveLen >= TRAY_SIZE) {
    const free = freeTiles(state.tiles);
    if (!free.length || !free.some((t) => canAccept(t.type))) {
      endRun("tray-full");
    }
  }
  } finally {
    if (!state.over) state.busy = false;
  }
}

function endRun(reason) {
  if (state.over) return;
  state.over = true;
  state.busy = false;
  audio.dead();
  haptic(40);
  brain.noteGameOver({ score: state.score, reason });
  refreshScores(false);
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
  state.tray = state.tray.slice(0, Math.max(0, state.tray.length - 3));
  state.riggedDeath = false;
  if (brain.run) brain.run.deathDealt = false;
  paintTray();
  maybeRig();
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
  refreshScores(false);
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
  if (el.settings) el.settings.hidden = true;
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
if (el.btnSettings) {
  el.btnSettings.addEventListener("click", () => {
    el.settings.hidden = false;
  });
}
if (el.btnSettingsClose) {
  el.btnSettingsClose.addEventListener("click", () => {
    el.settings.hidden = true;
  });
}
el.btnHome.addEventListener("click", () => {
  abandonRun("quit");
  closeOverlays();
  showScreen("menu");
  refreshScores(false);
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

if (el.stage) {
  el.stage.addEventListener("animationend", (e) => {
    if (e.animationName === "shake") el.stage.classList.remove("is-shake");
  });
}

window.addEventListener("resize", () => {
  if (state.screen === "play") layoutPile();
}, { passive: true });

brain.setVibrationOff(typeof navigator.vibrate !== "function");
refreshScores(false);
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
      await new Promise((r) => setTimeout(r, reduced ? 20 : 520));
      if (state.score - before > 2) matches += 1;
    }
    return { picks, matches, ...this.getState() };
  },
  fillTray() {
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
    refreshScores(false);
    afterMove();
    return this.getState();
  },
  explain: () => brain.explain(),
  brain,
};

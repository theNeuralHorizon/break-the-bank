"use strict";

const $ = (id) => document.getElementById(id);
const TOOLS = { f: "Freeze it", k: "Pull the plug", d: "Run it, cut the line" };
const STATUS = {
  running: "Running", waiting: "Waiting for the lock", frozen: "Frozen",
  receipt: "Receipt printed", gaveup: "Gave up", killed: "Dead",
};
const SAVED = "break-the-bank";

let levels = [];
let level = 0;
let moves = "";
let state = null;
let replaying = 0; // the timer while a replay runs
let shared = false; // whether this play came from a link
let progress = load();

// progress[level] = {tries, moves}. moves is null until the level is solved.
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED));
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

function record(solved) {
  const before = progress[level] ?? { tries: 0, moves: null };
  if (before.moves !== null) return; // only what led to the first solution counts
  const after = { tries: before.tries + 1, moves: solved ? moves : null };
  progress = { ...progress, [level]: after };
  try {
    localStorage.setItem(SAVED, JSON.stringify(progress));
  } catch {
    // Private windows may refuse. The game still works until it is closed.
  }
}

// countPlay counts what this visitor did themselves, not what a replay did.
function countPlay(solved) {
  const bank = `bank-${level + 1}`;
  stat("played");
  stat(`${bank}-played`);
  if (!solved) return;
  stat(`${bank}-solved`);
  if (levels.every((_, i) => isSolved(i))) stat("finished-all");
}

const isSolved = (i) => typeof progress[i]?.moves === "string";

function make(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function play(at, text) {
  const answer = JSON.parse(bankPlay(at, text));
  if (answer.error) throw new Error(answer.error);
  return answer.ok;
}

function open(i, { quiet = false } = {}) {
  stopReplay();
  level = i;
  moves = "";
  shared = false;
  $("hint-text").textContent = "";
  if (!quiet) history.replaceState(null, "", "#" + (i + 1));
  render();
}

function move(letter) {
  const next = play(level, moves + letter);
  moves += letter;
  state = next;
  if (next.over && !shared) record(next.broken);
  if (!shared) countPlay(next.broken);
  render();
  if (next.over) $("verdict").focus({ preventScroll: false });
  if (next.broken) showLoss(...amounts());
}

function render() {
  state = play(level, moves);
  const now = levels[level];
  $("name").textContent = `${level + 1}. ${now.name}`;
  $("intro").textContent = now.intro;
  $("goal").textContent = goal();
  $("levels").replaceChildren(...levels.map((l, i) => {
    const button = make("button", { type: "button", textContent: i + 1, onclick: () => open(i) });
    button.setAttribute("aria-label", `Level ${i + 1}, ${l.name}${isSolved(i) ? ", solved" : ""}`);
    if (i === level) button.setAttribute("aria-current", "true");
    button.classList.toggle("solved", isSolved(i));
    return button;
  }));
  state.servers.forEach(renderServer);
  renderVault();
  $("log").replaceChildren(...state.events.map((e) => make("li", { textContent: e.text, className: e.kind })));
  $("log").scrollTop = $("log").scrollHeight;
  $("log-box").hidden = state.events.length === 0;
  $("undo").disabled = $("again").disabled = moves === "" || replaying !== 0;
  $("hint").disabled = replaying !== 0;
  $("safe").disabled = replaying !== 0 || state.broken;
  $("replay").hidden = !shared;
  renderVerdict();
  renderGuide();
}

function goal() {
  if (level === 0) return "Two $10 deposits should bring the account to $120. Make the bank end up with less.";
  if ("savings" in state.money) return "Your goal: make the two accounts add up to anything but $200.";
  return "Your goal: make the money and the receipts disagree.";
}

function renderGuide() {
  const tip = isSolved(0) || shared ? undefined : guideStep(level, moves);
  $("guide").hidden = !tip;
  $("guide").textContent = tip?.text ?? "";
  if (tip?.at !== undefined) $("server-" + tip.at).querySelector(".run").classList.add("next");
}

function renderServer(server, i) {
  const now = levels[level];
  const active = ["running", "waiting", "frozen"].includes(server.status);
  const box = $("server-" + i);
  box.className = "server " + server.status;
  const lines = make("ol", {}, ...now.lines.map((text, at) => {
    const line = make("li", {}, make("span", { textContent: text }));
    if (active && at === server.line) line.setAttribute("aria-current", "step");
    return line;
  }));
  const letter = (m) => (i === 0 ? m : m.toUpperCase());
  const idle = !active || replaying !== 0;
  const buttons = make("div", { className: "moves" },
    make("button", { type: "button", className: "run", textContent: "Run next line", disabled: idle, onclick: () => press(i, 0, letter("s")) }),
    ...[...now.tools].map((tool, at) => make("button", {
      type: "button", className: "chaos", textContent: TOOLS[tool],
      disabled: idle || (tool === "d" && !server.canDrop),
      onclick: () => press(i, at + 1, letter(tool)),
    })));
  box.replaceChildren(
    make("header", {}, make("h3", { textContent: "Server " + "AB"[i] }), make("span", { className: "status", textContent: STATUS[server.status] })),
    lines,
    make("p", { className: "memory" }, "Remembers: ", make("b", { textContent: server.memory || "nothing yet" })),
    buttons);
}

// press keeps the keyboard focus on the same button, which render replaces.
function press(server, button, letter) {
  move(letter);
  if (!state.over) $("server-" + server).querySelectorAll(".moves button")[button]?.focus();
}

function renderVault() {
  const accounts = Object.entries(state.money).sort(([a], [b]) => b.localeCompare(a));
  $("money").className = accounts.length > 1 ? "money two" : "money";
  $("money").replaceChildren(...accounts.map(([name, amount]) =>
    make("div", {}, make("strong", { textContent: "$" + amount }), make("span", { textContent: accounts.length > 1 ? name : "in the account" }))));
  const usesLock = levels[level].lines[0].startsWith("Take the lock");
  $("lock").textContent = usesLock ? (state.holder < 0 ? "Free" : "Server " + "AB"[state.holder]) : "None";
  $("receipts").textContent = state.receipts;
  $("clock").textContent = state.clock + " s";
  document.querySelector(".vault").classList.toggle("broken", state.broken);
}

// amounts returns how much money there should be, and how much there is.
function amounts() {
  const actual = Object.values(state.money).reduce((sum, amount) => sum + amount, 0);
  return [actual - state.off, actual];
}

function verdictText() {
  const off = Math.abs(state.off);
  if (state.off < 0) return `$${off} is gone`;
  return `The bank paid out $${off} too much`;
}

function renderVerdict() {
  const box = $("verdict");
  box.hidden = !state.over;
  box.className = "verdict" + (state.broken ? " broken" : "");
  if (!state.over) return;
  if (!state.broken) {
    box.replaceChildren(
      make("h3", { textContent: "The bank survived" }),
      make("p", { textContent: "The money matches the receipts. Undo a few moves, or start over and try something else." }));
    return;
  }
  const best = levels[level].best;
  const count = moves.length === best ? `You did it in ${moves.length} moves, which is the shortest way.` : `You did it in ${moves.length} moves. It can be done in ${best}.`;
  win(verdictText(), shared ? `This took ${moves.length} moves. The shortest way takes ${best}.` : count);
}

function win(title, detail) {
  const row = make("div", { className: "row" });
  const last = level === levels.length - 1;
  if (!last) row.append(make("button", { type: "button", textContent: "Next bank", onclick: () => open(level + 1) }));
  if (moves) row.append(make("button", { type: "button", textContent: "Copy a link to this replay", onclick: (e) => { stat("shared-replay"); copy(link(level, moves), e.target); } }));
  const box = $("verdict");
  box.hidden = false;
  box.className = levels[level].safe ? "verdict" : "verdict broken";
  box.replaceChildren(make("h3", { textContent: title }), ...(state.broken ? [tally(...amounts())] : []), make("p", { textContent: levels[level].lesson }), make("p", { textContent: detail }), row);
  if (levels.every((_, i) => isSolved(i))) box.append(...score(row));
}

function callItSafe() {
  const now = levels[level];
  if (!now.safe) {
    if (!state.over) record(false);
    countPlay(false);
    $("hint-text").textContent = "It can be broken. " + now.hint;
    return;
  }
  record(true);
  countPlay(true);
  render();
  win("Correct. This one holds", `We tried ${now.best.toLocaleString("en")} different attacks, using each tool up to twice. None of them worked.`);
  $("verdict").focus();
}

const link = (i, text) => `${location.origin}${location.pathname}#${i + 1}${text ? "." + text : ""}`;

async function copy(text, button) {
  const label = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    window.prompt("Copy this:", text);
  }
  setTimeout(() => { button.textContent = label; }, 1500);
}

// score returns the final result, and adds its buttons to row.
function score(row) {
  const mark = (tries) => (tries === 1 ? "🟩" : tries <= 3 ? "🟨" : "🟥");
  const marks = levels.map((_, i) => mark(progress[i].tries)).join("");
  const first = levels.filter((_, i) => progress[i].tries === 1).length;
  const text = `Break the Bank ${levels.length}/${levels.length}\n${marks}\n${first} on the first try\n${link(0, "")}`;
  row.append(
    make("button", { type: "button", textContent: "Copy my score", onclick: (e) => { stat("shared-score"); copy(text, e.target); } }),
    make("button", { type: "button", textContent: "Save my score as a picture", onclick: () => { stat("shared-score"); picture(first); } }));
  return [make("pre", { textContent: `${marks}\nAll ${levels.length} solved, ${first} on the first try` })];
}

const TRY_COLOURS = ["#5fd39a", "#ffd166", "#ff7fb4"];

// picture draws a 1200 by 630 card, the size that social sites show.
function picture(first) {
  const canvas = make("canvas", { width: 1200, height: 630 });
  const c = canvas.getContext("2d");
  c.fillStyle = "#123f36";
  c.fillRect(0, 0, 1200, 630);
  c.save();
  c.translate(960, 315);
  c.scale(3.6, 3.6);
  c.strokeStyle = "#3c7a67";
  c.lineWidth = 0.6;
  for (const d of rosettePaths()) c.stroke(new Path2D(d));
  c.restore();
  c.fillStyle = "#e9f5ec";
  c.font = "800 104px Rokkitt, Rockwell, Georgia, serif";
  c.fillText("Break the Bank", 70, 170);
  c.font = "600 42px 'Familjen Grotesk', 'Segoe UI', sans-serif";
  c.fillText(`I solved all ${levels.length} banks, ${first} on the first try.`, 70, 250);
  levels.forEach((_, i) => {
    const tries = progress[i].tries;
    c.fillStyle = TRY_COLOURS[tries === 1 ? 0 : tries <= 3 ? 1 : 2];
    c.fillRect(70 + i * 96, 320, 80, 80);
    c.fillStyle = "#123f36";
    c.fillText(i + 1, 98 + i * 96, 375);
  });
  c.fillStyle = "#e9f5ec";
  c.fillText("Can you make the money disappear?", 70, 500);
  canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    make("a", { href: url, download: "break-the-bank.png" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

// rosettePaths draws the kind of engraving that banknotes have.
function rosettePaths() {
  return [[62, 26, 12], [46, 22, 9], [84, 9, 24]].map(([radius, wave, petals]) => {
    const points = [];
    for (let i = 0; i <= 1440; i++) {
      const a = (i / 1440) * Math.PI * 2 * 5;
      const r = radius + wave * Math.sin((petals / 5) * a);
      points.push(`${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`);
    }
    return "M" + points.join("L") + "Z";
  });
}

function stopReplay() {
  clearTimeout(replaying);
  replaying = 0;
}

// replay plays someone else's moves, one at a time.
function replay(i, text) {
  open(i, { quiet: true });
  shared = true;
  stat("watched-replay");
  const next = () => {
    if (moves.length === text.length) {
      stopReplay();
      render();
      if (state.broken) showLoss(...amounts());
      return;
    }
    moves = text.slice(0, moves.length + 1);
    replaying = setTimeout(next, 750);
    render();
  };
  replaying = setTimeout(next, 900);
  render();
}

// follow opens what the address says: #3 is a level, #3.ssf is a replay.
function follow() {
  const [, number, text] = /^#([1-9])(?:\.([a-zA-Z]{1,200}))?$/.exec(location.hash) ?? [];
  const i = Number(number) - 1;
  if (!(i in levels)) return open(0, { quiet: true });
  if (!text) return open(i, { quiet: true });
  try {
    play(i, text);
  } catch {
    open(i);
    $("hint-text").textContent = "That replay link does not work, so here is the level instead.";
    return;
  }
  replay(i, text);
}

globalThis.bankReady = () => {
  levels = JSON.parse(bankLevels()).ok;
  $("rosette").replaceChildren(...rosettePaths().map((d) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    return path;
  }));
  for (const id of ["goal", "floor", "tools"]) $(id).hidden = false;
  $("undo").onclick = () => { moves = moves.slice(0, -1); shared = false; render(); };
  $("again").onclick = () => open(level);
  $("play-it").onclick = () => open(level);
  $("hint").onclick = () => { $("hint-text").textContent = levels[level].hint; };
  $("safe").onclick = callItSafe;
  setUpSound($("sound"));
  window.addEventListener("hashchange", follow);
  follow();
};

async function boot() {
  const go = new Go();
  const { instance } = await WebAssembly.instantiateStreaming(fetch("bank.wasm"), go.importObject);
  await go.run(instance);
}

boot().catch((error) => {
  console.error(error);
  stat("failed-to-load");
  $("name").textContent = "The bank did not open";
  $("intro").textContent = "The game could not load. Check your connection and reload the page.";
});

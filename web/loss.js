"use strict";

const LOSS_MS = 1100;
const NOTES = 14;
const SOUND_SAVED = "break-the-bank-sound";
const calm = matchMedia("(prefers-reduced-motion: reduce)");

let audio = null;
let soundOn = false;

// tally shows what the receipts add up to next to what the vault holds.
function tally(expected, actual) {
  const cell = (label, amount, className) => {
    const box = document.createElement("div");
    const name = document.createElement("dt");
    const value = document.createElement("dd");
    name.textContent = label;
    value.textContent = "$" + amount;
    value.className = className;
    box.append(name, value);
    return box;
  };
  const list = document.createElement("dl");
  list.className = "tally";
  list.append(cell("There should be", expected, "expected"), cell("There is", actual, "actual"));
  return list;
}

// showLoss counts from the right amount to the real one while banknotes fly
// out of the vault. The final amount is already on the page without it.
function showLoss(expected, actual) {
  if (soundOn) playLoss();
  if (calm.matches) return;
  const value = document.querySelector(".tally .actual");
  const start = performance.now();
  const tick = (now) => {
    const part = Math.min(1, Math.max(0, (now - start) / LOSS_MS));
    value.textContent = "$" + Math.round(expected + (actual - expected) * part);
    if (part < 1 && value.isConnected) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // A hidden tab gets no animation frames, and must not be left on a wrong amount.
  setTimeout(() => { value.textContent = "$" + actual; }, LOSS_MS + 50);
  throwNotes(document.getElementById("money").getBoundingClientRect());
}

function throwNotes(from) {
  for (let i = 0; i < NOTES; i++) {
    const note = document.createElement("span");
    note.className = "banknote";
    note.setAttribute("aria-hidden", "true");
    note.textContent = "$";
    note.style.left = from.left + from.width / 2 - 22 + "px";
    note.style.top = from.top + from.height / 2 - 11 + "px";
    document.body.append(note);
    const across = (i / (NOTES - 1) - 0.5) * Math.min(innerWidth, 900);
    const up = 60 + ((i * 37) % 90);
    const turn = (i % 2 ? 1 : -1) * (200 + ((i * 53) % 260));
    note.animate([
      { transform: "none", opacity: 1 },
      { transform: `translate(${across * 0.5}px, ${-up}px) rotate(${turn * 0.4}deg)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${across}px, ${innerHeight * 0.6}px) rotate(${turn}deg)`, opacity: 0 },
    ], { duration: LOSS_MS + 500, delay: i * 25, easing: "ease-in", fill: "both" }).finished
      .catch(() => {}) // cancelled, so there is only the note to remove
      .then(() => note.remove());
  }
}

// playLoss is a falling run of short notes, made here so there is no file to load.
function playLoss() {
  audio ??= new AudioContext();
  audio.resume();
  [784, 659, 523, 392, 262].forEach((pitch, i) => {
    const at = audio.currentTime + i * 0.13;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = "triangle";
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.18, at + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    tone.connect(volume).connect(audio.destination);
    tone.start(at);
    tone.stop(at + 0.25);
  });
}

function setUpSound(button) {
  const show = () => {
    button.textContent = soundOn ? "Turn sound off" : "Turn sound on";
  };
  try {
    soundOn = localStorage.getItem(SOUND_SAVED) === "on";
  } catch {
    soundOn = false; // private windows may refuse
  }
  button.onclick = () => {
    soundOn = !soundOn;
    try {
      localStorage.setItem(SOUND_SAVED, soundOn ? "on" : "off");
    } catch {
      // The choice still lasts until the page is closed.
    }
    show();
  };
  show();
}

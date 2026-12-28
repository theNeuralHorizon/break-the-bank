"use strict";

// SITE is the name in https://NAME.goatcounter.com, where the numbers are
// shown. While it is empty, nothing is loaded and nothing is counted.
const SITE = "kshitijbetwal";

// One fixed version. The browser refuses it if the file ever changes.
const COUNTER = "https://gc.zgo.at/count.v5.js";
const COUNTER_HASH = "sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ";

const counted = new Set();
let waiting = []; // events from before the counter arrived
let counterState = "off"; // off, loading or ready

function startStats(site) {
  if (!/^[a-z0-9-]+$/.test(site)) return;
  counterState = "loading";
  // The query stays out of the path, so tagged links count as the same page.
  globalThis.goatcounter = { path: location.pathname };
  const script = document.createElement("script");
  script.async = true;
  script.src = COUNTER;
  script.integrity = COUNTER_HASH;
  script.crossOrigin = "anonymous";
  script.dataset.goatcounter = `https://${site}.goatcounter.com/count`;
  script.onload = () => {
    counterState = "ready";
    waiting.forEach(send);
    waiting = [];
  };
  script.onerror = () => { // an ad blocker, most likely
    counterState = "off";
    waiting = [];
  };
  document.head.append(script);
}

function send(name) {
  try {
    globalThis.goatcounter.count({ path: name, title: name, event: true });
  } catch {
    // Counting must never stop the game.
  }
}

// stat counts one thing a visitor did, once per page load.
function stat(name) {
  if (counterState === "off" || counted.has(name)) return;
  counted.add(name);
  if (counterState === "ready") send(name);
  else waiting = [...waiting, name];
}

startStats(SITE);

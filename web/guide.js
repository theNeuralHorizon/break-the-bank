"use strict";

const BOTH_READ = "Both remember $100, and each is about to add $10 to it. Finish both servers and watch the account.";

// GUIDE talks a new player through the first level. The key is the moves so
// far, and "at" is the server whose button to point at.
const GUIDE = {
  "": { at: 0, text: "Press “Run next line” on server A. It will read the balance." },
  s: { at: 1, text: "A remembers $100. Before A writes, let server B read the balance too." },
  S: { at: 0, text: "B remembers $100. Before B writes, let server A read the balance too." },
  sS: { text: BOTH_READ },
  Ss: { text: BOTH_READ },
  ss: { text: "A finished before B started, so B will read the new balance. Undo, and let B read before A writes." },
  SS: { text: "B finished before A started, so A will read the new balance. Undo, and let A read before B writes." },
};

const guideStep = (level, moves) => (level === 0 ? GUIDE[moves] : undefined);

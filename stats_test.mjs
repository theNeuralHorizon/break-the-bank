import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const file = readFileSync(new URL("web/stats.js", import.meta.url), "utf8");
const source = file.replace(/^const SITE = ".*";$/m, 'const SITE = "";'); // each test picks its own

// page runs stats.js in a pretend browser. sent is what the counter was told.
function page(site) {
  const scripts = [];
  const sent = [];
  const context = vm.createContext({
    location: { pathname: "/break-the-bank/" },
    document: { createElement: () => ({ dataset: {} }), head: { append: (s) => scripts.push(s) } },
  });
  vm.runInContext(source, context);
  vm.runInContext("startStats", context)(site);
  const arrive = (count = (vars) => sent.push(vars.path)) => {
    context.goatcounter.count = count;
    scripts[0].onload();
  };
  return { context, scripts, sent, arrive, stat: vm.runInContext("stat", context) };
}

test("nothing is loaded or kept without a site", () => {
  const p = page("");
  p.stat("played");
  assert.equal(p.scripts.length, 0);
  assert.equal(p.context.goatcounter, undefined);
});

test("the counter is a fixed version with a checksum", () => {
  const [script] = page("mybank").scripts;
  assert.equal(script.dataset.goatcounter, "https://mybank.goatcounter.com/count");
  assert.match(script.src, /^https:\/\/gc\.zgo\.at\/count\.v\d+\.js$/);
  assert.match(script.integrity, /^sha384-/);
  assert.equal(script.crossOrigin, "anonymous");
});

test("a site name cannot change the address", () => {
  for (const bad of ["a.b", "a/b", "evil.com/", "A b"]) assert.equal(page(bad).scripts.length, 0, bad);
});

test("the page address is counted without its query", () => {
  assert.equal(page("mybank").context.goatcounter.path, "/break-the-bank/");
});

test("events from before the counter arrives are sent once it does", () => {
  const p = page("mybank");
  p.stat("played");
  assert.deepEqual(p.sent, []);
  p.arrive();
  p.stat("bank-1-solved");
  assert.deepEqual(p.sent, ["played", "bank-1-solved"]);
});

test("each event is sent once per page load", () => {
  const p = page("mybank");
  p.stat("played");
  p.arrive();
  p.stat("played");
  assert.deepEqual(p.sent, ["played"]);
});

test("a failing counter never reaches the game", () => {
  const p = page("mybank");
  p.stat("played");
  p.arrive(() => { throw new Error("storage is blocked"); });
  p.stat("bank-1-solved");
});

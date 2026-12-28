# Break the Bank

[![ci](https://github.com/theNeuralHorizon/break-the-bank/actions/workflows/ci.yml/badge.svg)](https://github.com/theNeuralHorizon/break-the-bank/actions/workflows/ci.yml)

A browser game where you are the thing that goes wrong.

A bank runs on two servers. You choose which one runs next, and you can freeze it, pull its plug or cut its line. Make the money disappear. There are seven banks, and each one fixes the hole you used in the last.

**Play it: https://theneuralhorizon.github.io/break-the-bank/**

![A replay of level 2: server A is frozen after it reads $100, server B reads $100 too, and both write $110](docs/level-2.gif)

That replay gives away level 2. The other six are yours.

You don't need to know how to code. If you do, these are real bugs: lost updates, locks that run out, checks that go stale, half-finished transfers and double charges.

## Nothing is scripted

The servers are real Go code, compiled to WebAssembly. Each move runs one line of it against a simulated lock service and database from [leaselie](https://github.com/theNeuralHorizon/leaselie), a library that finds these bugs in real programs. That is why any order of moves works, including ones I never thought of.

The tests play every level by trying every order of moves, with each tool used up to twice. This is how the game knows the shortest way to break a bank, and how it checks the bank that is said to hold. That is a check within that limit, not a proof.

## Run it

You need Go 1.26 and any static file server.

```bash
sh build.sh
python -m http.server 8123 --bind 127.0.0.1 --directory web
```

Then open http://localhost:8123.

```bash
go test ./...
node --test stats_test.mjs
```

## How it fits together

| File | What it does |
|---|---|
| `programs.go` | The code each bank runs |
| `levels.go` | The text, tools and shortest solution of each level |
| `game.go` | Plays a list of moves and says who lost money |
| `cmd/wasm` | Lets the page call the engine |
| `web/` | The page, with no framework |

A game is only a string of moves. Undo removes the last letter, and a replay link holds the whole string.

Want to add a bank? See [CONTRIBUTING.md](CONTRIBUTING.md).

## Limits

- Two servers, one lock and one database. The lock service and the database never fail.
- Your progress stays in your browser, and there are no accounts. The fonts come from Google Fonts.
- Visits and plays are counted with [GoatCounter](https://www.goatcounter.com/help/gdpr): country, browser, screen size, the site you came from, and which banks were played and solved. It sets no cookies and does not store IP addresses. If you host your own copy, change `SITE` in `web/stats.js` to your GoatCounter name, or empty it to count nothing.

## Thanks

- [The Deadlock Empire](https://deadlockempire.github.io/), which did this for threads inside one computer.
- Martin Kleppmann, whose [article on distributed locks](https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html) has the frozen server and the numbered tickets.

MIT licensed.

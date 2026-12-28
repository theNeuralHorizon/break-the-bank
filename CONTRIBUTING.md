# Contributing

The most useful thing you can bring is a new bank, or a report of where you got stuck.

## Add a bank

1. **Pick one real bug.** Each bank should fix the last one's hole and leave exactly one new one.
2. **Write its program** in `programs.go`. It is ordinary Go that calls the simulated lock and vault. Start from the program closest to yours.
3. **Add it to `Levels`** in `levels.go`. `Lines` is the text that players see, so keep it in step with the program. `Tools` lists the attacks allowed: `f` freezes a server, `k` pulls its plug, `d` cuts its line.
4. **Run the tests.** They try every order of moves, with each tool used up to twice, and tell you the shortest way to break it. Put that number in `Best`.

```bash
go test -v -run TestLevels .
```

If a bank is meant to hold, set `Safe` to true. `Best` is then the number of plays the tests tried.

A replay link has one digit for the level, so there is room for nine.

## Before you open a pull request

```bash
gofmt -l .
go vet ./...
go test ./...
node --test stats_test.mjs
sh build.sh
```

Then play your bank in a browser, on a narrow window too. The README says how to start it.

## Writing for players

Many of them have never written code. Say what happens to the money, not what the code does. The hint should point at the hole without naming it.

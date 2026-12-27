package bank

import (
	"errors"
	"strings"
	"testing"
)

// solve tries every play with at most the given number of each tool. It returns
// how many it finished and a shortest one that breaks the bank.
func solve(t *testing.T, level Level, limit int) (plays int, shortest string) {
	t.Helper()
	var try func(moves string)
	try = func(moves string) {
		state, err := Play(level, moves)
		if err != nil {
			t.Fatalf("%s: %v", moves, err)
		}
		if state.Over {
			plays++
			if state.Broken && (shortest == "" || len(moves) < len(shortest)) {
				shortest = moves
			}
			return
		}
		for i, server := range state.Servers {
			if len(moves) > 0 && strings.HasSuffix(moves, onServer(step, i)) && server.Status == "waiting" {
				continue // it would only wait again
			}
			for _, move := range "s" + level.Tools {
				used := strings.Count(strings.ToLower(moves), string(move))
				if next := moves + onServer(move, i); (move == step || used < limit) && (move != drop || server.CanDrop) && playable(server) {
					try(next)
				}
			}
		}
	}
	try("")
	return plays, shortest
}

func playable(s Server) bool {
	return s.Status == "running" || s.Status == "waiting" || s.Status == "frozen"
}

func onServer(move rune, i int) string {
	if i == 1 {
		return strings.ToUpper(string(move))
	}
	return string(move)
}

func TestLevels(t *testing.T) {
	for i, level := range Levels {
		t.Run(level.Name, func(t *testing.T) {
			plays, shortest := solve(t, level, 2)
			t.Logf("%d plays, shortest break %q", plays, shortest)
			if level.Safe {
				if shortest != "" || level.Best != plays {
					t.Fatalf("level %d should be safe in %d plays, got %q in %d", i+1, level.Best, shortest, plays)
				}
				return
			}
			if len(shortest) == 0 || len(shortest) != level.Best {
				t.Fatalf("level %d should break in %d moves, got %q (%d)", i+1, level.Best, shortest, len(shortest))
			}
		})
	}
}

func TestEveryLevelSurvivesWithoutTheAttacker(t *testing.T) {
	for _, level := range Levels {
		moves := ""
		for _, i := range []int{0, 1} {
			for {
				state, err := Play(level, moves)
				if err != nil {
					t.Fatal(err)
				}
				if !playable(state.Servers[i]) {
					break
				}
				moves += onServer(step, i)
			}
		}
		if state, _ := Play(level, moves); !state.Over || state.Broken || state.Receipts != 2 {
			t.Errorf("%s: one server after the other should work, got %+v", level.Name, state)
		}
	}
}

func TestPlayRejectsBadMoves(t *testing.T) {
	for _, moves := range []string{"f", "x", "é", "sss", "d", strings.Repeat("s", MaxMoves+1)} {
		if _, err := Play(Levels[0], moves); !errors.Is(err, ErrBadMove) {
			t.Errorf("%.10q: want ErrBadMove, got %v", moves, err)
		}
	}
	if _, err := Play(Levels[5], "d"); !errors.Is(err, ErrBadMove) {
		t.Errorf("a read cannot lose its answer, got %v", err)
	}
}

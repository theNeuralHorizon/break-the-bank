// Package bank is the game: a bank with two servers, and a player who decides
// what goes wrong. Every play is run by leaselie, so nothing here is scripted.
package bank

import (
	"errors"
	"fmt"
	"strconv"

	"github.com/theNeuralHorizon/leaselie"
)

// MaxMoves is the longest play that is accepted.
const MaxMoves = 200

// A play is a string of moves. Lower case is server A, upper case server B.
const (
	step   = 's' // run the next line
	freeze = 'f' // stop until the lock has expired
	kill   = 'k' // stop for good
	drop   = 'd' // run the next line, but lose the answer
)

var names = [2]string{"A", "B"}

// Server is what the player sees of one server.
type Server struct {
	Line    int    `json:"line"`    // the line it runs next
	Memory  string `json:"memory"`  // what it remembers
	Status  string `json:"status"`  // running, waiting, frozen, receipt, gaveup or killed
	CanDrop bool   `json:"canDrop"` // whether the next line's answer can be lost
}

// Event is one line of the log.
type Event struct {
	Server int    `json:"server"`
	Text   string `json:"text"`
	Kind   string `json:"kind"` // step, chaos or refused
}

// State is the bank after some moves.
type State struct {
	Servers  [2]Server      `json:"servers"`
	Money    map[string]int `json:"money"`
	Holder   int            `json:"holder"` // who the lock service says has the lock, or -1
	Events   []Event        `json:"events"`
	Over     bool           `json:"over"`
	Broken   bool           `json:"broken"`
	Off      int            `json:"off"` // how much money is there, less how much there should be
	Clock    int            `json:"clock"`
	Receipts int            `json:"receipts"`
}

// run is one play in progress.
type run struct {
	level Level
	state State
	sim   *leaselie.Sim
}

// ErrBadMove means a play has a move that the level does not allow.
var ErrBadMove = errors.New("move not allowed")

// Play runs the moves on a level from the start.
func Play(level Level, moves string) (State, error) {
	if len(moves) > MaxMoves {
		return State{}, fmt.Errorf("%d moves: %w", len(moves), ErrBadMove)
	}
	r := &run{level: level, state: State{Holder: -1, Events: []Event{}}}
	for i := range r.state.Servers {
		r.state.Servers[i].Status = "running"
	}
	r.sim = leaselie.NewSim(level.start, r.client(0), r.client(1))
	defer r.sim.Close()
	for at, move := range moves {
		if err := r.move(move); err != nil {
			return State{}, fmt.Errorf("move %d: %w", at+1, err)
		}
	}
	r.judge()
	return r.state, nil
}

func (r *run) client(i int) leaselie.Client {
	return func(n *leaselie.Node) error {
		return r.level.program(&teller{Node: n, run: r, id: i})
	}
}

func (r *run) move(move rune) error {
	i := 0
	if move >= 'A' && move <= 'Z' {
		i, move = 1, move-'A'+'a'
	}
	s := &r.state.Servers[i]
	if r.sim.Done(i) {
		return fmt.Errorf("server %s has finished: %w", names[i], ErrBadMove)
	}
	if move != step && !r.level.allows(move) {
		return fmt.Errorf("%q: %w", move, ErrBadMove)
	}
	switch move {
	case step:
		s.Status = "running"
		r.sim.Step(i)
	case drop:
		if !s.CanDrop {
			return fmt.Errorf("there is no answer to lose: %w", ErrBadMove)
		}
		s.Status = "running"
		r.log(i, "chaos", "You cut the line before the answer gets back.")
		r.sim.StepWithoutReply(i)
	case freeze:
		r.log(i, "chaos", "You freeze server %s. The lock's 10 seconds run out.", names[i])
		r.sim.Pause(i)
		s.Status = "frozen"
		r.state.Holder = -1
	case kill:
		r.log(i, "chaos", "You pull the plug on server %s.", names[i])
		r.sim.Crash(i)
		s.Status = "killed"
		r.state.Holder = -1
	default:
		return fmt.Errorf("%q: %w", move, ErrBadMove)
	}
	if r.sim.Done(i) && s.Status != "killed" {
		s.CanDrop = false
		if err := r.sim.Outcome().Errs[i]; err != nil {
			s.Status = "gaveup"
			r.log(i, "refused", "Server %s gives up. No receipt.", names[i])
		} else {
			s.Status = "receipt"
			r.log(i, "step", "Server %s prints a receipt.", names[i])
		}
	}
	return nil
}

func (r *run) log(i int, kind, format string, args ...any) {
	r.state.Events = append(r.state.Events, Event{i, fmt.Sprintf(format, args...), kind})
}

// judge compares the money with the receipts.
func (r *run) judge() {
	out := r.sim.Outcome()
	r.state.Clock = int(r.sim.Now().Seconds())
	r.state.Money = r.level.money(out.Values)
	r.state.Over = r.sim.Done(0) && r.sim.Done(1)
	unsure := 0
	for i := range r.state.Servers {
		switch r.state.Servers[i].Status {
		case "receipt":
			r.state.Receipts++
		case "killed":
			unsure++
		}
	}
	if r.state.Over {
		r.state.Off = r.level.off(r.state.Money, r.state.Receipts, unsure)
		r.state.Broken = r.state.Off != 0
	}
}

// teller is the part of a server that the level's program uses. It keeps what
// the player sees up to date.
type teller struct {
	*leaselie.Node
	run *run
	id  int
}

// at says which line comes next, and whether its answer can be lost.
func (t *teller) at(line int, canDrop bool) {
	s := &t.run.state.Servers[t.id]
	s.Line, s.CanDrop = line, canDrop
}

func (t *teller) remember(format string, args ...any) {
	t.run.state.Servers[t.id].Memory = fmt.Sprintf(format, args...)
}

func (t *teller) say(kind, format string, args ...any) {
	t.run.log(t.id, kind, "Server "+names[t.id]+" "+format, args...)
}

func dollars(text string) int {
	n, err := strconv.Atoi(text)
	if err != nil {
		panic("the bank holds " + strconv.Quote(text) + ", which is not money")
	}
	return n
}

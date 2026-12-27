package bank

import (
	"fmt"
	"strings"
)

// Level is one version of the bank's software.
type Level struct {
	Name   string   `json:"name"`
	Intro  string   `json:"intro"`
	Lines  []string `json:"lines"`
	Tools  string   `json:"tools"` // the moves allowed besides stepping
	Hint   string   `json:"hint"`
	Lesson string   `json:"lesson"`
	// Safe levels cannot be broken. The solver in the tests checks this.
	Safe bool `json:"safe"`
	// Best is the fewest moves that break it, or the number of plays the solver
	// tried if it is safe.
	Best int `json:"best"`

	start   map[string]string
	program func(*teller) error
}

func (l Level) allows(move rune) bool { return strings.ContainsRune(l.Tools, move) }

// money returns every account in dollars.
func (l Level) money(values map[string]string) map[string]int {
	money := map[string]int{}
	for account := range l.start {
		amount, _, _ := strings.Cut(values[account], " ")
		money[account] = dollars(amount)
	}
	return money
}

// off returns how much money there is, less how much there should be. A server
// that was killed gave no receipt, so its deposit may be in or not.
func (l Level) off(money map[string]int, receipts, killed int) int {
	if _, ok := money["savings"]; ok {
		return money["savings"] + money["checking"] - 200
	}
	extra := money["balance"] - 100 - 10*receipts
	if extra >= 0 && extra <= 10*killed {
		return 0
	}
	return extra
}

func balance() map[string]string { return map[string]string{"balance": "100"} }

// Levels are the levels in order.
var Levels = []Level{
	{
		Name:    "No lock",
		Intro:   "Two customers each pay $10 into the same account, at two servers. It holds $100 now. You choose which server runs next.",
		Lines:   []string{"Read the balance", "Write the balance + $10"},
		Hint:    "Both servers can read the same balance.",
		Lesson:  "Both servers read $100, so both wrote $110. The second write erased the first deposit, and both customers have a receipt.",
		Best:    4,
		start:   balance(),
		program: noLock,
	},
	{
		Name:    "A lock",
		Intro:   "Now a server must hold the lock to touch the money. If a server disappears, its lock runs out after 10 seconds, so the bank never gets stuck. You can now freeze a server for that long.",
		Lines:   []string{"Take the lock", "Read the balance", "Write the balance + $10", "Give the lock back"},
		Tools:   "f",
		Hint:    "A frozen server does not know that it was frozen.",
		Lesson:  "The frozen server woke up and carried on as if the lock were still its own. Real servers freeze like this when they clean up memory or their machine is suspended.",
		Best:    9,
		start:   balance(),
		program: locked,
	},
	{
		Name:    "Check the lock first",
		Intro:   "The engineers noticed. A server now asks if it still has the lock right before it writes, and gives up if it does not.",
		Lines:   []string{"Take the lock", "Read the balance", "Still my lock? If not, give up", "Write the balance + $10", "Give the lock back"},
		Tools:   "f",
		Hint:    "How long is the answer to that question true?",
		Lesson:  "The answer was true when it was given. You froze the server between the check and the write, and there is always a gap there.",
		Best:    11,
		start:   balance(),
		program: checked,
	},
	{
		Name:    "Numbered tickets",
		Intro:   "Each lock now comes with a ticket, and the numbers only go up. The vault remembers the highest ticket it was shown with a write, and refuses any write with a lower one.",
		Lines:   []string{"Take the lock and a ticket", "Read the balance", "Write the balance + $10, show the ticket", "Give the lock back"},
		Tools:   "f",
		Hint:    "The vault only sees a ticket when a server writes.",
		Lesson:  "The old ticket reached the vault first, so there was nothing newer to compare it with. The fix is to show the ticket when reading, too.",
		Best:    9,
		start:   balance(),
		program: ticketed,
	},
	{
		Name:    "Move the money",
		Intro:   "Tickets are now shown for every read and write. Each server moves $50 from savings to checking, so the two accounts must always add up to $200. Freezing no longer helps you, so here is a new tool: pull the plug.",
		Lines:   []string{"Take the lock and a ticket", "Read savings", "Read checking", "Take $50 out of savings", "Put $50 into checking", "Give the lock back"},
		Tools:   "k",
		Hint:    "Where is the $50 between line 4 and line 5?",
		Lesson:  "The server died after it took the money out and before it put it back in. No lock can help with that. Both changes have to happen in one step, or not at all.",
		Best:    6,
		start:   map[string]string{"savings": "100", "checking": "100"},
		program: transfer,
	},
	{
		Name:    "Try again",
		Intro:   "No more locks. The vault accepts a write only if the balance has not changed since that server read it. If a write fails, the server starts again. You can now cut the line, so that a write happens but the server never hears about it.",
		Lines:   []string{"Read the balance", "Write the balance + $10 if it has not changed. If that fails, go to line 1"},
		Tools:   "d",
		Hint:    "What does a server do when it hears nothing?",
		Lesson:  "The deposit went in, but the server heard nothing and paid it in again. This is how people get charged twice.",
		Best:    6,
		start:   balance(),
		program: retry,
	},
	{
		Name:    "Signed deposits",
		Intro:   "Every deposit is now signed in the same write. A server that starts again first looks for its own signature. You have every tool. Can this one be broken?",
		Lines:   []string{"Read the balance. If my signature is there, print the receipt", "Write the balance + $10 and my signature if nothing has changed. If that fails, go to line 1"},
		Tools:   "fkd",
		Hint:    "Not every bank can be broken.",
		Lesson:  "A write based on an old balance is refused, and a repeated deposit is recognised by its signature.",
		Safe:    true,
		Best:    35674,
		start:   balance(),
		program: signed,
	},
}

func init() {
	if len(Levels) > 9 {
		panic(fmt.Sprintf("%d levels, but a replay link has one digit for it", len(Levels)))
	}
}

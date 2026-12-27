package bank

import (
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/theNeuralHorizon/leaselie"
)

const lockTime = 10 * time.Second

// lock tries line until the lock is free.
func (t *teller) lock(line int) leaselie.Lease {
	for {
		t.at(line, false)
		lease, err := t.TryAcquire("lock", lockTime)
		if err == nil {
			t.run.state.Holder = t.id
			t.say("step", "takes the lock.")
			return lease
		}
		t.run.state.Servers[t.id].Status = "waiting"
		t.say("step", "waits. The lock is taken.")
	}
}

func (t *teller) unlock(line int, lease leaselie.Lease) {
	t.at(line, false)
	t.Release(lease)
	if t.run.state.Holder == t.id {
		t.run.state.Holder = -1
	}
	t.say("step", "gives the lock back.")
}

// noLock reads and writes.
func noLock(t *teller) error {
	t.at(0, false)
	balance := dollars(t.Read("balance"))
	t.remember("$%d", balance)
	t.say("step", "reads $%d.", balance)
	t.at(1, false)
	t.Write("balance", fmt.Sprint(balance+10))
	t.say("step", "writes $%d.", balance+10)
	return nil
}

// locked does the same while it has the lock.
func locked(t *teller) error {
	lease := t.lock(0)
	t.at(1, false)
	balance := dollars(t.Read("balance"))
	t.remember("$%d", balance)
	t.say("step", "reads $%d.", balance)
	t.at(2, false)
	t.Write("balance", fmt.Sprint(balance+10))
	t.say("step", "writes $%d.", balance+10)
	t.unlock(3, lease)
	return nil
}

// checked makes sure that it still has the lock before it writes.
func checked(t *teller) error {
	lease := t.lock(0)
	t.at(1, false)
	balance := dollars(t.Read("balance"))
	t.remember("$%d", balance)
	t.say("step", "reads $%d.", balance)
	t.at(2, false)
	if _, err := t.Renew(lease, lockTime); err != nil {
		t.say("refused", "asks if it still has the lock. It does not.")
		return err
	}
	t.say("step", "asks if it still has the lock. It does.")
	t.at(3, false)
	t.Write("balance", fmt.Sprint(balance+10))
	t.say("step", "writes $%d.", balance+10)
	t.unlock(4, lease)
	return nil
}

// ticketed gets a number with the lock and shows it when it writes.
func ticketed(t *teller) error {
	lease := t.lock(0)
	t.remember("ticket %d", lease.Token)
	t.at(1, false)
	balance := dollars(t.Read("balance"))
	t.remember("ticket %d, $%d", lease.Token, balance)
	t.say("step", "reads $%d.", balance)
	t.at(2, false)
	if err := t.WriteFenced("balance", fmt.Sprint(balance+10), lease.Token); err != nil {
		t.say("refused", "shows ticket %d. The vault has seen a newer one and refuses.", lease.Token)
		return err
	}
	t.say("step", "shows ticket %d and writes $%d.", lease.Token, balance+10)
	t.unlock(3, lease)
	return nil
}

// transfer moves 50 from savings to checking, showing its ticket every time.
func transfer(t *teller) error {
	lease := t.lock(0)
	t.at(1, false)
	text, err := t.ReadFenced("savings", lease.Token)
	if err != nil {
		return err
	}
	savings := dollars(text)
	t.remember("savings $%d", savings)
	t.say("step", "reads savings: $%d.", savings)
	t.at(2, false)
	if text, err = t.ReadFenced("checking", lease.Token); err != nil {
		return err
	}
	checking := dollars(text)
	t.remember("savings $%d, checking $%d", savings, checking)
	t.say("step", "reads checking: $%d.", checking)
	t.at(3, false)
	if err := t.WriteFenced("savings", fmt.Sprint(savings-50), lease.Token); err != nil {
		return err
	}
	t.say("step", "takes $50 out of savings.")
	t.at(4, false)
	if err := t.WriteFenced("checking", fmt.Sprint(checking+50), lease.Token); err != nil {
		return err
	}
	t.say("step", "puts $50 into checking.")
	t.unlock(5, lease)
	return nil
}

// retry writes only over what it read, and starts again if that fails.
func retry(t *teller) error { return t.untilWritten(false) }

// signed is retry, but looks for its own signature before it tries again.
func signed(t *teller) error { return t.untilWritten(true) }

// untilWritten keeps "balance" as an amount and the signatures under it.
func (t *teller) untilWritten(sign bool) error {
	name := names[t.id]
	for {
		t.at(0, false)
		text, version := t.ReadVersion("balance")
		amount, signatures, _ := strings.Cut(text, " ")
		balance := dollars(amount)
		t.remember("$%d", balance)
		t.say("step", "reads $%d.", balance)
		if sign && strings.Contains(signatures, name) {
			t.say("step", "finds its own signature. The deposit is already in.")
			return nil
		}
		t.at(1, true)
		next := fmt.Sprint(balance + 10)
		if sign {
			next += " " + signatures + name
		}
		err := t.WriteIf("balance", next, version)
		switch {
		case err == nil:
			t.say("step", "writes $%d.", balance+10)
			return nil
		case errors.Is(err, leaselie.ErrNoReply):
			t.say("refused", "hears nothing back, so it starts again.")
		default:
			t.say("refused", "is refused, because the balance has changed. It starts again.")
		}
	}
}

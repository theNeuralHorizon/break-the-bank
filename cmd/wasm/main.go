//go:build js && wasm

// Command wasm gives the page two functions: bankLevels() and
// bankPlay(level, moves). Both return JSON.
package main

import (
	"encoding/json"
	"syscall/js"

	bank "github.com/theNeuralHorizon/break-the-bank"
)

func main() {
	js.Global().Set("bankLevels", js.FuncOf(func(js.Value, []js.Value) any {
		return reply(bank.Levels, nil)
	}))
	js.Global().Set("bankPlay", js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) != 2 || args[0].Type() != js.TypeNumber || args[1].Type() != js.TypeString {
			return reply(nil, bank.ErrBadMove)
		}
		level := args[0].Int()
		if level < 0 || level >= len(bank.Levels) {
			return reply(nil, bank.ErrBadMove)
		}
		state, err := bank.Play(bank.Levels[level], args[1].String())
		return reply(state, err)
	}))
	js.Global().Call("bankReady")
	select {}
}

// reply returns {"ok": value} or {"error": text}.
func reply(value any, err error) string {
	answer := map[string]any{"ok": value}
	if err != nil {
		answer = map[string]any{"error": err.Error()}
	}
	text, err := json.Marshal(answer)
	if err != nil {
		return `{"error":"could not encode the answer"}`
	}
	return string(text)
}

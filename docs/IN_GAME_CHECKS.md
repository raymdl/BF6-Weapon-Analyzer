# In-game checks for the operator

The single running list of things only an in-game look can settle. Every update stage, worker
and doc adds its items here, not to a checklist's Outcome, `KNOWN_SITE_DIFFERENCES.md` or chat
([GAME_UPDATE_GUIDE.md](GAME_UPDATE_GUIDE.md) points here). An item is added only when it passes the [rule for in-game checks](GAME_UPDATE_REFERENCE.md#when-an-in-game-check-is-allowed):
the answer would change a site value, and a worker has tried the files and existing captures
and named the missing link.

When the operator reports a result, record it as one line in the update's results file
([how](GAME_UPDATE_REFERENCE.md#recording-in-game-confirmations)), apply what it settles, and remove the item here
in the same commit.

| Check | Weapon(s) | What to read | Why, and what was tried | Added |
|---|---|---|---|---|

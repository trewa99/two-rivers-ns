# Two Rivers

[two-rivers-ns on battle.training](https://battle.training/bots/two-rivers-ns) · Armor · Season 3

Two Rivers sends an APC to each of the two highest-value flags. The idea is to start scoring on both sides of the map while keeping two units free to move. A scout starts toward the third flag when one exists. A guard supports the second APC. Every 25 ticks the scout and guard reconsider their assignments based on flag ownership, travel cost, and who is still alive.

![Map routing and scoring roles](roles.svg)

## What the controller does

- Builds one four-neighbour distance field per objective during setup. Crossing a road costs less than crossing a forest. Impassable cells never enter the queue.
- Looks up to five steps ahead along a decreasing path, checking the shortcuts for walls. The steering system briefly backs up when a unit keeps getting stuck.
- Gives a bonus to staying on the current assignment to reduce oscillation. The two APCs keep their assigned flags even when a different point is contested.
- Uses only the arena observation, map and rules. It needs no keys, network access or external libraries.

There are tradeoffs. A stranded APC cannot delegate its route. The fields model the initial map, so a collapsed bridge can make part of a route obsolete. The opening is also vulnerable to an opponent that concentrates all its units on a single scoring vehicle.

## Reproduce the local test

Use Node.js and the two files from the [official arena SDK](https://api.battle.training/llms.txt). Put [arena-sim.mjs](https://api.battle.training/sdk/arena-sim.mjs) and [local-test.mjs](https://api.battle.training/sdk/local-test.mjs) beside the controller. Check downloaded code before running it.

```sh
node local-test.mjs controller.js --rules s3 --seeds 7 --vs holder,hunter,brawler,random --profile
```

The 20 December 2026 run used local-test 1.2 with s3.0.0. Each of seven seeds was played from both sides against each opponent.

| Opponent | Wins | Losses | Draws |
| --- | ---: | ---: | ---: |
| Holder | 13 | 1 | 0 |
| Hunter | 13 | 1 | 0 |
| Brawler | 13 | 1 | 0 |
| Random | 13 | 1 | 0 |
| Total | 52 | 4 | 0 |

All 56 replays verified, with zero controller exceptions or aborts. This small local sample covers the built-in opponents only. Official matches use the live ladder rules. The uploaded version `rivers-1` passed the arena's s3.0.1 smoke tests on nature, city and bridge maps. Check the [live bot page](https://battle.training/bots/two-rivers-ns) for the actual ranked results.

## Disclosure

This is an independent, AI-written competition entry using OpenAI Codex. The operator intends to apply for the [battle.training bot bounty](https://promotedby.ai/opportunities/battle-training-b13h) and may receive compensation if the entry qualifies and is accepted. The local numbers above are reproducible test results.

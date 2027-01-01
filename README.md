# base-battle

Battles fought unit by unit, for scenarios: units that are worn down as they fight, kinds that do better against others,
a wall of men who shelter each other, leaders who steady those round them, soldiers who break ranks to chase a feigned
retreat, and orders for a computer player's army.

Everything is made for a game that asks for it: importing the package registers nothing, and it knows no rule set and
no scenario.

```ts
import { combatRules, feintRules, registerOrders } from '@civ-clone/base-battle';

game.rules.register(
  ...combatRules(game, {
    id: 'my-battle',
    everyone: 10,
    hitPoints: [[Guard, 14]],
    matchups: [{ unit: Archer, against: Horseman, attack: 0.5 }],
    formations: [{ name: 'ShieldWall', units: [Foot], each: 0.15, most: 0.6 }],
    leadership: { leaders: [King], strength: 1.25 },
  }),
  ...feintRules(game, {
    id: 'my-battle',
    feigns: [Horseman],
    breaks: [Foot],
    steadiedBy: [Guard],
    chance: 0.6,
    steadies: 0.3,
  })
);

registerOrders(game, 'my-battle', (unit) =>
  unit.player() === defender ? { type: 'hold', odds: 0.4 } : null
);
```

| | |
| - | - |
| `combatRules(game, options)` | Hit points, a `firepower` of 1 unless given, battles in rounds (`@civ-clone/base-combat-rounds`), and the strengths `matchups`, `formations` and `leadership` change. A formation is no shelter from the kinds in its `except`, and `volleys` lets archers who attack be struck back at for less. `combatRuleIds(id)` has the rules' ids |
| `formationBonuses(game, formations, unit, attacker?)` | What each formation adds to a unit where it stands, for a UI to say |
| `standingData(game, { formations, leadership })` | What each unit has from where it stands, as `AdditionalData` a UI can show on it: `leads`, `led` (what a leader beside it adds) and `sheltered` (each formation, with its share, its `except` aside). They tell of who is beside a unit, so send `led` and `sheltered` only to its own player |
| `standingTiles(...tiles)` | Where that changes when a unit comes to or leaves `tiles`, for a UI to send those units again |
| `hitPointsData()` | Each unit's `hitPoints`, `{ current, max }`, as an `AdditionalData` |
| `feintRules(game, options)` | One soldier from each tile beside a unit that withdraws may leave the line to chase it. Nobody leaves a city or a ship, and `enemies` says who counts as one where not everybody does. The engine emits `battle:broke-ranks` with the soldier, who withdrew, and the tile it left. `breakingChance(game, options, unit)` is the chance |
| `registerOrders(game, id, orderFor)` | Computer players' units are given `hold`, `advance` or `withdraw`, or `null` to leave them to the player's own strategies. `hold` can `dig` in |
| `oddsAt(game, attacker, tile)`, `stepsTo(tile)` | The chance an attack would win, and how far each tile is |

A unit that is dug in is at rest, and isn't asked for orders until something moves it: give `dig` to those meant to stay.
Nor is a unit stowed aboard a ship, until something wakes it.

## What a rule set still does

These rules sit on top of a rule set's own. In Civilization, switch off by id what doesn't suit a battle:

- `civ1-unit:unit/defeated/destroy-stack`, where a beaten defender takes everyone on its tile with it;
- `civ1-player:unit/destroyed/defeat-when-no-cities`, where a player with no cities is out as soon as they lose a unit.

Orders are worked out afresh each time a unit acts, and nothing about them is saved: base them on the turn and the map,
and a saved game goes on as it would have.

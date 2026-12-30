import { Attack as AttackYield, Defence } from '@civ-clone/core-unit/Yields';
import Attack from '@civ-clone/base-unit-action-attack/Attack';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Move from '@civ-clone/base-unit-action-move/Move';
import NoOrders from '@civ-clone/base-unit-action-no-orders/NoOrders';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Priority from '@civ-clone/core-rule/Priority';
import Rule from '@civ-clone/core-rule/Rule';
import Strategy from '@civ-clone/core-strategy/Strategy';
import StrategyPriority from '@civ-clone/core-strategy/Rules/Priority';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import UnitAction from '@civ-clone/core-unit/Action';
import { applyCombatModifiers } from '@civ-clone/base-combat-rounds/lib/CombatModifiers';
import {
  combatOdds,
  rollRange,
} from '@civ-clone/base-combat-rounds/lib/rounds';
import { combatTerms } from '@civ-clone/base-combat-rounds/lib/combatRoundsRules';
import { STRENGTH_SCALE } from './combat';
import strength from '@civ-clone/core-unit/strength';

/**
 * What a computer player's unit is to do this turn.
 *  - `hold`: stay on its tile, and fight only who comes beside it.
 *  - `advance`: go to `to`, by land or by water as it goes, fighting who is in the way.
 *  - `withdraw`: go to `to`, and fight nobody.
 *
 * It attacks beside it where it would win at least `odds` of the time (0 for whatever the cost, over 1 for never).
 */
export type Order =
  | { type: 'hold'; odds: number }
  | { type: 'advance'; to: Tile; odds: number }
  | { type: 'withdraw'; to: Tile };

/** The order for one of a computer player's units, or `null` to leave it to the player's own strategies. */
export type OrderFor = (unit: Unit) => Order | null;

/**
 * The chance that `attacker` would beat whoever defends `tile`, from the hit points each has left, or 0 where there is
 *  nobody to fight.
 */
export const oddsAt = (game: Game, attacker: Unit, tile: Tile): number => {
  const [defending] = game.units
    .getByTile(tile)
    .map((unit: Unit): [Unit, AttackYield, Defence] => [
      unit,
      ...strength(attacker, unit, game.rules),
    ])
    .sort(([, , a], [, , b]): number => b.value() - a.value());

  if (defending === undefined) {
    return 0;
  }

  const [defender, attack, defence] = defending,
    terms = applyCombatModifiers(
      game.rules,
      attacker,
      defender,
      combatTerms(
        attacker,
        defender,
        attack,
        defence,
        Math.min(1, attacker.moves().value())
      )
    );

  return combatOdds(
    rollRange(terms.attack, STRENGTH_SCALE),
    rollRange(terms.defence, STRENGTH_SCALE),
    attacker.hitPoints()[0],
    defender.hitPoints()[0],
    Math.max(0, terms.attackerFirepower),
    Math.max(0, terms.defenderFirepower)
  );
};

/**
 * How many steps each tile is from `to`, over tiles of its own kind (land or water), whoever stands on them. A tile
 *  that can't be reached isn't there. `open` says which tiles can be gone through at all: all of them, without.
 */
export const stepsTo = (
  to: Tile,
  open: (tile: Tile) => boolean = (): boolean => true
): Map<Tile, number> => {
  const steps = new Map<Tile, number>([[to, 0]]),
    queue = [to];

  for (let index = 0; index < queue.length; index++) {
    const tile = queue[index],
      next = (steps.get(tile) as number) + 1;

    tile.getNeighbours().forEach((neighbour: Tile): void => {
      if (
        !steps.has(neighbour) &&
        neighbour.isLand() === to.isLand() &&
        open(neighbour)
      ) {
        steps.set(neighbour, next);
        queue.push(neighbour);
      }
    });
  }

  return steps;
};

const actionOf = <T extends UnitAction>(
  unit: Unit,
  tile: Tile,
  Type: new (...args: any[]) => T
): T | undefined =>
  // Its own class, not one that extends it: a sneak attack is one of those, and breaks a treaty.
  unit
    .actions(tile)
    .find((action: UnitAction): boolean => action.constructor === Type) as
    | T
    | undefined;

/**
 * Orders for a computer player's units, ahead of its own strategies: `orderFor` is asked about each as it comes to act,
 *  and again after each thing it does. Nothing is remembered from one turn to the next, so a saved game goes on as it
 *  would have: work the order out from the turn and the map.
 */
export class FollowOrders extends Strategy {
  constructor(private game: Game, private orderFor: OrderFor) {
    super(game.rules);
  }

  handles(action: PlayerAction): boolean {
    return action.value() instanceof Unit;
  }

  attempt(action: PlayerAction): boolean {
    const unit = action.value() as Unit,
      order = this.orderFor(unit);

    if (order === null) {
      return false;
    }

    if (order.type !== 'withdraw' && this.fight(unit, order.odds)) {
      return true;
    }

    if (order.type !== 'hold' && this.step(unit, order.to)) {
      return true;
    }

    unit.action(new NoOrders(unit.tile(), unit.tile(), unit, this.game.rules));

    return true;
  }

  // Attacks whoever beside it it has the best chance against, if that is good enough.
  private fight(unit: Unit, odds: number): boolean {
    const [best] = unit
      .tile()
      .getNeighbours()
      .flatMap((tile: Tile): [Attack, number][] => {
        const attack = actionOf(unit, tile, Attack);

        return attack === undefined
          ? []
          : [[attack, oddsAt(this.game, unit, tile)]];
      })
      .filter(([, chance]): boolean => chance >= odds)
      .sort(([, a], [, b]): number => b - a);

    if (best === undefined) {
      return false;
    }

    unit.action(best[0]);

    return true;
  }

  // A step nearer to `to`, or along at the same distance where every nearer way is blocked. Never back.
  private step(unit: Unit, to: Tile): boolean {
    const from = unit.tile(),
      steps = stepsTo(to),
      now = steps.get(from);

    if (now === undefined || now === 0) {
      return false;
    }

    const [best] = from
      .getNeighbours()
      .flatMap((tile: Tile): [Move, number][] => {
        const away = steps.get(tile);

        if (away === undefined || away > now) {
          return [];
        }

        const move = actionOf(unit, tile, Move);

        return move === undefined
          ? []
          : [[move, away + this.game.units.getByTile(tile).length / 4]];
      })
      .sort(([, a], [, b]): number => a - b);

    if (best === undefined) {
      return false;
    }

    unit.action(best[0]);

    return unit.tile() !== from;
  }
}

export const ordersPriorityRuleId = (id: string): string =>
  `${id}:strategy/priority/follow-orders`;

/** Has computer players in `game` follow `orderFor`, ahead of everything else they would do with a unit. */
export const registerOrders = (
  game: Game,
  id: string,
  orderFor: OrderFor
): void => {
  const orders = new FollowOrders(game, orderFor),
    first: Rule = new StrategyPriority(
      ordersPriorityRuleId(id),
      new Criterion(
        (action: PlayerAction, strategy: Strategy): boolean =>
          strategy === orders
      ),
      new Effect((): Priority => new Priority(0))
    );

  game.rules.register(first);
  game.strategies.register(orders);
};

export default registerOrders;

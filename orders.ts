import { Attack as AttackYield, Defence } from '@civ-clone/core-unit/Yields';
import Attack from '@civ-clone/base-unit-action-attack/Attack';
import CaptureCity from '@civ-clone/base-unit-action-capture-city/CaptureCity';
import Criterion from '@civ-clone/core-rule/Criterion';
import DefenderRank from '@civ-clone/core-unit/Rules/DefenderRank';
import Disembark from '@civ-clone/base-unit-action-disembark/Disembark';
import Effect from '@civ-clone/core-rule/Effect';
import Fortify from '@civ-clone/base-unit-action-fortify/Fortify';
import Game from '@civ-clone/core-game/Game';
import Move from '@civ-clone/base-unit-action-move/Move';
import Naval from '@civ-clone/base-unit-type-naval/Naval';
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
import { canEnter } from '@civ-clone/core-unit/Rules/CanEnter';
import {
  combatOdds,
  rollRange,
} from '@civ-clone/base-combat-rounds/lib/rounds';
import { combatTerms } from '@civ-clone/base-combat-rounds/lib/combatRoundsRules';
import { STRENGTH_SCALE } from './combat';
import strength from '@civ-clone/core-unit/strength';

/**
 * What a computer player's unit is to do this turn.
 *  - `hold`: stay on its tile, and fight only who comes beside it. With `dig`, it digs in where it can when there is
 *     nobody it would fight. A unit dug in isn't asked again, as it is at rest: it stays until it is moved or beaten.
 *  - `advance`: go to `to`, by land or by water as it goes, fighting who is in the way, landing where it is aboard a
 *     ship beside the way, and taking an enemy's city it finds empty. Nobody aboard is asked while they are stowed: wake them to land.
 *  - `withdraw`: go to `to`, and fight nobody.
 *
 * It attacks beside it where it would win at least `odds` of the time (0 for whatever the cost, over 1 for never).
 */
export type Order =
  | { type: 'hold'; odds: number; dig?: boolean }
  | { type: 'advance'; to: Tile; odds: number }
  | { type: 'withdraw'; to: Tile };

/** The order for one of a computer player's units, or `null` to leave it to the player's own strategies. */
export type OrderFor = (unit: Unit) => Order | null;

/**
 * The chance that `attacker` would beat whoever defends `tile`, from the hit points each has left, or 0 where there is
 *  nobody to fight.
 */
export const oddsAt = (game: Game, attacker: Unit, tile: Tile): number => {
  const ranked = game.rules.get(DefenderRank).length > 0,
    [defending] = game.units
      .getByTile(tile)
      .map((unit: Unit): [Unit, AttackYield, Defence, number] => {
        const [attack, defence] = strength(attacker, unit, game.rules),
          // Whom the attack itself would find defending.
          score = ranked
            ? game.rules
                .process(DefenderRank, attacker, unit, attack, defence)
                .find((rank: number | undefined) => rank !== undefined)
            : undefined;

        return [unit, attack, defence, score ?? defence.value()];
      })
      .sort(([, , , a], [, , , b]): number => b - a);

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
    Math.max(0, terms.defenderFirepower),
    terms.defenderRerolls
  );
};

/**
 * How many steps each tile is from `to`, over the tiles `open` says can be gone through, whoever stands on them: those
 *  of `to`'s own kind, land or water, if not given. One that can't be reached isn't there.
 */
export const stepsTo = (
  to: Tile,
  open: (tile: Tile) => boolean = (tile: Tile): boolean =>
    tile.isLand() === to.isLand()
): Map<Tile, number> => {
  const steps = new Map<Tile, number>([[to, 0]]),
    queue = [to];

  for (let index = 0; index < queue.length; index++) {
    const tile = queue[index],
      next = (steps.get(tile) as number) + 1;

    tile.getNeighbours().forEach((neighbour: Tile): void => {
      if (!steps.has(neighbour) && open(neighbour)) {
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

    const digIn =
      order.type === 'hold' && order.dig
        ? actionOf(unit, unit.tile(), Fortify)
        : undefined;

    unit.action(
      digIn ?? new NoOrders(unit.tile(), unit.tile(), unit, this.game.rules)
    );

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

  // A step nearer to `to`, or along at the same distance where every nearer way is blocked, which is then all it does
  //  this turn: with nothing to pay for a step (a railroad), it would go back and forth for ever. Never back.
  private step(unit: Unit, to: Tile): boolean {
    const from = unit.tile(),
      afloat = unit instanceof Naval,
      steps = stepsTo(
        to,
        (tile: Tile): boolean =>
          // Where it is counts, though it be aboard, and a ship goes into its own ports.
          tile === from ||
          (canEnter(unit, tile, from, this.game.rules) &&
            (afloat
              ? tile.isWater() ||
                tile === to ||
                this.game.cities.getByTile(tile)?.player() === unit.player()
              : tile.isLand()))
      ),
      now = steps.get(from);

    if (now === undefined || now === 0) {
      return false;
    }

    const [best] = from
      .getNeighbours()
      .flatMap((tile: Tile): [Move, number, number][] => {
        const away = steps.get(tile);

        if (away === undefined || away > now) {
          return [];
        }

        const move =
          actionOf(unit, tile, Move) ??
          actionOf(unit, tile, CaptureCity) ??
          actionOf(unit, tile, Disembark);

        return move === undefined
          ? []
          : [[move, away, this.game.units.getByTile(tile).length]];
      })
      .sort(
        ([, a, crowd], [, b, otherCrowd]): number => a - b || crowd - otherCrowd
      );

    if (best === undefined) {
      return false;
    }

    const [move, away] = best;

    unit.action(move);

    if (unit.destroyed() || unit.tile() === from) {
      return unit.destroyed();
    }

    if (away === now) {
      unit.moves().set(0);
      unit.setActive(false);
    }

    return true;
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

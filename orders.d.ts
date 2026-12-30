import Game from '@civ-clone/core-game/Game';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
/**
 * What a computer player's unit is to do this turn.
 *  - `hold`: stay on its tile, and fight only who comes beside it.
 *  - `advance`: go to `to`, by land or by water as it goes, fighting who is in the way.
 *  - `withdraw`: go to `to`, and fight nobody.
 *
 * It attacks beside it where it would win at least `odds` of the time (0 for whatever the cost, over 1 for never).
 */
export type Order =
  | {
      type: 'hold';
      odds: number;
    }
  | {
      type: 'advance';
      to: Tile;
      odds: number;
    }
  | {
      type: 'withdraw';
      to: Tile;
    };
/** The order for one of a computer player's units, or `null` to leave it to the player's own strategies. */
export type OrderFor = (unit: Unit) => Order | null;
/**
 * The chance that `attacker` would beat whoever defends `tile`, from the hit points each has left, or 0 where there is
 *  nobody to fight.
 */
export declare const oddsAt: (game: Game, attacker: Unit, tile: Tile) => number;
/**
 * How many steps each tile is from `to`, over tiles of its own kind (land or water), whoever stands on them. A tile
 *  that can't be reached isn't there. `open` says which tiles can be gone through at all: all of them, without.
 */
export declare const stepsTo: (
  to: Tile,
  open?: (tile: Tile) => boolean
) => Map<Tile, number>;
/**
 * Orders for a computer player's units, ahead of its own strategies: `orderFor` is asked about each as it comes to act,
 *  and again after each thing it does. Nothing is remembered from one turn to the next, so a saved game goes on as it
 *  would have: work the order out from the turn and the map.
 */
export declare class FollowOrders extends Strategy {
  private game;
  private orderFor;
  constructor(game: Game, orderFor: OrderFor);
  handles(action: PlayerAction): boolean;
  attempt(action: PlayerAction): boolean;
  private fight;
  private step;
}
export declare const ordersPriorityRuleId: (id: string) => string;
/** Has computer players in `game` follow `orderFor`, ahead of everything else they would do with a unit. */
export declare const registerOrders: (
  game: Game,
  id: string,
  orderFor: OrderFor
) => void;
export default registerOrders;

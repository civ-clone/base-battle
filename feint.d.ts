import { Kind } from './kinds';
import Game from '@civ-clone/core-game/Game';
import Rule from '@civ-clone/core-rule/Rule';
import Unit from '@civ-clone/core-unit/Unit';
/** The engine event for soldiers who broke ranks: `(unit, withdrew, from)`, once `unit` has gone after `withdrew`. */
export declare const BROKE_RANKS_EVENT = 'battle:broke-ranks';
export type FeintOptions = {
  /** Begins the rule's id. */
  id: string;
  /** Whose withdrawal tempts: horsemen, say. */
  feigns: readonly Kind[];
  /** Who may break ranks to chase them. */
  breaks: readonly Kind[];
  /** Who steadies them: each on the same tile or beside it takes `steadies` off the chance. */
  steadiedBy?: readonly Kind[];
  /** The chance that a unit beside the one withdrawing goes after it, from 0 to 1, with nobody to steady it. */
  chance: number;
  /** How much each of `steadiedBy` takes off it. */
  steadies?: number;
  random?: () => number;
};
export declare const feintRuleId: (id: string) => string;
/** The chance that `unit` goes after someone withdrawing from beside it. */
export declare const breakingChance: (
  game: Pick<Game, 'units'>,
  { chance, steadiedBy, steadies }: FeintOptions,
  unit: Unit
) => number;
/**
 * A retreat, feigned or not, that tempts the enemy out of its line. When a unit of `feigns` moves from beside an enemy
 *  of `breaks` to where none of that enemy's tile is beside it, the enemy may go after it: onto the tile it left, or
 *  the nearest free tile to it. It leaves its place in the wall, and whatever ground it stood on, and has no moves
 *  left to go back with. At most one from each tile goes, and only onto a tile nobody holds.
 *
 * It is for either side, and a computer player's soldiers and a person's break alike.
 */
export declare const feintRules: (game: Game, options: FeintOptions) => Rule[];
export default feintRules;

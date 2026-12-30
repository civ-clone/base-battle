import AdditionalData from '@civ-clone/core-data-object/AdditionalData';
import Game from '@civ-clone/core-game/Game';
import { Kind } from './kinds';
import Rule from '@civ-clone/core-rule/Rule';
import Unit from '@civ-clone/core-unit/Unit';
/** The steps a strength of 1 is fought in: what computer players work out their odds by. */
export declare const STRENGTH_SCALE = 8;
/** One kind of unit that does better against another: its attack, or its defence, is multiplied. */
export type Matchup = {
  /** Who does better. */
  unit: Kind;
  /** Against whom. */
  against: Kind;
  /** What its attack is multiplied by when it attacks them. */
  attack?: number;
  /** What its defence is multiplied by when they attack it. */
  defence?: number;
};
/**
 * Men who shelter each other, as a shield wall does: each comrade of the wall on the same tile or beside it adds
 *  `each` to a defender's strength, as a share of it, up to `most`. The wall is only as good as those left in it.
 */
export type Formation = {
  /** The formation's name: what a defence it adds is put down to, so a UI can say it. */
  name: string;
  /** Who is in it. */
  units: readonly Kind[];
  each: number;
  most: number;
};
/** Leaders who steady those round them: comrades on their tile, or beside it, fight at `strength` times their own. */
export type Leadership = {
  leaders: readonly Kind[];
  strength: number;
};
export type CombatOptions = {
  /** Begins the id of each rule. */
  id: string;
  /** The hit points of each kind, where it has other than `everyone`. The last that fits counts. */
  hitPoints?: readonly (readonly [Kind, number])[];
  /** The hit points of everyone else: 10 if not given. */
  everyone?: number;
  matchups?: readonly Matchup[];
  formations?: readonly Formation[];
  leadership?: Leadership;
};
/** The ids of the rules `combatRules` makes. */
export declare const combatRuleIds: (id: string) => {
  firepower: string;
  formation: string;
  hitPoints: string;
  leadership: string;
  matchups: string;
  resolver: string;
};
/** What the formations of a side add to a defender's strength, each with its share of it: `[['ShieldWall', 0.4]]`. */
export declare const formationBonuses: (
  game: Pick<Game, 'units'>,
  formations: readonly Formation[],
  unit: Unit
) => [string, number][];
/**
 * Battles that wear units down. An attack is fought in rounds, each costing the loser of it a hit point, until one
 *  side has none: the winner keeps its wounds, and is weaker for them in its next fight. For a game whose battles were
 *  a single roll. What a rule set does besides when a unit is beaten (its whole stack going with it, say) is its own
 *  rules', to switch off by their ids.
 *
 * The strengths fought at are the rule set's (the ground, being dug in), then each of `matchups`, `formations` and
 *  `leadership` that applies, multiplied together.
 */
export declare const combatRules: (
  game: Game,
  { id, hitPoints, everyone, matchups, formations, leadership }: CombatOptions
) => Rule[];
/**
 * Each unit's hit points as `hitPoints`, `{ current, max }`, among its own data: what a UI draws a wounded unit's bar
 *  from. For `game.additionalData.register(...)`.
 */
export declare const hitPointsData: () => AdditionalData;
export default combatRules;

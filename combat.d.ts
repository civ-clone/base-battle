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
  /** Attackers it is no shelter from: archers, whose arrows come down over it. */
  except?: readonly Kind[];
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
  /**
   * What each round a unit wins costs the other: 1 if not given, and to the nearest sixteenth. A rule of someone else's
   *  that multiplies it should keep to such shares too: a battle that takes off thirds never comes out even.
   */
  firepower?: number;
  /**
   * Those who strike from where they can hardly be struck: when one of `units` attacks, each round it loses costs it
   *  only `taken` of what it would, from 0 to 1, to the nearest sixteenth. It still fights until one side falls. At 0
   *  it could never lose, and every attack of it would kill.
   */
  volleys?: {
    units: readonly Kind[];
    taken: number;
  };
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
  volleys: string;
};
/**
 * What the formations of a side add to a defender's strength, each with its share of it: `[['ShieldWall', 0.4]]`.
 *  Against `attacker`, if one is given, those that are no shelter from it are left out.
 */
export declare const formationBonuses: (
  game: Pick<Game, 'units'>,
  formations: readonly Formation[],
  unit: Unit,
  attacker?: Unit
) => [string, number][];
/** What a leader on `unit`'s tile, or beside it, adds to its strength, as a share of it: 0 for a unit with none near. */
export declare const leadershipBonus: (
  game: Pick<Game, 'units'>,
  leadership: Leadership | undefined,
  unit: Unit
) => number;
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
  {
    id,
    hitPoints,
    everyone,
    firepower,
    volleys,
    matchups,
    formations,
    leadership,
  }: CombatOptions
) => Rule[];
/**
 * Each unit's hit points as `hitPoints`, `{ current, max }`, among its own data: what a UI draws a wounded unit's bar
 *  from. For `game.additionalData.register(...)`.
 */
export declare const hitPointsData: () => AdditionalData;
export default combatRules;

import {
  Attack,
  Defence,
  Firepower,
  HitPoints,
} from '@civ-clone/core-unit/Yields';
import AdditionalData from '@civ-clone/core-data-object/AdditionalData';
import {
  CombatModifiers,
  CombatTerms,
} from '@civ-clone/base-combat-rounds/lib/CombatModifiers';
import CombatResolver from '@civ-clone/core-unit/Rules/CombatResolver';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import { Kind, comrades, isOf } from './kinds';
import Low from '@civ-clone/core-rule/Priorities/Low';
import Rule from '@civ-clone/core-rule/Rule';
import Strength from '@civ-clone/core-unit/Rules/Strength';
import Unit from '@civ-clone/core-unit/Unit';
import { Yield as UnitYield } from '@civ-clone/core-unit/Rules/Yield';
import Yield from '@civ-clone/core-yield/Yield';
import { combatRoundsRules } from '@civ-clone/base-combat-rounds/lib/combatRoundsRules';

/** The steps a strength of 1 is fought in: what computer players work out their odds by. */
export const STRENGTH_SCALE = 8;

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
  volleys?: { units: readonly Kind[]; taken: number };
  matchups?: readonly Matchup[];
  formations?: readonly Formation[];
  leadership?: Leadership;
};

// A share as a number of sixteenths, which are exact however often they are taken off: tenths leave a trace, and so a
//  fighter who has lost everything still standing.
const sixteenths = (share: number): number =>
  share <= 0 ? 0 : Math.max(1, Math.round(share * 16)) / 16;

/** The ids of the rules `combatRules` makes. */
export const combatRuleIds = (id: string) => ({
  firepower: `${id}:unit/yield/firepower`,
  formation: `${id}:unit/strength/formation`,
  hitPoints: `${id}:unit/yield/hit-points`,
  leadership: `${id}:unit/strength/leadership`,
  matchups: `${id}:unit/strength/matchups`,
  resolver: `${id}:unit/combat-resolver`,
  volleys: `${id}:unit/combat-modifiers/volleys`,
});

const multiply = (strength: Attack | Defence, by: number, name: string): void =>
  strength.add(strength.value() * (by - 1), name);

/**
 * What the formations of a side add to a defender's strength, each with its share of it: `[['ShieldWall', 0.4]]`.
 *  Against `attacker`, if one is given, those that are no shelter from it are left out.
 */
export const formationBonuses = (
  game: Pick<Game, 'units'>,
  formations: readonly Formation[],
  unit: Unit,
  attacker?: Unit
): [string, number][] =>
  formations
    .filter(
      ({ units, except = [] }: Formation): boolean =>
        isOf(unit, units) && !(attacker !== undefined && isOf(attacker, except))
    )
    .map(({ name, units, each, most }: Formation): [string, number] => [
      name,
      Math.min(
        most,
        each *
          comrades(game.units, unit, (other: Unit): boolean =>
            isOf(other, units)
          ).length
      ),
    ])
    .filter(([, share]: [string, number]): boolean => share > 0);

/** What a leader on `unit`'s tile, or beside it, adds to its strength, as a share of it: 0 for a unit with none near. */
export const leadershipBonus = (
  game: Pick<Game, 'units'>,
  leadership: Leadership | undefined,
  unit: Unit
): number =>
  leadership !== undefined &&
  comrades(game.units, unit, (other: Unit): boolean =>
    isOf(other, leadership.leaders)
  ).length > 0
    ? leadership.strength - 1
    : 0;

/**
 * Battles that wear units down. An attack is fought in rounds, each costing the loser of it a hit point, until one
 *  side has none: the winner keeps its wounds, and is weaker for them in its next fight. For a game whose battles were
 *  a single roll. What a rule set does besides when a unit is beaten (its whole stack going with it, say) is its own
 *  rules', to switch off by their ids.
 *
 * The strengths fought at are the rule set's (the ground, being dug in), then each of `matchups`, `formations` and
 *  `leadership` that applies, multiplied together.
 */
export const combatRules = (
  game: Game,
  {
    id,
    hitPoints = [],
    everyone = 10,
    firepower = 1,
    volleys,
    matchups = [],
    formations = [],
    leadership,
  }: CombatOptions
): Rule[] => {
  const ids = combatRuleIds(id),
    led = (unit: Unit): boolean =>
      leadershipBonus(game, leadership, unit) !== 0;

  return [
    new UnitYield(
      ids.hitPoints,
      new Criterion(
        (unit: Unit, unitYield: Yield): boolean =>
          unitYield instanceof HitPoints
      ),
      new Effect((unit: Unit, unitYield: Yield): void =>
        unitYield.set(
          hitPoints.reduce(
            (most: number, [UnitType, own]): number =>
              unit instanceof UnitType ? own : most,
            everyone
          ),
          ids.hitPoints
        )
      )
    ),
    new UnitYield(
      ids.firepower,
      new Criterion(
        (unit: Unit, unitYield: Yield): boolean =>
          unitYield instanceof Firepower
      ),
      new Effect((unit: Unit, unitYield: Yield): void =>
        unitYield.set(sixteenths(firepower), ids.firepower)
      )
    ),
    ...(combatRoundsRules(
      { ruleRegistry: game.rules },
      { id: ids.resolver, strengthScale: STRENGTH_SCALE }
    ) as CombatResolver[]),
    new CombatModifiers(
      ids.volleys,
      new Criterion(
        (attacker: Unit): boolean =>
          volleys !== undefined && isOf(attacker, volleys.units)
      ),
      new Effect(
        (attacker: Unit, defender: Unit, terms: CombatTerms): CombatTerms => ({
          ...terms,
          defenderFirepower:
            terms.defenderFirepower * sixteenths(volleys!.taken),
        })
      )
    ),
    new Strength(
      ids.matchups,
      new Low(),
      new Effect(
        (
          attacker: Unit,
          defender: Unit,
          attack: Attack,
          defence: Defence
        ): void =>
          matchups.forEach((matchup: Matchup): void => {
            if (
              matchup.attack !== undefined &&
              attacker instanceof matchup.unit &&
              defender instanceof matchup.against
            ) {
              multiply(attack, matchup.attack, 'Matchup');
            }

            if (
              matchup.defence !== undefined &&
              defender instanceof matchup.unit &&
              attacker instanceof matchup.against
            ) {
              multiply(defence, matchup.defence, 'Matchup');
            }
          })
      )
    ),
    new Strength(
      ids.formation,
      new Low(),
      new Effect(
        (
          attacker: Unit,
          defender: Unit,
          attack: Attack,
          defence: Defence
        ): void =>
          formationBonuses(game, formations, defender, attacker).forEach(
            ([name, share]: [string, number]): void =>
              multiply(defence, 1 + share, name)
          )
      )
    ),
    new Strength(
      ids.leadership,
      new Low(),
      new Effect(
        (
          attacker: Unit,
          defender: Unit,
          attack: Attack,
          defence: Defence
        ): void => {
          if (led(attacker)) {
            multiply(attack, leadership!.strength, 'Leadership');
          }

          if (led(defender)) {
            multiply(defence, leadership!.strength, 'Leadership');
          }
        }
      )
    ),
  ];
};

/**
 * Each unit's hit points as `hitPoints`, `{ current, max }`, among its own data: what a UI draws a wounded unit's bar
 *  from. For `game.additionalData.register(...)`.
 */
export const hitPointsData = (): AdditionalData =>
  new AdditionalData(
    Unit,
    'hitPoints',
    (unit: Unit): { current: number; max: number } | null => {
      const [current, max] = unit.hitPoints();

      return max > 0 ? { current, max } : null;
    }
  );

export default combatRules;

import {
  Formation,
  Leadership,
  formationBonuses,
  leadershipBonus,
} from './combat';
import AdditionalData from '@civ-clone/core-data-object/AdditionalData';
import Game from '@civ-clone/core-game/Game';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import { isOf } from './kinds';

// What where a unit stands does for it, as its data, for a UI to show on it: whether it leads, whether it is led, and
//  the formations it stands in.

/** What of a battle's options says how units help each other by where they stand. */
export type StandingOptions = {
  formations?: readonly Formation[];
  leadership?: Leadership;
};

const hundredths = (share: number): number => Math.round(share * 100) / 100;

/** A formation a unit stands in, and the share it adds to its defence. */
export type Sheltered = { name: string; share: number };

/**
 * What each unit has from where it stands, among its own data, each share to two decimal places. For
 *  `game.additionalData.register(...)`:
 *  - `leads`: whether it is one of the leaders;
 *  - `led`: what a leader beside it adds to its attack and its defence, or 0;
 *  - `sheltered`: each formation it stands in, with what that adds to its defence, except against those the formation is no
 *    shelter from (`except`).
 *
 * `led` and `sheltered` change as others come and go (`standingTiles`).
 *
 * They tell of whoever stands beside the unit, seen or not, so a UI sends them to the unit's own player alone, unless
 *  everyone sees the whole field.
 */
export const standingData = (
  game: Pick<Game, 'units'>,
  { formations = [], leadership }: StandingOptions
): AdditionalData[] => [
  new AdditionalData(
    Unit,
    'leads',
    (unit: Unit): boolean =>
      leadership !== undefined && isOf(unit, leadership.leaders)
  ),
  new AdditionalData(Unit, 'led', (unit: Unit): number =>
    unit.destroyed() ? 0 : hundredths(leadershipBonus(game, leadership, unit))
  ),
  new AdditionalData(Unit, 'sheltered', (unit: Unit): Sheltered[] =>
    unit.destroyed()
      ? []
      : formationBonuses(game, formations, unit).map(
          ([name, share]: [string, number]): Sheltered => ({
            name,
            share: hundredths(share),
          })
        )
  ),
];

/** The tiles where a unit coming to, or going from, any of `tiles` changes what others have from where they stand. */
export const standingTiles = (...tiles: Tile[]): Tile[] => [
  ...new Set(tiles.flatMap((tile) => [tile, ...tile.getNeighbours()])),
];

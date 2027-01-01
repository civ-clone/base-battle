import { Formation, Leadership } from './combat';
import AdditionalData from '@civ-clone/core-data-object/AdditionalData';
import Game from '@civ-clone/core-game/Game';
import Tile from '@civ-clone/core-world/Tile';
/** What of a battle's options says how units help each other by where they stand. */
export type StandingOptions = {
  formations?: readonly Formation[];
  leadership?: Leadership;
};
/** A formation a unit stands in, and the share it adds to its defence. */
export type Sheltered = {
  name: string;
  share: number;
};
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
export declare const standingData: (
  game: Pick<Game, 'units'>,
  { formations, leadership }: StandingOptions
) => AdditionalData[];
/** The tiles where a unit coming to, or going from, any of `tiles` changes what others have from where they stand. */
export declare const standingTiles: (...tiles: Tile[]) => Tile[];

import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import { UnitRegistry } from '@civ-clone/core-unit/UnitRegistry';
/** A kind of unit, by its class: one that extends it is of that kind too. */
export type Kind = typeof Unit;
/** Whether `unit` is of one of `kinds`, or `kinds` isn't given and any will do. */
export declare const isOf: (unit: Unit, kinds?: readonly Kind[]) => boolean;
/** The units beside `tile`, on each of the tiles next to it, that `wanted` says yes to. */
export declare const beside: (
  units: UnitRegistry,
  tile: Tile,
  wanted: (unit: Unit) => boolean
) => Unit[];
/**
 * Those on `tile` itself besides `unit`, and those beside it, that are `unit`'s own player's and stand on the same kind
 *  of tile, land or water: a man aboard a ship is no help to the line on the shore.
 */
export declare const comrades: (
  units: UnitRegistry,
  unit: Unit,
  wanted: (unit: Unit) => boolean
) => Unit[];

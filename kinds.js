"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.comrades = exports.beside = exports.isOf = void 0;
/** Whether `unit` is of one of `kinds`, or `kinds` isn't given and any will do. */
const isOf = (unit, kinds) => kinds === undefined ||
    kinds.some((UnitType) => unit instanceof UnitType);
exports.isOf = isOf;
/** The units beside `tile`, on each of the tiles next to it, that `wanted` says yes to. */
const beside = (units, tile, wanted) => tile
    .getNeighbours()
    .flatMap((neighbour) => units.getByTile(neighbour).filter(wanted));
exports.beside = beside;
/**
 * Those on `tile` itself besides `unit`, and those beside it, that are `unit`'s own player's and stand on the same kind
 *  of tile, land or water: a man aboard a ship is no help to the line on the shore.
 */
const comrades = (units, unit, wanted) => {
    const own = (other) => other !== unit &&
        other.player() === unit.player() &&
        other.tile().isLand() === unit.tile().isLand() &&
        wanted(other);
    return [
        ...units.getByTile(unit.tile()).filter(own),
        ...(0, exports.beside)(units, unit.tile(), own),
    ];
};
exports.comrades = comrades;
//# sourceMappingURL=kinds.js.map
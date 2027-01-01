"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.standingTiles = exports.standingData = void 0;
const combat_1 = require("./combat");
const AdditionalData_1 = require("@civ-clone/core-data-object/AdditionalData");
const Unit_1 = require("@civ-clone/core-unit/Unit");
const kinds_1 = require("./kinds");
const hundredths = (share) => Math.round(share * 100) / 100;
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
const standingData = (game, { formations = [], leadership }) => [
    new AdditionalData_1.default(Unit_1.default, 'leads', (unit) => leadership !== undefined && (0, kinds_1.isOf)(unit, leadership.leaders)),
    new AdditionalData_1.default(Unit_1.default, 'led', (unit) => unit.destroyed() ? 0 : hundredths((0, combat_1.leadershipBonus)(game, leadership, unit))),
    new AdditionalData_1.default(Unit_1.default, 'sheltered', (unit) => unit.destroyed()
        ? []
        : (0, combat_1.formationBonuses)(game, formations, unit).map(([name, share]) => ({
            name,
            share: hundredths(share),
        }))),
];
exports.standingData = standingData;
/** The tiles where a unit coming to, or going from, any of `tiles` changes what others have from where they stand. */
const standingTiles = (...tiles) => [
    ...new Set(tiles.flatMap((tile) => [tile, ...tile.getNeighbours()])),
];
exports.standingTiles = standingTiles;
//# sourceMappingURL=standing.js.map
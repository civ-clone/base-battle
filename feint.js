"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.feintRules = exports.breakingChance = exports.feintRuleId = exports.BROKE_RANKS_EVENT = void 0;
const kinds_1 = require("./kinds");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const Low_1 = require("@civ-clone/core-rule/Priorities/Low");
const Move_1 = require("@civ-clone/base-unit-action-move/Move");
const Moved_1 = require("@civ-clone/core-unit/Rules/Moved");
const core_random_1 = require("@civ-clone/core-random");
/** The engine event for soldiers who broke ranks: `(unit, withdrew, from)`, once `unit` has gone after `withdrew`. */
exports.BROKE_RANKS_EVENT = 'battle:broke-ranks';
const feintRuleId = (id) => `${id}:unit/moved/breaks-ranks`;
exports.feintRuleId = feintRuleId;
/** The chance that `unit` goes after someone withdrawing from beside it. */
const breakingChance = (game, { chance, steadiedBy = [], steadies = 0 }, unit) => Math.max(0, chance -
    steadies *
        (0, kinds_1.comrades)(game.units, unit, (other) => (0, kinds_1.isOf)(other, steadiedBy)).length);
exports.breakingChance = breakingChance;
/**
 * A retreat, feigned or not, that tempts the enemy out of its line. When a unit of `feigns` moves from beside an enemy
 *  of `breaks` to where none of that enemy's tile is beside it, the enemy may go after it: onto the tile it left, or
 *  the nearest free tile to it. It leaves its place in the wall, and whatever ground it stood on, and has no moves
 *  left to go back with. At most one from each tile goes, and only onto a tile nobody holds.
 *
 * It is for either side, and a computer player's soldiers and a person's break alike.
 */
const feintRules = (game, options) => {
    const { id, feigns, breaks, random = core_random_1.instance } = options;
    return [
        new Moved_1.default((0, exports.feintRuleId)(id), 
        // After the rule set's own, so the one who withdrew is where it was going, and seen there.
        new Low_1.default(), new Criterion_1.default((unit, action) => action instanceof Move_1.default &&
            (0, kinds_1.isOf)(unit, feigns) &&
            !unit.destroyed() &&
            action.from() !== unit.tile()), new Effect_1.default((unit, action) => {
            const left = action.from(), near = new Set([unit.tile(), ...unit.tile().getNeighbours()]), tempted = (0, kinds_1.beside)(game.units, left, (other) => other.player() !== unit.player() &&
                (0, kinds_1.isOf)(other, breaks) &&
                // Still beside it, there is nobody to chase.
                !near.has(other.tile())), asked = new Set();
            tempted.forEach((other) => {
                if (asked.has(other.tile())) {
                    return;
                }
                asked.add(other.tile());
                if (random() >= (0, exports.breakingChance)(game, options, other)) {
                    return;
                }
                const from = other.tile(), to = [left, ...left.getNeighbours()].find((tile) => tile !== from &&
                    from.getNeighbours().includes(tile) &&
                    (tile === left || near.has(tile)) &&
                    tile.isLand() === from.isLand() &&
                    game.cities.getByTile(tile) === null &&
                    game.units.getByTile(tile).length === 0);
                if (to === undefined) {
                    return;
                }
                // Not a move of its player's: it costs nothing and asks nobody. Processed as one, so that what follows a
                //  move (what it sees, what others see of it) follows this.
                const chase = new Move_1.default(from, to, other, game.rules);
                // Out of its line, it is no longer dug in.
                game.unitImprovements
                    .getByUnit(other)
                    .forEach((improvement) => game.unitImprovements.unregister(improvement));
                other.setBusy();
                other.setTile(to);
                other.moves().set(0);
                game.rules.process(Moved_1.default, other, chase);
                other.setActive(false);
                game.engine.emit(exports.BROKE_RANKS_EVENT, other, unit, from);
            });
        })),
    ];
};
exports.feintRules = feintRules;
exports.default = exports.feintRules;
//# sourceMappingURL=feint.js.map
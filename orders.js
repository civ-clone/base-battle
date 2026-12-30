"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerOrders = exports.ordersPriorityRuleId = exports.FollowOrders = exports.stepsTo = exports.oddsAt = void 0;
const Attack_1 = require("@civ-clone/base-unit-action-attack/Attack");
const CaptureCity_1 = require("@civ-clone/base-unit-action-capture-city/CaptureCity");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const DefenderRank_1 = require("@civ-clone/core-unit/Rules/DefenderRank");
const Disembark_1 = require("@civ-clone/base-unit-action-disembark/Disembark");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const Fortify_1 = require("@civ-clone/base-unit-action-fortify/Fortify");
const Move_1 = require("@civ-clone/base-unit-action-move/Move");
const Naval_1 = require("@civ-clone/base-unit-type-naval/Naval");
const NoOrders_1 = require("@civ-clone/base-unit-action-no-orders/NoOrders");
const Priority_1 = require("@civ-clone/core-rule/Priority");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
const Priority_2 = require("@civ-clone/core-strategy/Rules/Priority");
const Unit_1 = require("@civ-clone/core-unit/Unit");
const CombatModifiers_1 = require("@civ-clone/base-combat-rounds/lib/CombatModifiers");
const CanEnter_1 = require("@civ-clone/core-unit/Rules/CanEnter");
const rounds_1 = require("@civ-clone/base-combat-rounds/lib/rounds");
const combatRoundsRules_1 = require("@civ-clone/base-combat-rounds/lib/combatRoundsRules");
const combat_1 = require("./combat");
const strength_1 = require("@civ-clone/core-unit/strength");
/**
 * The chance that `attacker` would beat whoever defends `tile`, from the hit points each has left, or 0 where there is
 *  nobody to fight.
 */
const oddsAt = (game, attacker, tile) => {
    const ranked = game.rules.get(DefenderRank_1.default).length > 0, [defending] = game.units
        .getByTile(tile)
        .map((unit) => {
        const [attack, defence] = (0, strength_1.default)(attacker, unit, game.rules), 
        // Whom the attack itself would find defending.
        score = ranked
            ? game.rules
                .process(DefenderRank_1.default, attacker, unit, attack, defence)
                .find((rank) => rank !== undefined)
            : undefined;
        return [unit, attack, defence, score !== null && score !== void 0 ? score : defence.value()];
    })
        .sort(([, , , a], [, , , b]) => b - a);
    if (defending === undefined) {
        return 0;
    }
    const [defender, attack, defence] = defending, terms = (0, CombatModifiers_1.applyCombatModifiers)(game.rules, attacker, defender, (0, combatRoundsRules_1.combatTerms)(attacker, defender, attack, defence, Math.min(1, attacker.moves().value())));
    return (0, rounds_1.combatOdds)((0, rounds_1.rollRange)(terms.attack, combat_1.STRENGTH_SCALE), (0, rounds_1.rollRange)(terms.defence, combat_1.STRENGTH_SCALE), attacker.hitPoints()[0], defender.hitPoints()[0], Math.max(0, terms.attackerFirepower), Math.max(0, terms.defenderFirepower), terms.defenderRerolls);
};
exports.oddsAt = oddsAt;
/**
 * How many steps each tile is from `to`, over the tiles `open` says can be gone through, whoever stands on them: those
 *  of `to`'s own kind, land or water, if not given. One that can't be reached isn't there.
 */
const stepsTo = (to, open = (tile) => tile.isLand() === to.isLand()) => {
    const steps = new Map([[to, 0]]), queue = [to];
    for (let index = 0; index < queue.length; index++) {
        const tile = queue[index], next = steps.get(tile) + 1;
        tile.getNeighbours().forEach((neighbour) => {
            if (!steps.has(neighbour) && open(neighbour)) {
                steps.set(neighbour, next);
                queue.push(neighbour);
            }
        });
    }
    return steps;
};
exports.stepsTo = stepsTo;
const actionOf = (unit, tile, Type) => 
// Its own class, not one that extends it: a sneak attack is one of those, and breaks a treaty.
unit
    .actions(tile)
    .find((action) => action.constructor === Type);
/**
 * Orders for a computer player's units, ahead of its own strategies: `orderFor` is asked about each as it comes to act,
 *  and again after each thing it does. Nothing is remembered from one turn to the next, so a saved game goes on as it
 *  would have: work the order out from the turn and the map.
 */
class FollowOrders extends Strategy_1.default {
    constructor(game, orderFor) {
        super(game.rules);
        this.game = game;
        this.orderFor = orderFor;
    }
    handles(action) {
        return action.value() instanceof Unit_1.default;
    }
    attempt(action) {
        const unit = action.value(), order = this.orderFor(unit);
        if (order === null) {
            return false;
        }
        if (order.type !== 'withdraw' && this.fight(unit, order.odds)) {
            return true;
        }
        if (order.type !== 'hold' && this.step(unit, order.to)) {
            return true;
        }
        const digIn = order.type === 'hold' && order.dig
            ? actionOf(unit, unit.tile(), Fortify_1.default)
            : undefined;
        unit.action(digIn !== null && digIn !== void 0 ? digIn : new NoOrders_1.default(unit.tile(), unit.tile(), unit, this.game.rules));
        return true;
    }
    // Attacks whoever beside it it has the best chance against, if that is good enough.
    fight(unit, odds) {
        const [best] = unit
            .tile()
            .getNeighbours()
            .flatMap((tile) => {
            const attack = actionOf(unit, tile, Attack_1.default);
            return attack === undefined
                ? []
                : [[attack, (0, exports.oddsAt)(this.game, unit, tile)]];
        })
            .filter(([, chance]) => chance >= odds)
            .sort(([, a], [, b]) => b - a);
        if (best === undefined) {
            return false;
        }
        unit.action(best[0]);
        return true;
    }
    // A step nearer to `to`, or along at the same distance where every nearer way is blocked, which is then all it does
    //  this turn: with nothing to pay for a step (a railroad), it would go back and forth for ever. Never back.
    step(unit, to) {
        const from = unit.tile(), afloat = unit instanceof Naval_1.default, steps = (0, exports.stepsTo)(to, (tile) => {
            var _a;
            // Where it is counts, though it be aboard, and a ship goes into its own ports.
            return tile === from ||
                ((0, CanEnter_1.canEnter)(unit, tile, from, this.game.rules) &&
                    (afloat
                        ? tile.isWater() ||
                            tile === to ||
                            ((_a = this.game.cities.getByTile(tile)) === null || _a === void 0 ? void 0 : _a.player()) === unit.player()
                        : tile.isLand()));
        }), now = steps.get(from);
        if (now === undefined || now === 0) {
            return false;
        }
        const [best] = from
            .getNeighbours()
            .flatMap((tile) => {
            var _a, _b;
            const away = steps.get(tile);
            if (away === undefined || away > now) {
                return [];
            }
            const move = (_b = (_a = actionOf(unit, tile, Move_1.default)) !== null && _a !== void 0 ? _a : actionOf(unit, tile, CaptureCity_1.default)) !== null && _b !== void 0 ? _b : actionOf(unit, tile, Disembark_1.default);
            return move === undefined
                ? []
                : [[move, away, this.game.units.getByTile(tile).length]];
        })
            .sort(([, a, crowd], [, b, otherCrowd]) => a - b || crowd - otherCrowd);
        if (best === undefined) {
            return false;
        }
        const [move, away] = best;
        unit.action(move);
        if (unit.destroyed() || unit.tile() === from) {
            return unit.destroyed();
        }
        if (away === now) {
            unit.moves().set(0);
            unit.setActive(false);
        }
        return true;
    }
}
exports.FollowOrders = FollowOrders;
const ordersPriorityRuleId = (id) => `${id}:strategy/priority/follow-orders`;
exports.ordersPriorityRuleId = ordersPriorityRuleId;
/** Has computer players in `game` follow `orderFor`, ahead of everything else they would do with a unit. */
const registerOrders = (game, id, orderFor) => {
    const orders = new FollowOrders(game, orderFor), first = new Priority_2.default((0, exports.ordersPriorityRuleId)(id), new Criterion_1.default((action, strategy) => strategy === orders), new Effect_1.default(() => new Priority_1.default(0)));
    game.rules.register(first);
    game.strategies.register(orders);
};
exports.registerOrders = registerOrders;
exports.default = exports.registerOrders;
//# sourceMappingURL=orders.js.map
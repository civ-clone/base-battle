"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerOrders = exports.ordersPriorityRuleId = exports.FollowOrders = exports.stepsTo = exports.oddsAt = void 0;
const Attack_1 = require("@civ-clone/base-unit-action-attack/Attack");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const Move_1 = require("@civ-clone/base-unit-action-move/Move");
const NoOrders_1 = require("@civ-clone/base-unit-action-no-orders/NoOrders");
const Priority_1 = require("@civ-clone/core-rule/Priority");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
const Priority_2 = require("@civ-clone/core-strategy/Rules/Priority");
const Unit_1 = require("@civ-clone/core-unit/Unit");
const CombatModifiers_1 = require("@civ-clone/base-combat-rounds/lib/CombatModifiers");
const rounds_1 = require("@civ-clone/base-combat-rounds/lib/rounds");
const combatRoundsRules_1 = require("@civ-clone/base-combat-rounds/lib/combatRoundsRules");
const combat_1 = require("./combat");
const strength_1 = require("@civ-clone/core-unit/strength");
/**
 * The chance that `attacker` would beat whoever defends `tile`, from the hit points each has left, or 0 where there is
 *  nobody to fight.
 */
const oddsAt = (game, attacker, tile) => {
    const [defending] = game.units
        .getByTile(tile)
        .map((unit) => [
        unit,
        ...(0, strength_1.default)(attacker, unit, game.rules),
    ])
        .sort(([, , a], [, , b]) => b.value() - a.value());
    if (defending === undefined) {
        return 0;
    }
    const [defender, attack, defence] = defending, terms = (0, CombatModifiers_1.applyCombatModifiers)(game.rules, attacker, defender, (0, combatRoundsRules_1.combatTerms)(attacker, defender, attack, defence, Math.min(1, attacker.moves().value())));
    return (0, rounds_1.combatOdds)((0, rounds_1.rollRange)(terms.attack, combat_1.STRENGTH_SCALE), (0, rounds_1.rollRange)(terms.defence, combat_1.STRENGTH_SCALE), attacker.hitPoints()[0], defender.hitPoints()[0], Math.max(0, terms.attackerFirepower), Math.max(0, terms.defenderFirepower));
};
exports.oddsAt = oddsAt;
/**
 * How many steps each tile is from `to`, over tiles of its own kind (land or water), whoever stands on them. A tile
 *  that can't be reached isn't there. `open` says which tiles can be gone through at all: all of them, without.
 */
const stepsTo = (to, open = () => true) => {
    const steps = new Map([[to, 0]]), queue = [to];
    for (let index = 0; index < queue.length; index++) {
        const tile = queue[index], next = steps.get(tile) + 1;
        tile.getNeighbours().forEach((neighbour) => {
            if (!steps.has(neighbour) &&
                neighbour.isLand() === to.isLand() &&
                open(neighbour)) {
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
        unit.action(new NoOrders_1.default(unit.tile(), unit.tile(), unit, this.game.rules));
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
    // A step nearer to `to`, or along at the same distance where every nearer way is blocked. Never back.
    step(unit, to) {
        const from = unit.tile(), steps = (0, exports.stepsTo)(to), now = steps.get(from);
        if (now === undefined || now === 0) {
            return false;
        }
        const [best] = from
            .getNeighbours()
            .flatMap((tile) => {
            const away = steps.get(tile);
            if (away === undefined || away > now) {
                return [];
            }
            const move = actionOf(unit, tile, Move_1.default);
            return move === undefined
                ? []
                : [[move, away + this.game.units.getByTile(tile).length / 4]];
        })
            .sort(([, a], [, b]) => a - b);
        if (best === undefined) {
            return false;
        }
        unit.action(best[0]);
        return unit.tile() !== from;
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
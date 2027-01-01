"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hitPointsData = exports.combatRules = exports.leadershipBonus = exports.formationBonuses = exports.combatRuleIds = exports.STRENGTH_SCALE = void 0;
const Yields_1 = require("@civ-clone/core-unit/Yields");
const AdditionalData_1 = require("@civ-clone/core-data-object/AdditionalData");
const CombatModifiers_1 = require("@civ-clone/base-combat-rounds/lib/CombatModifiers");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const kinds_1 = require("./kinds");
const Low_1 = require("@civ-clone/core-rule/Priorities/Low");
const Strength_1 = require("@civ-clone/core-unit/Rules/Strength");
const Unit_1 = require("@civ-clone/core-unit/Unit");
const Yield_1 = require("@civ-clone/core-unit/Rules/Yield");
const combatRoundsRules_1 = require("@civ-clone/base-combat-rounds/lib/combatRoundsRules");
/** The steps a strength of 1 is fought in: what computer players work out their odds by. */
exports.STRENGTH_SCALE = 8;
// A share as a number of sixteenths, which are exact however often they are taken off: tenths leave a trace, and so a
//  fighter who has lost everything still standing.
const sixteenths = (share) => share <= 0 ? 0 : Math.max(1, Math.round(share * 16)) / 16;
/** The ids of the rules `combatRules` makes. */
const combatRuleIds = (id) => ({
    firepower: `${id}:unit/yield/firepower`,
    formation: `${id}:unit/strength/formation`,
    hitPoints: `${id}:unit/yield/hit-points`,
    leadership: `${id}:unit/strength/leadership`,
    matchups: `${id}:unit/strength/matchups`,
    resolver: `${id}:unit/combat-resolver`,
    volleys: `${id}:unit/combat-modifiers/volleys`,
});
exports.combatRuleIds = combatRuleIds;
const multiply = (strength, by, name) => strength.add(strength.value() * (by - 1), name);
/**
 * What the formations of a side add to a defender's strength, each with its share of it: `[['ShieldWall', 0.4]]`.
 *  Against `attacker`, if one is given, those that are no shelter from it are left out.
 */
const formationBonuses = (game, formations, unit, attacker) => formations
    .filter(({ units, except = [] }) => (0, kinds_1.isOf)(unit, units) && !(attacker !== undefined && (0, kinds_1.isOf)(attacker, except)))
    .map(({ name, units, each, most }) => [
    name,
    Math.min(most, each *
        (0, kinds_1.comrades)(game.units, unit, (other) => (0, kinds_1.isOf)(other, units)).length),
])
    .filter(([, share]) => share > 0);
exports.formationBonuses = formationBonuses;
/** What a leader on `unit`'s tile, or beside it, adds to its strength, as a share of it: 0 for a unit with none near. */
const leadershipBonus = (game, leadership, unit) => leadership !== undefined &&
    (0, kinds_1.comrades)(game.units, unit, (other) => (0, kinds_1.isOf)(other, leadership.leaders)).length > 0
    ? leadership.strength - 1
    : 0;
exports.leadershipBonus = leadershipBonus;
/**
 * Battles that wear units down. An attack is fought in rounds, each costing the loser of it a hit point, until one
 *  side has none: the winner keeps its wounds, and is weaker for them in its next fight. For a game whose battles were
 *  a single roll. What a rule set does besides when a unit is beaten (its whole stack going with it, say) is its own
 *  rules', to switch off by their ids.
 *
 * The strengths fought at are the rule set's (the ground, being dug in), then each of `matchups`, `formations` and
 *  `leadership` that applies, multiplied together.
 */
const combatRules = (game, { id, hitPoints = [], everyone = 10, firepower = 1, volleys, matchups = [], formations = [], leadership, }) => {
    const ids = (0, exports.combatRuleIds)(id), led = (unit) => (0, exports.leadershipBonus)(game, leadership, unit) !== 0;
    return [
        new Yield_1.Yield(ids.hitPoints, new Criterion_1.default((unit, unitYield) => unitYield instanceof Yields_1.HitPoints), new Effect_1.default((unit, unitYield) => unitYield.set(hitPoints.reduce((most, [UnitType, own]) => unit instanceof UnitType ? own : most, everyone), ids.hitPoints))),
        new Yield_1.Yield(ids.firepower, new Criterion_1.default((unit, unitYield) => unitYield instanceof Yields_1.Firepower), new Effect_1.default((unit, unitYield) => unitYield.set(sixteenths(firepower), ids.firepower))),
        ...(0, combatRoundsRules_1.combatRoundsRules)({ ruleRegistry: game.rules }, { id: ids.resolver, strengthScale: exports.STRENGTH_SCALE }),
        new CombatModifiers_1.CombatModifiers(ids.volleys, new Criterion_1.default((attacker) => volleys !== undefined && (0, kinds_1.isOf)(attacker, volleys.units)), new Effect_1.default((attacker, defender, terms) => ({
            ...terms,
            defenderFirepower: terms.defenderFirepower * sixteenths(volleys.taken),
        }))),
        new Strength_1.default(ids.matchups, new Low_1.default(), new Effect_1.default((attacker, defender, attack, defence) => matchups.forEach((matchup) => {
            if (matchup.attack !== undefined &&
                attacker instanceof matchup.unit &&
                defender instanceof matchup.against) {
                multiply(attack, matchup.attack, 'Matchup');
            }
            if (matchup.defence !== undefined &&
                defender instanceof matchup.unit &&
                attacker instanceof matchup.against) {
                multiply(defence, matchup.defence, 'Matchup');
            }
        }))),
        new Strength_1.default(ids.formation, new Low_1.default(), new Effect_1.default((attacker, defender, attack, defence) => (0, exports.formationBonuses)(game, formations, defender, attacker).forEach(([name, share]) => multiply(defence, 1 + share, name)))),
        new Strength_1.default(ids.leadership, new Low_1.default(), new Effect_1.default((attacker, defender, attack, defence) => {
            if (led(attacker)) {
                multiply(attack, leadership.strength, 'Leadership');
            }
            if (led(defender)) {
                multiply(defence, leadership.strength, 'Leadership');
            }
        })),
    ];
};
exports.combatRules = combatRules;
/**
 * Each unit's hit points as `hitPoints`, `{ current, max }`, among its own data: what a UI draws a wounded unit's bar
 *  from. For `game.additionalData.register(...)`.
 */
const hitPointsData = () => new AdditionalData_1.default(Unit_1.default, 'hitPoints', (unit) => {
    const [current, max] = unit.hitPoints();
    return max > 0 ? { current, max } : null;
});
exports.hitPointsData = hitPointsData;
exports.default = exports.combatRules;
//# sourceMappingURL=combat.js.map
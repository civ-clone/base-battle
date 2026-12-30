import {
  BROKE_RANKS_EVENT,
  CombatOptions,
  Order,
  breakingChance,
  combatRules,
  feintRules,
  formationBonuses,
  hitPointsData,
  oddsAt,
  registerOrders,
  stepsTo,
} from '../index';
import setUp, { Foot, Guard, Horse, King } from './lib/setUp';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Unit from '@civ-clone/core-unit/Unit';
import { expect } from 'chai';
import strength from '@civ-clone/core-unit/strength';

const WALL = { name: 'ShieldWall', units: [Foot], each: 0.25, most: 0.5 },
  OPTIONS: CombatOptions = {
    id: 'test',
    hitPoints: [
      [Foot, 8],
      [Guard, 12],
    ],
    formations: [WALL],
    leadership: { leaders: [King], strength: 1.5 },
    matchups: [
      { unit: Horse, against: Guard, attack: 0.5 },
      { unit: Guard, against: Horse, defence: 2 },
    ],
  },
  battle = async () => {
    const set = await setUp();

    set.game.rules.register(...combatRules(set.game, OPTIONS));

    return {
      ...set,
      strengths: (attacker: Unit, defender: Unit): [number, number] => {
        const [attack, defence] = strength(attacker, defender, set.game.rules);

        return [attack.value(), defence.value()];
      },
    };
  };

describe('combat', (): void => {
  it('gives each kind its hit points, the last that fits counting', async (): Promise<void> => {
    const { harold, unit } = await battle();

    expect(unit(harold, Foot, 1, 1).hitPoints()).eql([8, 8]);
    expect(unit(harold, Guard, 1, 1).hitPoints()).eql([12, 12]);
    expect(unit(harold, King, 1, 1).hitPoints()).eql([10, 10]);
    expect(hitPointsData().data(unit(harold, Foot, 1, 1))).eql({
      current: 8,
      max: 8,
    });
  });

  it('wears the winner down, and destroys only the one who fought', async (): Promise<void> => {
    const { act, game, harold, unit, william } = await battle(),
      units = [
        unit(harold, Foot, 2, 2),
        unit(harold, Foot, 2, 2),
        unit(william, Foot, 3, 2),
      ];

    act(units[2], 2, 2);

    const left = game.units.entries();

    expect(left).length(2);

    const winner = left.find((one) => one.damage() > 0);

    expect(winner === undefined || winner.hitPoints()[0] > 0).true;
  });

  it('multiplies strengths for a matchup, on the side it is for alone', async (): Promise<void> => {
    const { harold, strengths, unit, william } = await battle(),
      horse = unit(william, Horse, 3, 3),
      guard = unit(harold, Guard, 4, 4),
      foot = unit(harold, Foot, 1, 1);

    expect(strengths(horse, guard)).eql([2, 6]);
    expect(strengths(horse, foot)).eql([4, 2]);
    expect(strengths(guard, horse)).eql([3, 2]);
  });

  it('adds a share for each comrade in the wall, up to its most, and none for an enemy or anyone outside it', async (): Promise<void> => {
    const { game, harold, strengths, unit, william } = await battle(),
      foot = unit(harold, Foot, 2, 2),
      enemy = unit(william, Foot, 5, 5),
      share = (): number => formationBonuses(game, [WALL], foot)[0]?.[1] ?? 0;

    expect(share()).equal(0);
    unit(harold, King, 7, 7);
    unit(william, Foot, 3, 2);
    unit(harold, Horse, 2, 3);
    expect(share()).equal(0);
    unit(harold, Foot, 1, 2);
    expect(share()).equal(0.25);
    expect(strengths(enemy, foot)[1]).equal(2.5);
    // On its own tile, and one that extends it.
    unit(harold, Guard, 2, 2);
    unit(harold, Foot, 1, 1);
    expect(share()).equal(0.5);
    expect(strengths(enemy, foot)[1]).equal(3);
  });

  it('strengthens those beside a leader, attacking and defending, and not the leader', async (): Promise<void> => {
    const { harold, strengths, unit, william } = await battle(),
      horse = unit(harold, Horse, 2, 2),
      enemy = unit(william, Horse, 3, 3),
      king = unit(harold, King, 6, 6);

    expect(strengths(horse, enemy)).eql([4, 2]);
    unit(harold, King, 2, 3);
    expect(strengths(horse, enemy)).eql([6, 2]);
    expect(strengths(enemy, horse)).eql([4, 3]);
    expect(strengths(enemy, king)[1]).equal(1);
  });
});

describe('a feigned retreat', (): void => {
  const options = {
      id: 'test',
      feigns: [Horse],
      breaks: [Foot],
      steadiedBy: [Guard],
      chance: 0.6,
      steadies: 0.4,
    },
    field = async (roll: number, extra: object = {}) => {
      const set = await setUp(),
        broke: [Unit, Unit][] = [];

      set.game.rules.register(
        ...feintRules(set.game, { ...options, ...extra, random: () => roll })
      );
      set.game.engine.on(BROKE_RANKS_EVENT, (unit, withdrew) => {
        broke.push([unit, withdrew]);
      });

      return { ...set, broke };
    };

  it('draws one from each tile after the horse, onto the tile it left, with no moves left', async (): Promise<void> => {
    const { act, at, broke, harold, unit, william } = await field(0.5),
      wall = [unit(harold, Foot, 2, 2), unit(harold, Foot, 2, 2)],
      horse = unit(william, Horse, 3, 2);

    act(horse, 4, 2);

    expect(at(wall[0])).eql([3, 2]);
    expect(at(wall[1])).eql([2, 2]);
    expect(wall[0].moves().value()).equal(0);
    expect(broke).eql([[wall[0], horse]]);
  });

  it('tempts nobody it is still beside, nor for a move by anyone but the horse', async (): Promise<void> => {
    const { act, at, broke, harold, unit, william } = await field(0),
      wall = unit(harold, Foot, 2, 2);

    act(unit(william, Horse, 3, 2), 3, 3);
    act(unit(william, Guard, 1, 3), 0, 4);

    expect(at(wall)).eql([2, 2]);
    expect(broke).eql([]);
  });

  it('is resisted by the steady, and by those they stand with', async (): Promise<void> => {
    const { act, at, game, harold, unit, william } = await field(0.5),
      wall = unit(harold, Foot, 2, 2);

    expect(breakingChance(game, options, wall)).equal(0.6);
    unit(harold, Guard, 1, 2);
    expect(breakingChance(game, options, wall)).closeTo(0.2, 1e-9);
    act(unit(william, Horse, 3, 2), 4, 2);
    expect(at(wall)).eql([2, 2]);
    unit(harold, Guard, 1, 1);
    expect(breakingChance(game, options, wall)).equal(0);
  });
});

describe('orders', (): void => {
  const commanded = async (orderFor: (unit: Unit) => Order | null) => {
    const set = await battle();

    registerOrders(set.game, 'test', orderFor);

    return {
      ...set,
      give: (unit: Unit): Promise<boolean> =>
        set.game.strategies.attempt(new PlayerAction(unit.player(), unit)),
    };
  };

  it('counts steps over land alone, and not to a tile that can’t be reached', async (): Promise<void> => {
    const { world } = await setUp(),
      steps = stepsTo(world.get(0, 0));

    expect(steps.get(world.get(7, 3))).equal(7);
    expect(steps.has(world.get(8, 3))).false;
  });

  it('advances a step at a time, holds, and withdraws', async (): Promise<void> => {
    const orders = new Map<Unit, Order>(),
      { at, give, unit, william, world } = await commanded(
        (one) => orders.get(one) ?? null
      ),
      foot = unit(william, Foot, 5, 5),
      to = world.get(1, 5);

    expect(await give(foot)).false;

    orders.set(foot, { type: 'hold', odds: 0.5 });
    expect(await give(foot)).true;
    expect(at(foot)).eql([5, 5]);

    foot.moves().set(1);
    orders.set(foot, { type: 'advance', to, odds: 0.5 });
    expect(await give(foot)).true;
    expect(at(foot)[0]).equal(4);

    foot.moves().set(1);
    orders.set(foot, { type: 'withdraw', to: world.get(7, 5) });
    expect(await give(foot)).true;
    expect(at(foot)[0]).equal(5);
  });

  it('attacks beside it only at the odds it is given', async (): Promise<void> => {
    let odds = 1;

    const { at, game, give, harold, unit, william, world } = await commanded(
        () => ({ type: 'hold', odds })
      ),
      horse = unit(william, Horse, 3, 3),
      king = unit(harold, King, 4, 3),
      chance = oddsAt(game, horse, world.get(4, 3));

    expect(chance).within(0.9, 0.9999999);
    expect(oddsAt(game, horse, world.get(2, 3))).equal(0);

    await give(horse);
    expect(king.damage()).equal(0);
    expect(horse.damage()).equal(0);

    odds = 0.5;
    horse.moves().set(1);
    await give(horse);

    expect(king.destroyed() || horse.destroyed()).true;
    expect(at(horse)).eql([3, 3]);
  });
});

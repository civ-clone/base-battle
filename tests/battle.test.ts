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
  standingData,
  standingTiles,
  stepsTo,
} from '../index';
import setUp, { Foot, Guard, Horse, King } from './lib/setUp';
import ActionRule from '@civ-clone/core-unit/Rules/Action';
import CanEnter from '@civ-clone/core-unit/Rules/CanEnter';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Fortified from '@civ-clone/base-unit-improvement-fortified/UnitImprovements/Fortified';
import Fortify from '@civ-clone/base-unit-action-fortify/Fortify';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import UnitImprovement from '@civ-clone/core-unit-improvement/UnitImprovement';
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

  it('takes a firepower that comes out even', async (): Promise<void> => {
    const { game, harold, unit } = await setUp();

    game.rules.register(
      ...combatRules(game, { id: 'even', hitPoints: [], firepower: 1.2 })
    );
    expect(unit(harold, Foot, 2, 2).firepower().value()).equal(1.1875);
  });

  it('counts nobody at sea as a comrade of those ashore', async (): Promise<void> => {
    const { game, harold, unit } = await battle(),
      foot = unit(harold, Foot, 7, 2);

    unit(harold, Foot, 8, 2);
    expect(formationBonuses(game, [WALL], foot)).eql([]);
    unit(harold, Foot, 6, 2);
    expect(formationBonuses(game, [WALL], foot)).eql([['ShieldWall', 0.25]]);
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

describe('what a unit has from where it stands', (): void => {
  const standing = async () => {
    const set = await battle(),
      data = standingData(set.game, OPTIONS);

    return {
      ...set,
      of: (unit: Unit): { [key: string]: unknown } =>
        Object.fromEntries(
          data.map((item) => [item.key(), item.data(unit)] as [string, unknown])
        ),
    };
  };

  it('says who leads, who is led and what shelters them, only from their own side', async (): Promise<void> => {
    const { harold, of, unit, william } = await standing(),
      foot = unit(harold, Foot, 2, 2),
      enemy = unit(william, Foot, 3, 3);

    expect(of(foot)).eql({ leads: false, led: 0, sheltered: [] });

    const king = unit(harold, King, 2, 3);

    unit(harold, Foot, 1, 2);

    expect(of(foot)).eql({
      leads: false,
      led: 0.5,
      sheltered: [{ name: 'ShieldWall', share: 0.25 }],
    });
    expect(of(king)).eql({ leads: true, led: 0, sheltered: [] });
    expect(of(enemy)).eql({ leads: false, led: 0, sheltered: [] });

    king.destroy();
    expect(of(foot).led).equal(0);
    expect(of(king)).eql({ leads: true, led: 0, sheltered: [] });
  });

  it('gives shares that come out even, whatever a formation is no shelter from', async (): Promise<void> => {
    const { game, harold, unit } = await battle(),
      foot = unit(harold, Foot, 2, 2),
      wall = { ...WALL, each: 0.1, except: [Horse] };

    unit(harold, Foot, 1, 2);
    unit(harold, Foot, 2, 2);
    unit(harold, Foot, 3, 2);

    expect(
      standingData(game, { formations: [wall] }).map((item) => item.data(foot))
    ).eql([false, 0, [{ name: 'ShieldWall', share: 0.3 }]]);
  });

  it('has nobody led where nobody leads', async (): Promise<void> => {
    const { game, harold, unit } = await battle(),
      foot = unit(harold, Foot, 2, 2);

    unit(harold, King, 2, 3);
    expect(standingData(game, {}).map((item) => item.data(foot))).eql([
      false,
      0,
      [],
    ]);
  });

  it('changes on the tiles a unit comes to or leaves, and those beside them, each once', async (): Promise<void> => {
    const { world } = await battle(),
      tiles = standingTiles(world.get(2, 2), world.get(3, 2));

    expect(tiles).length(12);
    expect(new Set(tiles).size).equal(12);
    // At a corner of a map that doesn't wrap, only what is there.
    expect(standingTiles(world.get(0, 0))).length(4);
    expect(tiles).include(world.get(1, 1)).and.include(world.get(4, 3));
  });
});

describe('volleys and firepower', (): void => {
  it('costs an archer who attacks a share of each round it loses, and is no shelter behind a wall', async (): Promise<void> => {
    const { game, harold, unit, william } = await setUp(),
      wall = { ...WALL, except: [Horse] },
      archer = unit(william, Horse, 3, 2),
      foot = unit(harold, Foot, 2, 2),
      odds = (): number => oddsAt(game, archer, foot.tile());

    unit(harold, Foot, 1, 2);
    expect(formationBonuses(game, [wall], foot)).length(1);
    expect(formationBonuses(game, [wall], foot, archer)).eql([]);

    const rules = combatRules(game, {
      id: 'plain',
      hitPoints: [],
      firepower: 2,
    });

    game.rules.register(...rules);
    expect(archer.firepower().value()).equal(2);

    const plain = odds();

    rules.forEach((rule) => game.rules.unregister(rule));
    game.rules.register(
      ...combatRules(game, {
        id: 'volleys',
        hitPoints: [],
        firepower: 2,
        volleys: { units: [Horse], taken: 0.5 },
      })
    );
    expect(odds()).above(plain);
  });

  it('takes a share that comes out even, so nobody is left standing with nothing', async (): Promise<void> => {
    const { act, game, harold, unit, william } = await setUp();

    game.rules.register(
      ...combatRules(game, {
        id: 'volleys',
        hitPoints: [],
        volleys: { units: [Horse], taken: 0.2 },
      })
    );

    for (let fought = 0; fought < 400; fought++) {
      const horse = unit(william, Horse, 3, 2),
        king = unit(harold, Guard, 2, 2);

      act(horse, 2, 2);

      const [won, lost] = horse.destroyed() ? [king, horse] : [horse, king];

      expect(lost.destroyed()).true;
      expect(won.damage()).below(10);
      won.destroy();
    }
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

describe('who a feigned retreat leaves where they are', (): void => {
  const options = {
    id: 'test',
    feigns: [Horse],
    breaks: [Foot, Horse],
    chance: 1,
    random: () => 0,
  };

  it('is one chase for one retreat, whoever can both feign and break', async (): Promise<void> => {
    const { act, at, game, harold, unit, william } = await setUp();

    game.rules.register(...feintRules(game, options));

    const chaser = unit(harold, Horse, 2, 2),
      // Beside where the chaser stood, and would be tempted by its going.
      other = unit(william, Horse, 1, 2);

    act(unit(william, Horse, 3, 2), 4, 2);
    expect(at(chaser)).eql([3, 2]);
    expect(at(other)).eql([1, 2]);
  });

  it('goes nowhere a rule keeps it out of, and keeps what it has but its digging in', async (): Promise<void> => {
    const { act, at, game, harold, unit, william, world } = await setUp();

    game.rules.register(
      ...feintRules(game, options),
      new CanEnter(
        new Criterion((one: Unit, to: Tile): boolean => to === world.get(3, 2)),
        new Effect((): boolean => false)
      )
    );

    const foot = unit(harold, Foot, 2, 2);

    class Drilled extends UnitImprovement {}

    game.unitImprovements.register(new Drilled(foot), new Fortified(foot));
    act(unit(william, Horse, 3, 2), 4, 2);

    expect(at(foot)).not.eql([3, 2]);
    expect(at(foot)).not.eql([2, 2]);
    expect(
      game.unitImprovements
        .getByUnit(foot)
        .map(({ constructor }) => constructor)
    ).eql([Drilled]);
  });

  it('tempts nobody but an enemy', async (): Promise<void> => {
    const { act, at, game, harold, unit, william } = await setUp();

    game.rules.register(
      ...feintRules(game, { ...options, enemies: (): boolean => false })
    );

    const foot = unit(harold, Foot, 2, 2);

    act(unit(william, Horse, 3, 2), 4, 2);
    expect(at(foot)).eql([2, 2]);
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

  it('goes to where it is sent, however many are there', async (): Promise<void> => {
    const { at, give, unit, william, world } = await commanded(() => ({
        type: 'advance',
        to: world.get(3, 2),
        odds: 0.5,
      })),
      foot = unit(william, Foot, 2, 2);

    Array.from({ length: 6 }, () => unit(william, Foot, 3, 2));
    await give(foot);
    expect(at(foot)).eql([3, 2]);
  });

  it('is done for the turn once it goes along and not nearer, however many moves it has', async (): Promise<void> => {
    const { at, give, harold, unit, william, world } = await commanded(() => ({
        type: 'advance',
        to: world.get(6, 2),
        // Nobody is worth attacking.
        odds: 2,
      })),
      horse = unit(william, Horse, 3, 2);

    [1, 2, 3].forEach((y) => unit(harold, Foot, 4, y));
    await give(horse);

    expect(at(horse)[0]).equal(3);
    expect(at(horse)[1]).not.equal(2);
    expect(horse.moves().value()).equal(0);
  });

  it('digs in when told to and there is nobody to fight', async (): Promise<void> => {
    const { game, give, unit, william } = await commanded(() => ({
        type: 'hold',
        odds: 0.5,
        dig: true,
      })),
      foot = unit(william, Foot, 2, 2);

    // Where there is no digging in, it stands.
    await give(foot);
    expect(foot.moves().value()).equal(0);

    foot.moves().set(1);
    game.rules.register(
      new ActionRule(
        new Criterion((one: Unit, to: Tile, from: Tile) => to === from),
        new Effect(
          (one: Unit, to: Tile, from: Tile) =>
            new Fortify(
              from,
              to,
              one,
              game.rules,
              game.turn,
              game.unitImprovements
            )
        )
      )
    );
    await give(foot);
    expect(foot.busy()).not.equal(null);
    expect(foot.busy()).not.equal(undefined);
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

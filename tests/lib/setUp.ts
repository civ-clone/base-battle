import {
  Attack as AttackYield,
  Defence,
  Movement,
} from '@civ-clone/core-unit/Yields';
import { Land, Water } from '@civ-clone/core-terrain/Types';
import ActionRule from '@civ-clone/core-unit/Rules/Action';
import Attack from '@civ-clone/base-unit-action-attack/Attack';
import Criterion from '@civ-clone/core-rule/Criterion';
import Defeated from '@civ-clone/core-unit/Rules/Defeated';
import Destroyed from '@civ-clone/core-unit/Rules/Destroyed';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Generator from '@civ-clone/core-world-generator/Generator';
import Move from '@civ-clone/base-unit-action-move/Move';
import Player from '@civ-clone/core-player/Player';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import UnitCreated from '@civ-clone/core-unit/Rules/Created';
import { Yield as UnitYield } from '@civ-clone/core-unit/Rules/Yield';
import ValidateMove from '@civ-clone/core-unit/Rules/ValidateMove';
import World from '@civ-clone/core-world/World';
import Yield from '@civ-clone/core-yield/Yield';

export class Field extends Land {}
export class Sea extends Water {}

export class Foot extends Unit {}
export class Guard extends Foot {}
export class Horse extends Unit {}
export class King extends Unit {}

const STATS = new Map<unknown, [number, number, number]>([
  [Foot, [2, 2, 1]],
  [Guard, [3, 3, 1]],
  [Horse, [4, 2, 2]],
  [King, [1, 1, 1]],
]);

/** A field 9 tiles by 9 with a strip of sea down its east edge, two players and the least a rule set does. */
export const setUp = async () => {
  const game = new Game();

  class Fields extends Generator {
    async generate(): Promise<Terrain[]> {
      return Array.from({ length: 81 }, (_, index) =>
        index % 9 === 8 ? new Sea() : new Field()
      );
    }
  }

  const enemyAt = (unit: Unit, to: Tile): boolean =>
    game.units.getByTile(to).some((other) => other.player() !== unit.player());

  game.rules.register(
    new UnitCreated(
      new Effect((unit: Unit): void => {
        game.units.register(unit);
        unit.moves().set(unit.movement().value());
      })
    ),
    new UnitYield(
      new Effect((unit: Unit, unitYield: Yield): void => {
        const stats = STATS.get(unit.constructor)!,
          index = [AttackYield, Defence, Movement].findIndex(
            (Type) => unitYield instanceof Type
          );

        if (index !== -1) {
          unitYield.set(stats[index], 'test');
        }
      })
    ),
    new Defeated(
      new Effect((unit: Unit, by: Unit): void => unit.destroy(by.player()))
    ),
    new Destroyed(
      new Effect((unit: Unit): void => {
        game.units.unregister(unit);
        unit.setDestroyed();
      })
    ),
    new ValidateMove(
      new Criterion((unit: Unit): boolean => unit.moves().value() > 0),
      new Effect((unit: Unit): boolean => {
        unit.moves().subtract(1);

        return true;
      })
    ),
    new ActionRule(
      new Criterion(
        (unit: Unit, to: Tile, from: Tile): boolean =>
          to !== from &&
          unit.moves().value() > 0 &&
          to.isLand() &&
          !enemyAt(unit, to)
      ),
      new Effect(
        (unit: Unit, to: Tile, from: Tile) =>
          new Move(from, to, unit, game.rules)
      )
    ),
    new ActionRule(
      new Criterion(
        (unit: Unit, to: Tile): boolean =>
          unit.moves().value() > 0 && enemyAt(unit, to)
      ),
      new Effect(
        (unit: Unit, to: Tile, from: Tile) =>
          new Attack(from, to, unit, game.rules, game.units, () => 0.99)
      )
    )
  );

  const world = await new World(
      new Fields(9, 9, { wrap: { x: false, y: false } } as any),
      game.rules,
      game.landMasses
    ).build(),
    [harold, william] = [new Player(game.rules), new Player(game.rules)];

  game.players.register(harold, william);

  return {
    game,
    world,
    harold,
    william,
    unit: (player: Player, UnitType: typeof Unit, x: number, y: number): Unit =>
      new UnitType(null, player, world.get(x, y), game.rules),
    at: (unit: Unit): [number, number] => [unit.tile().x(), unit.tile().y()],
    /** The unit's only action of `Type` onto the tile. */
    act: (unit: Unit, x: number, y: number): void =>
      unit.action(unit.actions(world.get(x, y))[0]),
  };
};

export default setUp;

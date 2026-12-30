import { Kind, beside, comrades, isOf } from './kinds';
import Action from '@civ-clone/core-unit/Action';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Low from '@civ-clone/core-rule/Priorities/Low';
import Move from '@civ-clone/base-unit-action-move/Move';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Rule from '@civ-clone/core-rule/Rule';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import { instance as rngInstance } from '@civ-clone/core-random';

/** The engine event for soldiers who broke ranks: `(unit, withdrew, from)`, once `unit` has gone after `withdrew`. */
export const BROKE_RANKS_EVENT = 'battle:broke-ranks';

export type FeintOptions = {
  /** Begins the rule's id. */
  id: string;
  /** Whose withdrawal tempts: horsemen, say. */
  feigns: readonly Kind[];
  /** Who may break ranks to chase them. */
  breaks: readonly Kind[];
  /** Who steadies them: each on the same tile or beside it takes `steadies` off the chance. */
  steadiedBy?: readonly Kind[];
  /** The chance that a unit beside the one withdrawing goes after it, from 0 to 1, with nobody to steady it. */
  chance: number;
  /** How much each of `steadiedBy` takes off it. */
  steadies?: number;
  random?: () => number;
};

export const feintRuleId = (id: string): string =>
  `${id}:unit/moved/breaks-ranks`;

/** The chance that `unit` goes after someone withdrawing from beside it. */
export const breakingChance = (
  game: Pick<Game, 'units'>,
  { chance, steadiedBy = [], steadies = 0 }: FeintOptions,
  unit: Unit
): number =>
  Math.max(
    0,
    chance -
      steadies *
        comrades(game.units, unit, (other: Unit): boolean =>
          isOf(other, steadiedBy)
        ).length
  );

/**
 * A retreat, feigned or not, that tempts the enemy out of its line. When a unit of `feigns` moves from beside an enemy
 *  of `breaks` to where none of that enemy's tile is beside it, the enemy may go after it: onto the tile it left, or
 *  the nearest free tile to it. It leaves its place in the wall, and whatever ground it stood on, and has no moves
 *  left to go back with. At most one from each tile goes, and only onto a tile nobody holds.
 *
 * It is for either side, and a computer player's soldiers and a person's break alike.
 */
export const feintRules = (game: Game, options: FeintOptions): Rule[] => {
  const { id, feigns, breaks, random = rngInstance } = options;

  return [
    new Moved(
      feintRuleId(id),
      // After the rule set's own, so the one who withdrew is where it was going, and seen there.
      new Low(),
      new Criterion(
        (unit: Unit, action: Action): boolean =>
          action instanceof Move &&
          isOf(unit, feigns) &&
          !unit.destroyed() &&
          action.from() !== unit.tile()
      ),
      new Effect((unit: Unit, action: Action): void => {
        const left = action.from(),
          near = new Set<Tile>([unit.tile(), ...unit.tile().getNeighbours()]),
          tempted = beside(
            game.units,
            left,
            (other: Unit): boolean =>
              other.player() !== unit.player() &&
              isOf(other, breaks) &&
              // Still beside it, there is nobody to chase.
              !near.has(other.tile())
          ),
          asked = new Set<Tile>();

        tempted.forEach((other: Unit): void => {
          if (asked.has(other.tile())) {
            return;
          }

          asked.add(other.tile());

          if (random() >= breakingChance(game, options, other)) {
            return;
          }

          const from = other.tile(),
            to = [left, ...left.getNeighbours()].find(
              (tile: Tile): boolean =>
                tile !== from &&
                from.getNeighbours().includes(tile) &&
                (tile === left || near.has(tile)) &&
                tile.isLand() === from.isLand() &&
                game.cities.getByTile(tile) === null &&
                game.units.getByTile(tile).length === 0
            );

          if (to === undefined) {
            return;
          }

          // Not a move of its player's: it costs nothing and asks nobody. Processed as one, so that what follows a
          //  move (what it sees, what others see of it) follows this.
          const chase = new Move(from, to, other, game.rules);

          // Out of its line, it is no longer dug in.
          game.unitImprovements
            .getByUnit(other)
            .forEach((improvement): void =>
              game.unitImprovements.unregister(improvement)
            );
          other.setBusy();
          other.setTile(to);
          other.moves().set(0);
          game.rules.process(Moved, other, chase);
          other.setActive(false);
          game.engine.emit(BROKE_RANKS_EVENT, other, unit, from);
        });
      })
    ),
  ];
};

export default feintRules;

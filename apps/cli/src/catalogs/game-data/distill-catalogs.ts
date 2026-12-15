import * as A from "effect/Array";
import * as Option from "effect/Option";
import * as Order from "effect/Order";

import {
  type CreatureBlueprint,
  type GameDataSnapshot,
  type LevelInfo,
} from "@frt/cli/catalogs/game-data/game-data-snapshot.ts";
import { currentRows } from "@frt/cli/catalogs/game-data/guid-table.ts";
import {
  objectNameOfObjectPath,
  packageKey,
  packageName,
} from "@frt/cli/catalogs/game-data/package-paths.ts";
import { resolveUnrealText } from "@frt/cli/catalogs/game-data/unreal-text.ts";

export type DistilledDungeon = {
  readonly dungeonId: string;
  readonly mapId: string;
  readonly name: string;
};

export type DistilledEncounter = {
  readonly dungeonId: string;
  readonly encounterId: string;
  readonly name: string;
};

export type DistilledUnit = {
  readonly dungeonIds: ReadonlyArray<string>;
  readonly id: string;
  readonly killScore: number | null;
  readonly name: string;
};

export type DistilledCatalogs = {
  readonly dungeons: ReadonlyArray<DistilledDungeon>;
  readonly encounters: ReadonlyArray<DistilledEncounter>;
  readonly units: ReadonlyArray<DistilledUnit>;
  readonly warnings: ReadonlyArray<string>;
};

const DUNGEON_LEVEL_TYPES: ReadonlySet<string> = new Set([
  "ECRLevelType::Adventure",
  "ECRLevelType::Dungeon",
]);

const ENCOUNTER_ROW = /^(.+?)(\d+)$/;

export const NumericIdOrder = Order.mapInput(Order.BigInt, (id: string) => {
  return BigInt(id);
});

type DungeonLevels = {
  readonly dungeon: DistilledDungeon;
  readonly folderKey: string;
  readonly levelName: string;
};

function folderOf(packagePath: string): string {
  return packagePath.slice(0, packagePath.lastIndexOf("/") + 1);
}

function persistentLevelPath(
  info: LevelInfo,
  snapshot: GameDataSnapshot,
): Option.Option<string> {
  return Option.orElse(info.levelWorldPackagePath, () => {
    const matches = snapshot.levels.filter((level) => {
      return (
        packageName(level.packagePath).toLowerCase() ===
        info.levelName.toLowerCase()
      );
    });

    return matches.length === 1 && matches[0] !== undefined
      ? Option.some(matches[0].packagePath)
      : Option.none();
  });
}

function lowestMapId(
  folderKey: string,
  snapshot: GameDataSnapshot,
): Option.Option<string> {
  const mapIdsByTexture = new Map(
    currentRows(snapshot.uiMapTable).map((row) => {
      return [row.name.toLowerCase(), row.netId] as const;
    }),
  );
  const mapIds = snapshot.levels
    .filter((level) => {
      return packageKey(level.packagePath).startsWith(folderKey);
    })
    .flatMap((level) => {
      return level.imports.flatMap((objectPath) => {
        const mapId = mapIdsByTexture.get(
          objectNameOfObjectPath(objectPath).toLowerCase(),
        );

        return mapId === undefined ? [] : [mapId];
      });
    });

  return A.head(A.sort(A.dedupe(mapIds), NumericIdOrder));
}

function distillDungeons(snapshot: GameDataSnapshot): {
  readonly dungeonLevels: ReadonlyArray<DungeonLevels>;
  readonly warnings: ReadonlyArray<string>;
} {
  const levelIds = new Map(
    currentRows(snapshot.levelIdTable).map((row) => {
      return [row.name, row.netId] as const;
    }),
  );
  const candidates = snapshot.levelInfos.filter((info) => {
    return info.isEnabledInGame && DUNGEON_LEVEL_TYPES.has(info.levelType);
  });

  const results = candidates.map((info) => {
    const dungeonId = levelIds.get(info.levelIdTag);
    const folderKey = persistentLevelPath(info, snapshot).pipe(
      Option.map((packagePath) => {
        return packageKey(folderOf(packagePath));
      }),
    );
    const mapId = Option.flatMap(folderKey, (key) => {
      return lowestMapId(key, snapshot);
    });
    const name = resolveUnrealText({
      localization: snapshot.localization,
      text: info.displayName,
    });

    if (
      dungeonId === undefined ||
      Option.isNone(folderKey) ||
      Option.isNone(mapId) ||
      Option.isNone(name)
    ) {
      return {
        warning: `Skipped level ${info.levelName}: ${[
          dungeonId === undefined ? `no ${info.levelIdTag} guid row` : null,
          Option.isNone(folderKey) ? "no persistent level" : null,
          Option.isNone(mapId) ? "no UIMaps texture in its levels" : null,
          Option.isNone(name) ? "no display name" : null,
        ]
          .filter((reason) => {
            return reason !== null;
          })
          .join(", ")}.`,
      } as const;
    }

    return {
      dungeonLevels: {
        dungeon: { dungeonId, mapId: mapId.value, name: name.value },
        folderKey: folderKey.value,
        levelName: info.levelName,
      },
    } as const;
  });

  const dungeonLevels = results.flatMap((result) => {
    return "dungeonLevels" in result ? [result.dungeonLevels] : [];
  });

  return {
    dungeonLevels: A.sort(
      A.dedupeWith(dungeonLevels, (left, right) => {
        return left.dungeon.dungeonId === right.dungeon.dungeonId;
      }),
      Order.mapInput(NumericIdOrder, (entry: DungeonLevels) => {
        return entry.dungeon.dungeonId;
      }),
    ),
    warnings: results.flatMap((result) => {
      return "warning" in result ? [result.warning] : [];
    }),
  };
}

function distillEncounters({
  dungeonLevels,
  encounterNames,
  snapshot,
}: {
  readonly dungeonLevels: ReadonlyArray<DungeonLevels>;
  readonly encounterNames: Readonly<Record<string, string>>;
  readonly snapshot: GameDataSnapshot;
}): {
  readonly encounters: ReadonlyArray<DistilledEncounter>;
  readonly warnings: ReadonlyArray<string>;
} {
  const dungeonIdsByLevelName = new Map(
    dungeonLevels.map((entry) => {
      return [entry.levelName.toLowerCase(), entry.dungeon.dungeonId] as const;
    }),
  );

  const results = currentRows(snapshot.encounterTable).flatMap(
    (
      row,
    ): ReadonlyArray<
      { readonly encounter: DistilledEncounter } | { readonly warning: string }
    > => {
      const levelName = ENCOUNTER_ROW.exec(row.name)?.[1];
      const dungeonId =
        levelName === undefined
          ? undefined
          : dungeonIdsByLevelName.get(levelName.toLowerCase());

      if (dungeonId === undefined) {
        return [];
      }

      const name = encounterNames[row.netId];

      return name === undefined
        ? [
            {
              warning: `Encounter ${row.netId} (${row.name}) in dungeon ${dungeonId} has no name in ENCOUNTER_NAMES, so it's left out.`,
            } as const,
          ]
        : [
            {
              encounter: { dungeonId, encounterId: row.netId, name },
            } as const,
          ];
    },
  );

  return {
    encounters: A.sort(
      results.flatMap((result) => {
        return "encounter" in result ? [result.encounter] : [];
      }),
      Order.mapInput(NumericIdOrder, (encounter: DistilledEncounter) => {
        return encounter.encounterId;
      }),
    ),
    warnings: results.flatMap((result) => {
      return "warning" in result ? [result.warning] : [];
    }),
  };
}

function placementsOf({
  creature,
  dungeonLevels,
  snapshot,
}: {
  readonly creature: CreatureBlueprint;
  readonly dungeonLevels: ReadonlyArray<DungeonLevels>;
  readonly snapshot: GameDataSnapshot;
}): ReadonlyArray<string> {
  const classKey = creature.classPath.toLowerCase();

  return dungeonLevels
    .filter((entry) => {
      return snapshot.levels.some((level) => {
        return (
          packageKey(level.packagePath).startsWith(entry.folderKey) &&
          level.classPaths.some((classPath) => {
            return classPath.toLowerCase() === classKey;
          })
        );
      });
    })
    .map((entry) => {
      return entry.dungeon.dungeonId;
    });
}

function distillUnits({
  dungeonLevels,
  snapshot,
}: {
  readonly dungeonLevels: ReadonlyArray<DungeonLevels>;
  readonly snapshot: GameDataSnapshot;
}): {
  readonly units: ReadonlyArray<DistilledUnit>;
  readonly warnings: ReadonlyArray<string>;
} {
  const results = snapshot.creatures.map((creature) => {
    const name = Option.flatMap(creature.displayName, (text) => {
      return resolveUnrealText({ localization: snapshot.localization, text });
    });

    if (Option.isNone(name)) {
      return {
        warning: `Unit ${creature.netId} (${creature.guidName}) has no display name, so it's left out.`,
      } as const;
    }

    const killScore = Option.flatMap(creature.characterId, (characterId) => {
      return Option.fromUndefinedOr(snapshot.killScores.get(characterId));
    });

    return {
      unit: {
        dungeonIds: A.sort(
          placementsOf({ creature, dungeonLevels, snapshot }),
          NumericIdOrder,
        ),
        id: creature.netId,
        killScore: Option.getOrNull(killScore),
        name: name.value,
      },
    } as const;
  });

  const blueprintNames = new Set(
    snapshot.creatures.map((creature) => {
      return creature.guidName;
    }),
  );
  const withoutBlueprint = currentRows(snapshot.creatureTable).filter((row) => {
    return !blueprintNames.has(row.name);
  });

  return {
    units: A.sort(
      results.flatMap((result) => {
        return "unit" in result ? [result.unit] : [];
      }),
      Order.mapInput(NumericIdOrder, (unit: DistilledUnit) => {
        return unit.id;
      }),
    ),
    warnings: [
      ...(withoutBlueprint.length === 0
        ? []
        : [
            `${withoutBlueprint.length} CRAICharacter rows have no blueprint in the dump (removed content), so they're left out: ${withoutBlueprint
              .map((row) => {
                return `${row.netId} ${row.name}`;
              })
              .join(", ")}.`,
          ]),
      ...results.flatMap((result) => {
        return "warning" in result ? [result.warning] : [];
      }),
    ],
  };
}

export function distillCatalogs({
  encounterNames,
  snapshot,
}: {
  readonly encounterNames: Readonly<Record<string, string>>;
  readonly snapshot: GameDataSnapshot;
}): DistilledCatalogs {
  const dungeons = distillDungeons(snapshot);
  const encounters = distillEncounters({
    dungeonLevels: dungeons.dungeonLevels,
    encounterNames,
    snapshot,
  });
  const units = distillUnits({
    dungeonLevels: dungeons.dungeonLevels,
    snapshot,
  });

  return {
    dungeons: dungeons.dungeonLevels.map((entry) => {
      return entry.dungeon;
    }),
    encounters: encounters.encounters,
    units: units.units,
    warnings: [...dungeons.warnings, ...encounters.warnings, ...units.warnings],
  };
}

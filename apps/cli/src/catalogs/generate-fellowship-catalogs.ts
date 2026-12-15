import * as A from "effect/Array";
import * as E from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Order from "effect/Order";
import * as Schema from "effect/Schema";

import { fixWithBiome } from "@frt/api/helpers/fix-with-biome.ts";
import { crossCheckCatalogs } from "@frt/cli/catalogs/combat-logs/cross-check-catalogs.ts";
import { readCombatLogObservations } from "@frt/cli/catalogs/combat-logs/read-combat-log-observations.ts";
import {
  ENCOUNTER_NAMES,
  UNIT_CATALOG_ADDITIONS,
  UNIT_CATALOG_OVERRIDES,
  type UnitCatalogOverride,
} from "@frt/cli/catalogs/fellowship-catalog-overrides.ts";
import {
  type DistilledUnit,
  distillCatalogs,
} from "@frt/cli/catalogs/game-data/distill-catalogs.ts";
import {
  findGameDataDumpDirectory,
  loadGameDataSnapshot,
} from "@frt/cli/catalogs/game-data/load-game-data-snapshot.ts";
import {
  FELLOWSHIP_DUNGEON_CATALOG_FILE_PATH,
  FELLOWSHIP_ENCOUNTER_CATALOG_FILE_PATH,
  FELLOWSHIP_UNIT_CATALOG_FILE_PATH,
} from "@frt/db/catalogs/catalog-paths.ts";
import { FellowshipDungeonCatalogFileSchema } from "@frt/db/catalogs/dungeon/fellowship-dungeon-catalog-schema.ts";
import { FellowshipEncounterCatalogFileSchema } from "@frt/db/catalogs/encounter/fellowship-encounter-catalog-schema.ts";
import { mergeFellowshipCatalogs } from "@frt/db/catalogs/load-effective-fellowship-catalogs.ts";
import { loadFellowshipSeasonalCatalogs } from "@frt/db/catalogs/seasonal/load-fellowship-seasonal-catalogs.ts";
import {
  type FellowshipUnitCatalog,
  FellowshipUnitCatalogFileSchema,
} from "@frt/db/catalogs/unit/fellowship-unit-catalog-schema.ts";

type FellowshipUnitCatalogEntry = FellowshipUnitCatalog[number];

const UnitIdOrder = Order.mapInput(
  Order.Tuple([Order.Boolean, Order.BigInt, Order.String]),
  (entry: FellowshipUnitCatalogEntry) => {
    const numeric = /^\d+$/.test(entry.id);

    return [numeric, numeric ? BigInt(entry.id) : 0n, entry.id] as const;
  },
);

function applyUnitOverride({
  allDungeonIds,
  override,
  unit,
}: {
  readonly allDungeonIds: ReadonlyArray<string>;
  readonly override: UnitCatalogOverride | undefined;
  readonly unit: DistilledUnit;
}): FellowshipUnitCatalogEntry {
  const base = {
    dungeonIds: unit.dungeonIds,
    groupKey: null,
    id: unit.id,
    killScore: unit.killScore,
    name: unit.name,
    status: "ACTIVE",
    variant: null,
  } satisfies FellowshipUnitCatalogEntry;

  if (override === undefined) {
    return base;
  }

  const { dungeonIds, ...fields } = override;

  return {
    ...base,
    ...fields,
    dungeonIds:
      dungeonIds === undefined
        ? base.dungeonIds
        : dungeonIds === "ALL_DUNGEONS"
          ? allDungeonIds
          : dungeonIds,
  };
}

function toJsonFile(value: unknown): string {
  // [KEEP] Pretty-printing is intentional for this generated human-readable artifact.
  return `${JSON.stringify(value, null, 2)}\n`;
}

const crossCheckWithCombatLogs = E.fnUntraced(function* ({
  catalogs,
  combatLogDirectory,
}: {
  readonly catalogs: Parameters<typeof crossCheckCatalogs>[0]["catalogs"];
  readonly combatLogDirectory: string;
}) {
  const read = yield* readCombatLogObservations(combatLogDirectory);

  if (Option.isNone(read)) {
    yield* E.logInfo("Skipped the combat-log cross-check: no combat logs.", {
      combatLogDirectory,
    });

    return;
  }

  const result = crossCheckCatalogs({
    catalogs,
    observations: read.value.observations,
  });

  yield* E.forEach(
    result.warnings,
    (warning) => {
      return E.logWarning(warning);
    },
    { concurrency: 1, discard: true },
  );
  yield* E.forEach(
    result.summaries,
    (summary) => {
      return E.logInfo(summary);
    },
    { concurrency: 1, discard: true },
  );
  yield* E.logInfo("Cross-checked catalogs against combat logs.", {
    combatLogDirectory,
    fileCount: read.value.fileCount,
    warningCount: result.warnings.length,
  });
});

export const generateFellowshipCatalogs = E.fn("generateFellowshipCatalogs")(
  function* ({
    combatLogDirectory,
    gameDataDirectory,
  }: {
    readonly combatLogDirectory: string;
    readonly gameDataDirectory: string;
  }) {
    const fileSystem = yield* FileSystem.FileSystem;

    const dumpDirectory = yield* findGameDataDumpDirectory(gameDataDirectory);
    const snapshot = yield* loadGameDataSnapshot(dumpDirectory);
    const steamBuildId = snapshot.manifest.steamBuildId;

    const distilled = distillCatalogs({
      encounterNames: ENCOUNTER_NAMES,
      snapshot,
    });
    const allDungeonIds = distilled.dungeons.map((dungeon) => {
      return dungeon.dungeonId;
    });

    const units = A.sort(
      [...distilled.units, ...UNIT_CATALOG_ADDITIONS].map((unit) => {
        return applyUnitOverride({
          allDungeonIds,
          override: UNIT_CATALOG_OVERRIDES[unit.id],
          unit,
        });
      }),
      UnitIdOrder,
    );

    const unitIds = new Set(
      units.map((unit) => {
        return unit.id;
      }),
    );
    const unknownOverrideIds = Object.keys(UNIT_CATALOG_OVERRIDES).filter(
      (id) => {
        return !unitIds.has(id);
      },
    );
    const seasonalCatalogs = yield* loadFellowshipSeasonalCatalogs();
    const seasonallyPlacedUnitIds = new Set(
      seasonalCatalogs.flatMap((catalog) => {
        return [...catalog.units.additions, ...catalog.units.patches]
          .filter((entry) => {
            return (entry.dungeonIds ?? []).length > 0;
          })
          .map((entry) => {
            return entry.id;
          });
      }),
    );
    const unitsWithoutDungeon = units.filter((unit) => {
      return (
        unit.dungeonIds.length === 0 && !seasonallyPlacedUnitIds.has(unit.id)
      );
    });

    const warnings = [
      ...distilled.warnings,
      ...unknownOverrideIds.map((id) => {
        return `UNIT_CATALOG_OVERRIDES has unit ${id}, which the dump doesn't have.`;
      }),
      ...unitsWithoutDungeon.map((unit) => {
        return `Unit ${unit.id} (${unit.name}) isn't placed in any dungeon, here or in a seasonal catalog.`;
      }),
    ];

    yield* E.forEach(
      warnings,
      (warning) => {
        return E.logWarning(warning);
      },
      { concurrency: 1, discard: true },
    );

    const unitCatalog = yield* Schema.decodeEffect(
      FellowshipUnitCatalogFileSchema,
    )({ steamBuildId, units });
    const dungeonCatalog = yield* Schema.decodeEffect(
      FellowshipDungeonCatalogFileSchema,
    )({ dungeons: distilled.dungeons, steamBuildId });
    const encounterCatalog = yield* Schema.decodeEffect(
      FellowshipEncounterCatalogFileSchema,
    )({ encounters: distilled.encounters, steamBuildId });

    const outputs = [
      [FELLOWSHIP_UNIT_CATALOG_FILE_PATH, unitCatalog],
      [FELLOWSHIP_DUNGEON_CATALOG_FILE_PATH, dungeonCatalog],
      [FELLOWSHIP_ENCOUNTER_CATALOG_FILE_PATH, encounterCatalog],
    ] as const;

    yield* E.forEach(
      outputs,
      ([filePath, catalog]) => {
        return fileSystem.writeFileString(filePath, toJsonFile(catalog));
      },
      { concurrency: "unbounded", discard: true },
    );
    yield* fixWithBiome(
      outputs.map(([filePath]) => {
        return filePath;
      }),
    );

    yield* crossCheckWithCombatLogs({
      catalogs: mergeFellowshipCatalogs({
        dungeonCatalog: dungeonCatalog.dungeons,
        encounterCatalog: encounterCatalog.encounters,
        seasonalCatalogs,
        unitCatalog: unitCatalog.units,
      }),
      combatLogDirectory,
    });

    yield* E.logInfo("Generated Fellowship catalogs.", {
      dumpDirectory,
      dungeonCount: dungeonCatalog.dungeons.length,
      encounterCount: encounterCatalog.encounters.length,
      steamBuildId,
      unitCount: unitCatalog.units.length,
      unitsWithoutDungeon: unitsWithoutDungeon.length,
      warningCount: warnings.length,
    });
  },
);

import * as A from "effect/Array";
import * as E from "effect/Effect";
import * as Order from "effect/Order";
import * as Schema from "effect/Schema";

import { FELLOWSHIP_ABILITY } from "@frt/db/catalogs/ability/fellowship-ability-catalog.ts";
import { type FellowshipDungeonCatalog } from "@frt/db/catalogs/dungeon/fellowship-dungeon-catalog-schema.ts";
import { loadFellowshipDungeonCatalog } from "@frt/db/catalogs/dungeon/load-fellowship-dungeon-catalog.ts";
import { type FellowshipEncounterCatalog } from "@frt/db/catalogs/encounter/fellowship-encounter-catalog-schema.ts";
import { loadFellowshipEncounterCatalog } from "@frt/db/catalogs/encounter/load-fellowship-encounter-catalog.ts";
import { type FellowshipSeasonalCatalog } from "@frt/db/catalogs/seasonal/fellowship-seasonal-catalog-schema.ts";
import { loadFellowshipSeasonalCatalogs } from "@frt/db/catalogs/seasonal/load-fellowship-seasonal-catalogs.ts";
import { type FellowshipUnitCatalog } from "@frt/db/catalogs/unit/fellowship-unit-catalog-schema.ts";
import { loadFellowshipUnitCatalog } from "@frt/db/catalogs/unit/load-fellowship-unit-catalog.ts";

type CatalogEntry = Readonly<Record<string, unknown>>;

function mergeCatalog<Entry extends CatalogEntry, Patch extends CatalogEntry>({
  additions,
  base,
  getKey,
  patches,
}: {
  readonly additions: ReadonlyArray<Entry>;
  readonly base: ReadonlyArray<Entry>;
  readonly getKey: (entry: Entry | Patch) => string;
  readonly patches: ReadonlyArray<Patch>;
}): ReadonlyArray<Entry> {
  const withAdditions = [...base, ...additions].reduce((entries, entry) => {
    return new Map(entries).set(getKey(entry), entry);
  }, new Map<string, Entry>());

  const merged = patches.reduce((entries, patch) => {
    const key = getKey(patch);
    const entry = entries.get(key);

    if (entry === undefined) {
      return entries;
    }

    return new Map(entries).set(key, {
      ...entry,
      ...patch,
    });
  }, withAdditions);

  return A.sort(
    Array.from(merged.values()),
    Order.mapInput(Order.String, getKey),
  );
}

export function mergeFellowshipCatalogs({
  dungeonCatalog,
  encounterCatalog,
  seasonalCatalogs,
  unitCatalog,
}: {
  readonly dungeonCatalog: FellowshipDungeonCatalog;
  readonly encounterCatalog: FellowshipEncounterCatalog;
  readonly seasonalCatalogs: ReadonlyArray<FellowshipSeasonalCatalog>;
  readonly unitCatalog: FellowshipUnitCatalog;
}) {
  const dungeons = mergeCatalog({
    additions: seasonalCatalogs.flatMap((catalog) => {
      return catalog.dungeons.additions;
    }),
    base: dungeonCatalog,
    getKey: (entry) => entry.dungeonId,
    patches: seasonalCatalogs.flatMap((catalog) => {
      return catalog.dungeons.patches;
    }),
  });
  const encounters = mergeCatalog({
    additions: seasonalCatalogs.flatMap((catalog) => {
      return catalog.encounters.additions;
    }),
    base: encounterCatalog,
    getKey: (entry) => `${entry.dungeonId}:${entry.encounterId}`,
    patches: seasonalCatalogs.flatMap((catalog) => {
      return catalog.encounters.patches;
    }),
  });
  const units = mergeCatalog({
    additions: seasonalCatalogs.flatMap((catalog) => {
      return catalog.units.additions;
    }),
    base: unitCatalog,
    getKey: (entry) => entry.id,
    patches: seasonalCatalogs.flatMap((catalog) => {
      return catalog.units.patches;
    }),
  });

  return { dungeons, encounters, units } as const;
}

export const loadEffectiveFellowshipCatalogs = E.gen(function* () {
  const { dungeons, encounters, units } = mergeFellowshipCatalogs({
    dungeonCatalog: yield* loadFellowshipDungeonCatalog(),
    encounterCatalog: yield* loadFellowshipEncounterCatalog(),
    seasonalCatalogs: yield* loadFellowshipSeasonalCatalogs(),
    unitCatalog: yield* loadFellowshipUnitCatalog(),
  });

  const dungeonIds = new Set(
    dungeons.map((dungeon) => {
      return dungeon.dungeonId;
    }),
  );
  const referencedDungeonIds = [
    ...encounters.map((encounter) => {
      return encounter.dungeonId;
    }),
    ...units.flatMap((unit) => {
      return unit.dungeonIds;
    }),
  ];

  yield* E.forEach(
    referencedDungeonIds,
    (dungeonId) => {
      return dungeonIds.has(dungeonId)
        ? E.void
        : Schema.decodeUnknownEffect(Schema.Never)(dungeonId);
    },
    { concurrency: 1 },
  );

  return {
    abilities: Object.values(FELLOWSHIP_ABILITY),
    dungeons,
    encounters,
    units,
  } as const;
});

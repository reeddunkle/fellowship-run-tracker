import * as A from "effect/Array";
import * as Order from "effect/Order";

import { type CombatLogObservations } from "@frt/cli/catalogs/combat-logs/combat-log-observations.ts";

type CatalogDungeon = {
  readonly dungeonId: string;
  readonly mapId: string;
  readonly name: string;
};

type CatalogEncounter = {
  readonly dungeonId: string;
  readonly encounterId: string;
  readonly name: string;
};

type CatalogUnit = {
  readonly dungeonIds: ReadonlyArray<string>;
  readonly id: string;
  readonly name: string;
};

export type CrossCheckCatalogs = {
  readonly dungeons: ReadonlyArray<CatalogDungeon>;
  readonly encounters: ReadonlyArray<CatalogEncounter>;
  readonly units: ReadonlyArray<CatalogUnit>;
};

export type CrossCheckResult = {
  readonly summaries: ReadonlyArray<string>;
  readonly warnings: ReadonlyArray<string>;
};

const IdOrder = Order.mapInput(
  Order.Tuple([Order.Number, Order.String]),
  (id: string) => {
    return [Number(id), id] as const;
  },
);

function sortedIds(ids: Iterable<string>): ReadonlyArray<string> {
  return A.sort([...ids], IdOrder);
}

export function crossCheckCatalogs({
  catalogs,
  observations,
}: {
  readonly catalogs: CrossCheckCatalogs;
  readonly observations: CombatLogObservations;
}): CrossCheckResult {
  const dungeonsById = new Map(
    catalogs.dungeons.map((dungeon) => {
      return [dungeon.dungeonId, dungeon] as const;
    }),
  );
  const unitsById = new Map(
    catalogs.units.map((unit) => {
      return [unit.id, unit] as const;
    }),
  );
  const encountersById = new Map(
    catalogs.encounters.map((encounter) => {
      return [encounter.encounterId, encounter] as const;
    }),
  );

  const unknownUnits = sortedIds(observations.unitNames.keys())
    .filter((unitId) => {
      return !unitsById.has(unitId);
    })
    .map((unitId) => {
      return `Combat logs show unit ${unitId} (${observations.unitNames.get(unitId)}), which the catalog doesn't have.`;
    });

  const unlistedUnitDungeons = sortedIds(
    observations.unitDungeonIds.keys(),
  ).flatMap((unitId) => {
    const unit = unitsById.get(unitId);
    const missing = sortedIds(
      observations.unitDungeonIds.get(unitId) ?? [],
    ).filter((dungeonId) => {
      return (
        dungeonsById.has(dungeonId) &&
        unit !== undefined &&
        !unit.dungeonIds.includes(dungeonId)
      );
    });

    return unit === undefined || missing.length === 0
      ? []
      : [
          `Combat logs show unit ${unitId} (${unit.name}) in dungeons ${missing.join(", ")}, which its catalog entry doesn't list.`,
        ];
  });

  const encounterWarnings = sortedIds(
    observations.encounterDungeonIds.keys(),
  ).flatMap((encounterId) => {
    const encounter = encountersById.get(encounterId);
    const logName = observations.encounterNames.get(encounterId);

    if (encounter === undefined) {
      return [
        `Combat logs show encounter ${encounterId} (${logName}), which the catalog doesn't have.`,
      ];
    }

    const otherDungeons = sortedIds(
      observations.encounterDungeonIds.get(encounterId) ?? [],
    ).filter((dungeonId) => {
      return dungeonsById.has(dungeonId) && dungeonId !== encounter.dungeonId;
    });

    return otherDungeons.length === 0
      ? []
      : [
          `Combat logs show encounter ${encounterId} (${encounter.name}) in dungeons ${otherDungeons.join(", ")}, but the catalog puts it in ${encounter.dungeonId}.`,
        ];
  });

  const mapWarnings = catalogs.dungeons.flatMap((dungeon) => {
    const mapIds = observations.mapIdsByDungeonId.get(dungeon.dungeonId);

    return mapIds === undefined || mapIds.has(dungeon.mapId)
      ? []
      : [
          `Combat logs show maps ${sortedIds(mapIds).join(", ")} in dungeon ${dungeon.dungeonId} (${dungeon.name}), but never its catalog map ${dungeon.mapId}.`,
        ];
  });

  const observedDungeonIds = new Set(observations.mapIdsByDungeonId.keys());
  const unobservedPlacements = A.sort(
    catalogs.units,
    Order.mapInput(IdOrder, (unit: CatalogUnit) => {
      return unit.id;
    }),
  ).flatMap((unit) => {
    const seen = observations.unitDungeonIds.get(unit.id);
    const unseen = unit.dungeonIds.filter((dungeonId) => {
      return (
        observedDungeonIds.has(dungeonId) && !(seen?.has(dungeonId) ?? false)
      );
    });

    return seen === undefined || unseen.length === 0
      ? []
      : [`${unit.id} ${unit.name} (${unseen.join(", ")})`];
  });

  return {
    summaries:
      unobservedPlacements.length === 0
        ? []
        : [
            `${unobservedPlacements.length} units are listed in dungeons the logs visited but never show them in: ${unobservedPlacements.join("; ")}.`,
          ],
    warnings: [
      ...unknownUnits,
      ...unlistedUnitDungeons,
      ...encounterWarnings,
      ...mapWarnings,
    ],
  };
}

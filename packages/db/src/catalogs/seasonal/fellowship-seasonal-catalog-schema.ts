import * as Schema from "effect/Schema";

import { FellowshipDungeonCatalogEntrySchema } from "@frt/db/catalogs/dungeon/fellowship-dungeon-catalog-schema.ts";
import { FellowshipEncounterCatalogEntrySchema } from "@frt/db/catalogs/encounter/fellowship-encounter-catalog-schema.ts";
import { FellowshipUnitCatalogSchema } from "@frt/db/catalogs/unit/fellowship-unit-catalog-schema.ts";
import { DungeonIdSchema } from "@frt/shared/fellowship/validation/fellowship-common.ts";
import { NonEmptyStringSchema } from "@frt/shared/util/common-schemas.ts";

const CatalogMetadataSchema = Schema.Struct({
  reason: NonEmptyStringSchema,
  source: NonEmptyStringSchema,
});

const DungeonCatalogEntrySchema = FellowshipDungeonCatalogEntrySchema;

const DungeonCatalogPatchSchema = Schema.Struct({
  dungeonId: DungeonIdSchema,
  mapId: Schema.optional(NonEmptyStringSchema),
  name: Schema.optional(NonEmptyStringSchema),
});

const EncounterCatalogEntrySchema = FellowshipEncounterCatalogEntrySchema;

const EncounterCatalogPatchSchema = Schema.Struct({
  dungeonId: DungeonIdSchema,
  encounterId: NonEmptyStringSchema,
  name: Schema.optional(NonEmptyStringSchema),
});

const UnitCatalogEntrySchema = FellowshipUnitCatalogSchema.value;

const UnitCatalogPatchSchema = Schema.Struct({
  dungeonIds: Schema.optional(UnitCatalogEntrySchema.fields.dungeonIds),
  groupKey: Schema.optional(UnitCatalogEntrySchema.fields.groupKey),
  id: UnitCatalogEntrySchema.fields.id,
  killScore: Schema.optional(UnitCatalogEntrySchema.fields.killScore),
  name: Schema.optional(UnitCatalogEntrySchema.fields.name),
  status: Schema.optional(UnitCatalogEntrySchema.fields.status),
  variant: Schema.optional(UnitCatalogEntrySchema.fields.variant),
});

export const FellowshipSeasonalCatalogSchema = Schema.Struct({
  dungeons: Schema.Struct({
    additions: Schema.Array(DungeonCatalogEntrySchema),
    patches: Schema.Array(DungeonCatalogPatchSchema),
  }),
  encounters: Schema.Struct({
    additions: Schema.Array(EncounterCatalogEntrySchema),
    patches: Schema.Array(EncounterCatalogPatchSchema),
  }),
  metadata: CatalogMetadataSchema,
  units: Schema.Struct({
    additions: FellowshipUnitCatalogSchema,
    patches: Schema.Array(UnitCatalogPatchSchema),
  }),
});

export type FellowshipSeasonalCatalog =
  typeof FellowshipSeasonalCatalogSchema.Type;

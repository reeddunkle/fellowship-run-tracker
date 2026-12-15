import * as Schema from "effect/Schema";

import { DungeonIdSchema } from "@frt/shared/fellowship/validation/fellowship-common.ts";
import { NonEmptyStringSchema } from "@frt/shared/util/common-schemas.ts";

export const FellowshipEncounterCatalogEntrySchema = Schema.Struct({
  dungeonId: DungeonIdSchema,
  encounterId: NonEmptyStringSchema,
  name: NonEmptyStringSchema,
});

const FellowshipEncounterCatalogSchema = Schema.Array(
  FellowshipEncounterCatalogEntrySchema,
);

export type FellowshipEncounterCatalog =
  typeof FellowshipEncounterCatalogSchema.Type;

export const FellowshipEncounterCatalogFileSchema = Schema.Struct({
  encounters: FellowshipEncounterCatalogSchema,
  steamBuildId: NonEmptyStringSchema,
});

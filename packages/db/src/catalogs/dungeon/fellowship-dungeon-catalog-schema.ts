import * as Schema from "effect/Schema";

import { DungeonIdSchema } from "@frt/shared/fellowship/validation/fellowship-common.ts";
import { NonEmptyStringSchema } from "@frt/shared/util/common-schemas.ts";

export const FellowshipDungeonCatalogEntrySchema = Schema.Struct({
  dungeonId: DungeonIdSchema,
  mapId: NonEmptyStringSchema,
  name: NonEmptyStringSchema,
});

const FellowshipDungeonCatalogSchema = Schema.Array(
  FellowshipDungeonCatalogEntrySchema,
);

export type FellowshipDungeonCatalog =
  typeof FellowshipDungeonCatalogSchema.Type;

export const FellowshipDungeonCatalogFileSchema = Schema.Struct({
  dungeons: FellowshipDungeonCatalogSchema,
  steamBuildId: NonEmptyStringSchema,
});

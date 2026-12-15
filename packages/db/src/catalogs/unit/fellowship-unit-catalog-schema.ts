import * as Schema from "effect/Schema";

import { DungeonIdSchema } from "@frt/shared/fellowship/validation/fellowship-common.ts";
import { NonEmptyStringSchema } from "@frt/shared/util/common-schemas.ts";

const FellowshipUnitStatusSchema = Schema.Union([
  Schema.Literal("ACTIVE"),
  Schema.Literal("INACTIVE"),
]);

const FellowshipUnitCatalogEntrySchema = Schema.Struct({
  dungeonIds: Schema.Array(DungeonIdSchema),
  groupKey: Schema.NullOr(NonEmptyStringSchema),
  id: NonEmptyStringSchema,
  killScore: Schema.NullOr(Schema.Finite),
  name: NonEmptyStringSchema,
  status: FellowshipUnitStatusSchema,
  variant: Schema.NullOr(NonEmptyStringSchema),
});

export const FellowshipUnitCatalogSchema = Schema.Array(
  FellowshipUnitCatalogEntrySchema,
);

export type FellowshipUnitCatalog = typeof FellowshipUnitCatalogSchema.Type;

export const FellowshipUnitCatalogFileSchema = Schema.Struct({
  steamBuildId: NonEmptyStringSchema,
  units: FellowshipUnitCatalogSchema,
});

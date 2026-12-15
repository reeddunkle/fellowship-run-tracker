import * as Schema from "effect/Schema";

import { NonEmptyStringSchema } from "@frt/shared/util/common-schemas.ts";

export const GAME_DATA_SCHEMA_VERSION = 1;

export const GameDataManifestSchema = Schema.Struct({
  buildDate: NonEmptyStringSchema,
  engineVersion: NonEmptyStringSchema,
  extractorVersion: NonEmptyStringSchema,
  schemaVersion: Schema.Literal(GAME_DATA_SCHEMA_VERSION),
  steamBuildId: NonEmptyStringSchema,
  usmapSha256: Schema.NullOr(NonEmptyStringSchema),
});

export type GameDataManifest = typeof GameDataManifestSchema.Type;

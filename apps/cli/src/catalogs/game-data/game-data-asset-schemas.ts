import * as Schema from "effect/Schema";

import { UnrealTextSchema } from "@frt/cli/catalogs/game-data/unreal-text.ts";

const ObjectReferenceSchema = Schema.Struct({
  ObjectPath: Schema.String,
});

const ExportSchema = Schema.Struct({
  Name: Schema.String,
  Properties: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  Rows: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
  Template: Schema.optionalKey(Schema.NullOr(ObjectReferenceSchema)),
  Type: Schema.String,
});

export type AssetExport = typeof ExportSchema.Type;

export const AssetSchema = Schema.Array(ExportSchema);

export const CreatureDefaultsSchema = Schema.Struct({
  CharacterID: Schema.optionalKey(Schema.String),
  DisplayName: Schema.optionalKey(UnrealTextSchema),
});

export const CurveSchema = Schema.Struct({
  Keys: Schema.Array(Schema.Struct({ Value: Schema.Finite })),
});

export const LevelInfoRowSchema = Schema.Struct({
  DisplayName: UnrealTextSchema,
  IsEnabledInGame: Schema.optionalKey(Schema.Boolean),
  LevelName: Schema.optionalKey(Schema.String),
  LevelType: Schema.optionalKey(Schema.String),
});

export type LevelInfoRow = typeof LevelInfoRowSchema.Type;

export const LevelInfoAssetPropertiesSchema = Schema.Struct({
  Info: LevelInfoRowSchema,
  LevelID: Schema.Struct({ TagName: Schema.String }),
  LevelWorld: Schema.optionalKey(
    Schema.Struct({ AssetPathName: Schema.String }),
  ),
});

export const LevelSummaryFileSchema = Schema.Struct({
  classes: Schema.Array(
    Schema.Struct({ classPath: Schema.String, count: Schema.Int }),
  ),
  imports: Schema.Array(Schema.String),
});

import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

export const LocalizationTableSchema = Schema.Record(
  Schema.String,
  Schema.Record(Schema.String, Schema.String),
);

export type LocalizationTable = typeof LocalizationTableSchema.Type;

export const UnrealTextSchema = Schema.Struct({
  Key: Schema.optionalKey(Schema.String),
  LocalizedString: Schema.optionalKey(Schema.NullOr(Schema.String)),
  Namespace: Schema.optionalKey(Schema.String),
  SourceString: Schema.optionalKey(Schema.NullOr(Schema.String)),
  TableId: Schema.optionalKey(Schema.String),
});

export type UnrealText = typeof UnrealTextSchema.Type;

function nonEmpty(value: string | null | undefined): Option.Option<string> {
  return value === null || value === undefined || value.trim() === ""
    ? Option.none()
    : Option.some(value.trim());
}

export function resolveUnrealText({
  localization,
  text,
}: {
  readonly localization: LocalizationTable;
  readonly text: UnrealText;
}): Option.Option<string> {
  const namespace = text.TableId ?? text.Namespace ?? "";
  const localized =
    text.Key === undefined ? undefined : localization[namespace]?.[text.Key];

  return nonEmpty(localized).pipe(
    Option.orElse(() => {
      return nonEmpty(text.LocalizedString);
    }),
    Option.orElse(() => {
      return nonEmpty(text.SourceString);
    }),
  );
}

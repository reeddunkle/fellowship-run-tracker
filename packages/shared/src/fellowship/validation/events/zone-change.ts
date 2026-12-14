import * as Schema from "effect/Schema";
import * as SchemaGetter from "effect/SchemaGetter";

import { FELLOWSHIP_EVENT } from "@frt/shared/fellowship/constants/fellowship-event.ts";
import {
  AbsoluteDungeonLevelFromLogSchema,
  AbsoluteDungeonLevelSchema,
  DungeonIdSchema,
  DungeonNameSchema,
  TimestampSchema,
} from "@frt/shared/fellowship/validation/fellowship-common.ts";
import {
  EmptyStringSchema,
  JsonStringSchema,
} from "@frt/shared/util/common-schemas.ts";

const ZoneChangeLogLineSchema = Schema.Tuple([
  Schema.DateTimeUtcFromString, // timestamp
  Schema.Literal(FELLOWSHIP_EVENT.ZONE_CHANGE), // type
  JsonStringSchema, // dungeonName
  Schema.String, // dungeonId
  AbsoluteDungeonLevelFromLogSchema, // absoluteDungeonLevel
  EmptyStringSchema, // unmappedEmptyString
]);

const ZoneChangeEventSchema = Schema.Struct({
  absoluteDungeonLevel: AbsoluteDungeonLevelSchema,
  dungeonId: DungeonIdSchema,
  dungeonName: DungeonNameSchema,
  timestamp: TimestampSchema,
  type: Schema.Literal(FELLOWSHIP_EVENT.ZONE_CHANGE),
});

export const ZoneChangeEventFromLogSchema = ZoneChangeLogLineSchema.pipe(
  Schema.decodeTo(ZoneChangeEventSchema, {
    decode: SchemaGetter.transform(
      ([timestamp, type, dungeonName, dungeonId, absoluteDungeonLevel]) => {
        return {
          absoluteDungeonLevel,
          dungeonId,
          dungeonName,
          timestamp,
          type,
        };
      },
    ),
    encode: SchemaGetter.transform((event) => {
      return [
        event.timestamp,
        event.type,
        event.dungeonName,
        event.dungeonId,
        event.absoluteDungeonLevel,
        "",
      ] as const;
    }),
  }),
);

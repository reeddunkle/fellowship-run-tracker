import * as Schema from "effect/Schema";

import {
  IntegerFromStringSchema,
  NonEmptyStringSchema,
  PositiveIntegerSchema,
} from "@frt/shared/util/common-schemas.ts";

export const ADVENTURE_DUNGEON_LEVEL = 1;

export const DungeonCategorySchema = Schema.Literals(["ADVENTURE", "ETERNAL"]);

export type DungeonCategory = typeof DungeonCategorySchema.Type;

export const AdventureDifficultySchema = Schema.Literals([
  "EASY",
  "MEDIUM",
  "HARD",
]);

export type AdventureDifficulty = typeof AdventureDifficultySchema.Type;

export const ADVENTURE_DIFFICULTY_LABELS = {
  EASY: "Beginner",
  HARD: "Hardcore",
  MEDIUM: "Experienced",
} as const satisfies Record<AdventureDifficulty, string>;

export const AbsoluteDungeonLevelSchema = Schema.Finite.check(
  Schema.isInt(),
  Schema.isGreaterThanOrEqualTo(0),
);

export const AbsoluteDungeonLevelFromLogSchema = IntegerFromStringSchema.pipe(
  Schema.decodeTo(AbsoluteDungeonLevelSchema),
);

export const DungeonIdSchema = NonEmptyStringSchema;

export type DungeonId = typeof DungeonIdSchema.Type;

export const DungeonAffixIdsSchema = Schema.Array(Schema.String);
export const DungeonLevelSchema = PositiveIntegerSchema;
export const DungeonNameSchema = Schema.String;
export const EncounterIdSchema = Schema.String;
export const TimestampSchema = Schema.DateTimeUtc;

function getAdventureDifficultyFromLogId(
  difficultyId: number,
): AdventureDifficulty | undefined {
  return (
    {
      2: "EASY",
      3: "MEDIUM",
      4: "HARD",
    } as const
  )[difficultyId as 2 | 3 | 4];
}

export function getDungeonClassificationFromLog({
  absoluteDungeonLevel,
  difficultyId,
}: {
  readonly absoluteDungeonLevel: number;
  readonly difficultyId: number;
}): {
  readonly adventureDifficulty: AdventureDifficulty | undefined;
  readonly dungeonCategory: DungeonCategory;
  readonly dungeonLevel: number;
} {
  const adventureDifficulty = getAdventureDifficultyFromLogId(difficultyId);

  return {
    adventureDifficulty,
    dungeonCategory:
      adventureDifficulty === undefined ? "ETERNAL" : "ADVENTURE",
    dungeonLevel: absoluteDungeonLevel,
  };
}

export function getAdventureDifficultyLogId(
  difficulty: AdventureDifficulty | undefined,
): number {
  return difficulty === undefined
    ? 0
    : {
        EASY: 2,
        HARD: 4,
        MEDIUM: 3,
      }[difficulty];
}

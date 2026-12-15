import type * as Option from "effect/Option";

import { type GameDataManifest } from "@frt/cli/catalogs/game-data/game-data-manifest-schema.ts";
import { type GuidTable } from "@frt/cli/catalogs/game-data/guid-table.ts";
import {
  type LocalizationTable,
  type UnrealText,
} from "@frt/cli/catalogs/game-data/unreal-text.ts";

export type CreatureBlueprint = {
  readonly characterId: Option.Option<string>;
  readonly classPath: string;
  readonly displayName: Option.Option<UnrealText>;
  readonly guidName: string;
  readonly netId: string;
};

export type LevelInfo = {
  readonly displayName: UnrealText;
  readonly isEnabledInGame: boolean;
  readonly levelIdTag: string;
  readonly levelName: string;
  readonly levelType: string;
  readonly levelWorldPackagePath: Option.Option<string>;
};

export type LevelSummary = {
  readonly classPaths: ReadonlyArray<string>;
  readonly imports: ReadonlyArray<string>;
  readonly packagePath: string;
};

export type GameDataSnapshot = {
  readonly creatureTable: GuidTable;
  readonly creatures: ReadonlyArray<CreatureBlueprint>;
  readonly encounterTable: GuidTable;
  readonly killScores: ReadonlyMap<string, number>;
  readonly levelIdTable: GuidTable;
  readonly levelInfos: ReadonlyArray<LevelInfo>;
  readonly levels: ReadonlyArray<LevelSummary>;
  readonly localization: LocalizationTable;
  readonly manifest: GameDataManifest;
  readonly uiMapTable: GuidTable;
};

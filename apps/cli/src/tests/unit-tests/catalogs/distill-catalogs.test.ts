import * as Option from "effect/Option";
import { describe, expect, test } from "vitest";

import { distillCatalogs } from "@frt/cli/catalogs/game-data/distill-catalogs.ts";
import {
  type CreatureBlueprint,
  type GameDataSnapshot,
  type LevelInfo,
} from "@frt/cli/catalogs/game-data/game-data-snapshot.ts";
import {
  type GuidTable,
  type GuidTableRow,
} from "@frt/cli/catalogs/game-data/guid-table.ts";

function guidTable(rows: ReadonlyArray<[string, string]>): GuidTable {
  return {
    kind: "2",
    rows: rows.map(([name, netId]): GuidTableRow => {
      return { name, netId, superseded: false };
    }),
  };
}

function levelInfo(overrides: Partial<LevelInfo>): LevelInfo {
  return {
    displayName: { Key: "Level_VikingVillage_Name", TableId: "ST_Main" },
    isEnabledInGame: true,
    levelIdTag: "Level.ID.VikingVillageAttack",
    levelName: "VikingVillageAttack",
    levelType: "ECRLevelType::Dungeon",
    levelWorldPackagePath: Option.some(
      "/Game/Maps/VikingVillage/VikingVillageAttack",
    ),
    ...overrides,
  };
}

const ARSONIST_CLASS =
  "/Game/Characters/Enemy/Viking/BP_NPC_VV_SootstainedArsonist.BP_NPC_VV_SootstainedArsonist_C";

const ARSONIST: CreatureBlueprint = {
  characterId: Option.some("Character.VV.SootstainedArsonist"),
  classPath: ARSONIST_CLASS,
  displayName: Option.some({
    Key: "NPC_VV_SootstainedArsonist_Name",
    TableId: "ST_NPCs",
  }),
  guidName: "BP_NPC_VV_SootstainedArsonist",
  netId: "10",
};

const SNAPSHOT: GameDataSnapshot = {
  creatures: [ARSONIST],
  creatureTable: guidTable([
    ["BP_NPC_VV_SootstainedArsonist", "10"],
    ["BP_RemovedUnit", "19"],
  ]),
  encounterTable: guidTable([
    ["VikingVillageAttack0", "20"],
    ["VikingVillageAttack1", "21"],
    ["ForestMeadow0", "90"],
  ]),
  killScores: new Map([["Character.VV.SootstainedArsonist", 3]]),
  levelIdTable: guidTable([
    ["Level.ID.VikingVillageAttack", "23"],
    ["Level.ID.ForestMeadow", "28"],
  ]),
  levelInfos: [
    levelInfo({}),
    levelInfo({
      levelIdTag: "Level.ID.ForestMeadow",
      levelName: "ForestMeadow",
      levelType: "ECRLevelType::Zone",
      levelWorldPackagePath: Option.some(
        "/Game/Maps/ForestMeadow/ForestMeadow",
      ),
    }),
  ],
  levels: [
    {
      classPaths: [],
      imports: ["/Game/UI/Maps/T_Map_VikingVillage_02.T_Map_VikingVillage_02"],
      packagePath: "/Game/Maps/VikingVillage/VikingVillageAttack",
    },
    {
      classPaths: [ARSONIST_CLASS.toLowerCase()],
      imports: ["/Game/UI/Maps/T_Map_VikingVillage_01.T_Map_VikingVillage_01"],
      packagePath: "/Game/Maps/VikingVillage/Sublevels/VikingVillage_Enemies",
    },
    {
      classPaths: [ARSONIST_CLASS],
      imports: [],
      packagePath: "/Game/Maps/ForestMeadow/ForestMeadow",
    },
  ],
  localization: {
    ST_Main: { Level_VikingVillage_Name: "Ransack of Drakheim" },
    ST_NPCs: { NPC_VV_SootstainedArsonist_Name: "Ashen Arsonist" },
  },
  manifest: {
    buildDate: "2026-12-09T00:00:00Z",
    engineVersion: "5.4",
    extractorVersion: "0.3.0",
    schemaVersion: 1,
    steamBuildId: "27319798",
    usmapSha256: null,
  },
  uiMapTable: guidTable([
    ["T_Map_VikingVillage_01", "30"],
    ["T_Map_VikingVillage_02", "31"],
  ]),
};

describe("distillCatalogs", () => {
  const catalogs = distillCatalogs({
    encounterNames: { "20": "Fodir Kaldur" },
    snapshot: SNAPSHOT,
  });

  test("keeps enabled dungeon levels and takes the lowest map id in their folder", () => {
    expect(catalogs.dungeons).toEqual([
      { dungeonId: "23", mapId: "30", name: "Ransack of Drakheim" },
    ]);
  });

  test("assigns encounters to dungeons by level name and names them from the override", () => {
    expect(catalogs.encounters).toEqual([
      { dungeonId: "23", encounterId: "20", name: "Fodir Kaldur" },
    ]);
    expect(catalogs.warnings).toContainEqual(
      expect.stringContaining("Encounter 21"),
    );
  });

  test("names units, reads kill scores, and places them by level folder ignoring case", () => {
    expect(catalogs.units).toEqual([
      { dungeonIds: ["23"], id: "10", killScore: 3, name: "Ashen Arsonist" },
    ]);
  });

  test("warns about guid rows without a blueprint", () => {
    expect(catalogs.warnings).toContainEqual(
      expect.stringContaining("19 BP_RemovedUnit"),
    );
  });
});

import * as Result from "effect/Result";
import { describe, expect, test } from "vitest";

import {
  currentRows,
  parseGuidTable,
} from "@frt/cli/catalogs/game-data/guid-table.ts";

const FILE_PATH = "csv/CRAICharacter.csv";

describe("parseGuidTable", () => {
  test("parses rows and keeps only current rows", () => {
    const table = Result.getOrThrow(
      parseGuidTable({
        contents:
          "2\nBP_NPC_VV_SootstainedArsonist,10,0\nBP_Old,11,1\nBP_NPC_UM_Outrunner,39,0\n",
        filePath: FILE_PATH,
      }),
    );

    expect(table.kind).toBe("2");
    expect(currentRows(table)).toEqual([
      { name: "BP_NPC_VV_SootstainedArsonist", netId: "10", superseded: false },
      { name: "BP_NPC_UM_Outrunner", netId: "39", superseded: false },
    ]);
  });

  test("parses rows that share a line when a newline is missing", () => {
    const table = Result.getOrThrow(
      parseGuidTable({
        contents:
          "1\r\nVikingVillageAttack0,20,0,VikingVillageAttack1,21,0\r\n",
        filePath: "csv/Encounters.csv",
      }),
    );

    expect(
      table.rows.map((row) => {
        return [row.name, row.netId];
      }),
    ).toEqual([
      ["VikingVillageAttack0", "20"],
      ["VikingVillageAttack1", "21"],
    ]);
  });

  test("rejects a row whose net id isn't a number", () => {
    const result = parseGuidTable({
      contents: "2\nBP_Bad,ten,0\n",
      filePath: FILE_PATH,
    });

    expect(Result.isFailure(result)).toBe(true);
  });

  test("rejects fields that don't form triples", () => {
    const result = parseGuidTable({
      contents: "2\nBP_Bad,10\n",
      filePath: FILE_PATH,
    });

    expect(Result.isFailure(result)).toBe(true);
  });
});

import * as E from "effect/Effect";
import { describe, expect, test } from "vitest";

import { loadEffectiveFellowshipCatalogs } from "@frt/db/catalogs/load-effective-fellowship-catalogs.ts";
import { runTest } from "@frt/db/tests/common/run-test.ts";

describe("loadEffectiveFellowshipCatalogs", () => {
  test("merges seasonal additions and patches over bundled catalogs", async () => {
    const catalogs = await runTest(loadEffectiveFellowshipCatalogs);

    expect(catalogs.dungeons).toContainEqual({
      dungeonId: "36",
      mapId: "41",
      name: "Crown of the Wild",
    });
    expect(catalogs.encounters).toContainEqual({
      dungeonId: "36",
      encounterId: "40",
      name: "Scrofa, Wild Incarnate",
    });
    expect(catalogs.units).toContainEqual(
      expect.objectContaining({
        dungeonIds: ["36"],
        id: "346",
        name: "Spear Centurion",
      }),
    );
    expect(catalogs.units).toContainEqual(
      expect.objectContaining({
        id: "313",
        name: "Elder Glacial Bear",
      }),
    );
    expect(catalogs.units).toContainEqual(
      expect.objectContaining({
        dungeonIds: ["5", "11", "21"],
        id: "182",
        name: "Wild Bloom",
      }),
    );
    expect(catalogs.units).toContainEqual(
      expect.objectContaining({
        dungeonIds: ["5"],
        id: "184",
        name: "Chosen",
      }),
    );
    expect(catalogs.units).toContainEqual(
      expect.objectContaining({
        id: "128",
        name: "Barbarous Lasher",
      }),
    );
    expect(catalogs.units).toContainEqual(
      expect.objectContaining({
        groupKey: "NIGHTMIST_FIEND",
        id: "17",
        variant: "Boss",
      }),
    );
    expect(catalogs.units).toContainEqual(
      expect.objectContaining({
        id: "24",
        name: "Ice Tomb",
        status: "INACTIVE",
      }),
    );
  });

  test("keeps names, kill scores, and placements generated from the game data", async () => {
    const catalogs = await runTest(loadEffectiveFellowshipCatalogs);

    expect(catalogs.units).toContainEqual({
      dungeonIds: ["5", "12", "23"],
      groupKey: null,
      id: "10",
      killScore: 3,
      name: "Ashen Arsonist",
      status: "ACTIVE",
      variant: null,
    });
    expect(catalogs.units).toContainEqual({
      dungeonIds: ["23"],
      groupKey: null,
      id: "16",
      killScore: 2,
      name: "Coldbrine Elementalist",
      status: "ACTIVE",
      variant: null,
    });
  });

  test("loads catalogs through an effect", async () => {
    await runTest(
      loadEffectiveFellowshipCatalogs.pipe(
        E.map((catalogs) => {
          return expect(catalogs.units.length).toBeGreaterThan(0);
        }),
      ),
    );
  });
});

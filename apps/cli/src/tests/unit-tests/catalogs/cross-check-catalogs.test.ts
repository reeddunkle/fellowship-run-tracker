import * as E from "effect/Effect";
import { describe, expect, test } from "vitest";

import { parseFellowshipLogLine } from "@frt/api/services/fellowship/parsing/parse-fellowship-log-line.ts";
import {
  makeCombatLogObserver,
  mergeCombatLogObservations,
} from "@frt/cli/catalogs/combat-logs/combat-log-observations.ts";
import { crossCheckCatalogs } from "@frt/cli/catalogs/combat-logs/cross-check-catalogs.ts";

const LOG_LINES = [
  `2026-12-13T10:10:43.267-05:00|ZONE_CHANGE|"Cithrel's Fall"|7|2|`,
  `2026-12-13T10:10:43.481-05:00|MAP_CHANGE|1|"Global"|-19570.601320|33429.398680|-33641.617051|29958.382949`,
  `2026-12-13T10:11:26.608-05:00|UNIT_DEATH|Npc-3652715056-165|"Eldrin Swordsman"|Player-3284141136|"vantraqt"|1731|"Volatile Poison"|1131|0.005319`,
  `2026-12-13T10:11:26.809-05:00|UNIT_DEATH|Npc-409469664-161|"Ice Shardling"|Player-3284141136|"vantraqt"|1212|"Arachnid Assault"|0|0.010638`,
  `2026-12-13T10:11:27.000-05:00|UNIT_DEATH|Player-3284141136|"vantraqt"|Npc-409469664-161|"Ice Shardling"|1212|"Arachnid Assault"|0|0.010638`,
  `2026-12-13T10:13:31.124-05:00|ENCOUNTER_START|1|["Noor, The Betrayer"]`,
  `2026-12-13T10:17:49.389-05:00|UNIT_DESTROYED|Npc-1444938960-999|"Mystery Unit"|0.952128`,
];

const observeLines = (lines: ReadonlyArray<string>) => {
  const observer = makeCombatLogObserver();

  return E.forEach(lines, parseFellowshipLogLine, { concurrency: 1 }).pipe(
    E.map((events) => {
      events.forEach((event) => {
        if (event !== undefined) {
          observer.observe(event);
        }
      });

      return observer.result();
    }),
    E.runPromise,
  );
};

const CATALOGS = {
  dungeons: [
    { dungeonId: "7", mapId: "8", name: "Cithrel's Fall" },
    { dungeonId: "23", mapId: "30", name: "Ransack of Drakheim" },
  ],
  encounters: [{ dungeonId: "23", encounterId: "1", name: "Noor" }],
  units: [
    { dungeonIds: ["7"], id: "161", name: "Ice Shardling" },
    { dungeonIds: ["23"], id: "165", name: "Eldrin Swordsman" },
    { dungeonIds: ["7", "23"], id: "200", name: "Unseen Unit" },
  ],
};

describe("crossCheckCatalogs", () => {
  test("warns about units, encounters, and maps the catalog contradicts", async () => {
    const observations = await observeLines(LOG_LINES);
    const result = crossCheckCatalogs({ catalogs: CATALOGS, observations });

    expect(result.warnings).toEqual([
      "Combat logs show unit 999 (Mystery Unit), which the catalog doesn't have.",
      "Combat logs show unit 165 (Eldrin Swordsman) in dungeons 7, which its catalog entry doesn't list.",
      "Combat logs show encounter 1 (Noor) in dungeons 7, but the catalog puts it in 23.",
      "Combat logs show maps 1 in dungeon 7 (Cithrel's Fall), but never its catalog map 8.",
    ]);
  });

  test("ignores player deaths", async () => {
    const observations = await observeLines(LOG_LINES);

    expect([...observations.unitNames.keys()].sort()).toEqual([
      "161",
      "165",
      "999",
    ]);
  });

  test("summarizes listed dungeons the logs visited without the unit", async () => {
    const observations = await observeLines(LOG_LINES);
    const result = crossCheckCatalogs({
      catalogs: CATALOGS,
      observations: mergeCombatLogObservations([
        observations,
        {
          ...observations,
          unitDungeonIds: new Map([["200", new Set(["23"])]]),
          unitNames: new Map([["200", "Unseen Unit"]]),
        },
      ]),
    });

    expect(result.summaries).toEqual([
      "1 units are listed in dungeons the logs visited but never show them in: 200 Unseen Unit (7).",
    ]);
  });
});

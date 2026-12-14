import * as DateTime from "effect/DateTime";
import * as E from "effect/Effect";
import * as Stream from "effect/Stream";
import { describe, expect, test } from "vitest";

import { streamFellowshipLogsGatewayEvents } from "@frt/api/services/fellowship-logs-gateway/events/stream-fellowship-logs-gateway-events.ts";
import { type FellowshipLogsGatewayReport } from "@frt/api/services/fellowship-logs-gateway/validation/fellowship-logs-gateway-report-schema.ts";

const REPORT_START_TIME = 1_797_174_812_308;

function makeReport(
  data: FellowshipLogsGatewayReport["events"]["data"],
): FellowshipLogsGatewayReport {
  return {
    code: "wFLN9zGBX7mkCRbJ",
    endTime: REPORT_START_TIME + 10_235_954,
    events: {
      data,
      nextPageTimestamp: null,
    },
    masterData: {
      actors: [],
      gameVersion: 1,
      logVersion: 1,
    },
    revision: 1,
    startTime: REPORT_START_TIME,
    title: "Report",
  };
}

function collectEvents(report: FellowshipLogsGatewayReport) {
  return E.runPromise(
    Stream.succeed(report).pipe(
      streamFellowshipLogsGatewayEvents,
      Stream.runCollect,
      E.map(Array.from),
    ),
  );
}

describe("streamFellowshipLogsGatewayEvents", () => {
  test("converts dungeon encounter boundaries", async () => {
    const events = await collectEvents(
      makeReport([
        {
          encounterID: 27,
          name: "Apostate Veras",
          timestamp: 100,
          type: "dungeonencounterstart",
        },
        {
          encounterID: 27,
          kill: true,
          name: "Apostate Veras",
          timestamp: 900,
          type: "dungeonencounterend",
        },
      ]),
    );

    expect(events).toEqual([
      {
        encounterId: "27",
        encounterNames: ["Apostate Veras"],
        timestamp: DateTime.makeUnsafe(REPORT_START_TIME + 100),
        type: "ENCOUNTER_START",
      },
      {
        encounterId: "27",
        encounterNames: ["Apostate Veras"],
        succeeded: true,
        timestamp: DateTime.makeUnsafe(REPORT_START_TIME + 900),
        type: "ENCOUNTER_END",
      },
    ]);
  });

  test("decodes a season 3.2 Eternal run from its game mode and level", async () => {
    const events = await collectEvents(
      makeReport([
        {
          affixes: [12, 22, 4, 6],
          difficulty: 10,
          encounterID: 8,
          fight: 11,
          gameMode: 5,
          level: 32,
          name: "Wyrmheart",
          size: 4,
          timestamp: 9_584_126,
          type: "dungeonstart",
        },
        {
          difficulty: 10,
          encounterID: 8,
          fight: 11,
          gameMode: 5,
          kill: true,
          name: "",
          size: 4,
          timestamp: 10_235_954,
          type: "dungeonend",
        },
      ]),
    );

    const expectedRun = {
      absoluteDungeonLevel: 32,
      adventureDifficulty: undefined,
      dungeonCategory: "ETERNAL",
      dungeonId: "8",
      dungeonLevel: 32,
      dungeonName: "Wyrmheart",
    };

    expect(events).toMatchObject([
      { ...expectedRun, type: "DUNGEON_START" },
      { ...expectedRun, succeeded: true, type: "DUNGEON_END" },
    ]);
  });

  test("decodes an Adventure difficulty from the game mode", async () => {
    const events = await collectEvents(
      makeReport([
        {
          affixes: [23, 29],
          difficulty: 10,
          encounterID: 8,
          fight: 1,
          gameMode: 3,
          level: 1,
          name: "Wyrmheart",
          size: 4,
          timestamp: 100,
          type: "dungeonstart",
        },
      ]),
    );

    expect(events).toMatchObject([
      {
        adventureDifficulty: "MEDIUM",
        dungeonCategory: "ADVENTURE",
        dungeonLevel: 1,
        type: "DUNGEON_START",
      },
    ]);
  });
});

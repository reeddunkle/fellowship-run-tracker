import { describe, expect, test } from "vitest";

import {
  compareReportFightsWithLocalRuns,
  type LocalRunForComparison,
  type ReportFightForComparison,
} from "@frt/api/services/fellowship-logs-gateway/verification/compare-report-fights-with-local-runs.ts";

const REPORT_START_TIME = 1_797_174_812_308;

const TOLERANCE_MILLISECONDS = 10_000;

function makeFight(
  overrides: Partial<ReportFightForComparison> &
    Pick<ReportFightForComparison, "id" | "startTime">,
): ReportFightForComparison {
  return {
    difficulty: 10,
    difficultyLevel: 32,
    encounterID: 200_008,
    name: "Wyrmheart",
    ...overrides,
  };
}

function makeLocalRun(
  overrides: Partial<LocalRunForComparison> &
    Pick<LocalRunForComparison, "startedAtMilliseconds">,
): LocalRunForComparison {
  return {
    absoluteDungeonLevel: 32,
    adventureDifficulty: undefined,
    dungeonCategory: "ETERNAL",
    dungeonId: "8",
    dungeonName: "Wyrmheart",
    loggedAtMilliseconds: overrides.startedAtMilliseconds + 2_000,
    ...overrides,
  };
}

describe("compareReportFightsWithLocalRuns", () => {
  test("matches each fight to the closest local run start", () => {
    const first = makeLocalRun({
      startedAtMilliseconds: REPORT_START_TIME + 1_000,
    });
    const second = makeLocalRun({
      absoluteDungeonLevel: 16,
      dungeonId: "6",
      dungeonName: "Empyrean Sands",
      startedAtMilliseconds: REPORT_START_TIME + 600_000,
    });

    const result = compareReportFightsWithLocalRuns({
      fights: [
        makeFight({ id: 1, startTime: 3_000 }),
        makeFight({
          difficultyLevel: 16,
          encounterID: 200_006,
          id: 2,
          name: "Empyrean Sands",
          startTime: 599_500,
        }),
      ],
      localRuns: [second, first],
      reportStartTime: REPORT_START_TIME,
      toleranceMilliseconds: TOLERANCE_MILLISECONDS,
    });

    expect(
      result.fights.map((comparison) => {
        return {
          fightId: comparison.fight.id,
          isDungeonIdMatch: comparison.isDungeonIdMatch,
          isLevelMatch: comparison.isLevelMatch,
          localRun: comparison.localRun,
          offsetMilliseconds: comparison.offsetMilliseconds,
        };
      }),
    ).toEqual([
      {
        fightId: 1,
        isDungeonIdMatch: true,
        isLevelMatch: true,
        localRun: first,
        offsetMilliseconds: 0,
      },
      {
        fightId: 2,
        isDungeonIdMatch: true,
        isLevelMatch: true,
        localRun: second,
        offsetMilliseconds: 500,
      },
    ]);
    expect(result.unmatchedLocalRuns).toEqual([]);
  });

  test("reports dungeon ID and level mismatches", () => {
    const result = compareReportFightsWithLocalRuns({
      fights: [makeFight({ difficultyLevel: 31, id: 1, startTime: 0 })],
      localRuns: [
        makeLocalRun({
          dungeonId: "6",
          startedAtMilliseconds: REPORT_START_TIME,
        }),
      ],
      reportStartTime: REPORT_START_TIME,
      toleranceMilliseconds: TOLERANCE_MILLISECONDS,
    });

    expect(result.fights[0]).toMatchObject({
      isDungeonIdMatch: false,
      isLevelMatch: false,
      reportDungeonId: "8",
    });
  });

  test("leaves fights and local runs outside the tolerance unmatched", () => {
    const farLocalRun = makeLocalRun({
      startedAtMilliseconds: REPORT_START_TIME + 60_000,
    });

    const result = compareReportFightsWithLocalRuns({
      fights: [makeFight({ id: 1, startTime: 0 })],
      localRuns: [farLocalRun],
      reportStartTime: REPORT_START_TIME,
      toleranceMilliseconds: TOLERANCE_MILLISECONDS,
    });

    expect(result.fights[0]).toMatchObject({
      isDungeonIdMatch: false,
      isLevelMatch: false,
      localRun: undefined,
      offsetMilliseconds: undefined,
    });
    expect(result.unmatchedLocalRuns).toEqual([farLocalRun]);
  });

  test("skips trash fights and fights without a dungeon level", () => {
    const result = compareReportFightsWithLocalRuns({
      fights: [
        makeFight({ encounterID: 0, id: 1, startTime: 0 }),
        makeFight({ difficultyLevel: null, id: 2, startTime: 0 }),
      ],
      localRuns: [],
      reportStartTime: REPORT_START_TIME,
      toleranceMilliseconds: TOLERANCE_MILLISECONDS,
    });

    expect(result.fights).toEqual([]);
  });
});

import { getDungeonIdFromFellowshipLogsEncounterId } from "@frt/api/services/fellowship-logs-gateway/fellowship-logs-gateway-response-helpers.ts";
import { type AdventureDifficulty } from "@frt/shared/fellowship/validation/fellowship-common.ts";

export type ReportFightForComparison = {
  readonly difficulty: number | null;
  readonly difficultyLevel: number | null;
  readonly encounterID: number;
  readonly id: number;
  readonly name: string;
  readonly startTime: number;
};

export type LocalRunForComparison = {
  readonly absoluteDungeonLevel: number;
  readonly adventureDifficulty: AdventureDifficulty | undefined;
  readonly dungeonCategory: "ADVENTURE" | "ETERNAL";
  readonly dungeonId: string;
  readonly dungeonName: string;
  readonly loggedAtMilliseconds: number;
  readonly startedAtMilliseconds: number;
};

export type FightComparison = {
  readonly fight: ReportFightForComparison;
  readonly fightStartedAtMilliseconds: number;
  readonly localRun: LocalRunForComparison | undefined;
  readonly offsetMilliseconds: number | undefined;
  readonly reportDungeonId: string;
  readonly isDungeonIdMatch: boolean;
  readonly isLevelMatch: boolean;
};

export type ReportFightsComparison = {
  readonly fights: ReadonlyArray<FightComparison>;
  readonly unmatchedLocalRuns: ReadonlyArray<LocalRunForComparison>;
};

function getOffsetMilliseconds({
  fightStartedAtMilliseconds,
  localRun,
}: {
  readonly fightStartedAtMilliseconds: number;
  readonly localRun: LocalRunForComparison;
}): number {
  return Math.min(
    Math.abs(fightStartedAtMilliseconds - localRun.startedAtMilliseconds),
    Math.abs(fightStartedAtMilliseconds - localRun.loggedAtMilliseconds),
  );
}

function findClosestLocalRun({
  candidates,
  fightStartedAtMilliseconds,
  toleranceMilliseconds,
}: {
  readonly candidates: ReadonlyArray<LocalRunForComparison>;
  readonly fightStartedAtMilliseconds: number;
  readonly toleranceMilliseconds: number;
}) {
  return candidates
    .map((localRun) => {
      return {
        localRun,
        offsetMilliseconds: getOffsetMilliseconds({
          fightStartedAtMilliseconds,
          localRun,
        }),
      };
    })
    .filter(({ offsetMilliseconds }) => {
      return offsetMilliseconds <= toleranceMilliseconds;
    })
    .toSorted((left, right) => {
      return left.offsetMilliseconds - right.offsetMilliseconds;
    })[0];
}

export function compareReportFightsWithLocalRuns({
  fights,
  localRuns,
  reportStartTime,
  toleranceMilliseconds,
}: {
  readonly fights: ReadonlyArray<ReportFightForComparison>;
  readonly localRuns: ReadonlyArray<LocalRunForComparison>;
  readonly reportStartTime: number;
  readonly toleranceMilliseconds: number;
}): ReportFightsComparison {
  const dungeonFights = fights.filter((fight) => {
    return fight.encounterID !== 0 && fight.difficultyLevel !== null;
  });

  const initial: {
    readonly comparisons: ReadonlyArray<FightComparison>;
    readonly remainingLocalRuns: ReadonlyArray<LocalRunForComparison>;
  } = { comparisons: [], remainingLocalRuns: localRuns };

  const { comparisons, remainingLocalRuns } = dungeonFights.reduce(
    (state, fight) => {
      const fightStartedAtMilliseconds = reportStartTime + fight.startTime;

      const match = findClosestLocalRun({
        candidates: state.remainingLocalRuns,
        fightStartedAtMilliseconds,
        toleranceMilliseconds,
      });

      const reportDungeonId = getDungeonIdFromFellowshipLogsEncounterId(
        fight.encounterID,
      );

      const comparison: FightComparison = {
        fight,
        fightStartedAtMilliseconds,
        isDungeonIdMatch: match?.localRun.dungeonId === reportDungeonId,
        isLevelMatch:
          match?.localRun.absoluteDungeonLevel === fight.difficultyLevel,
        localRun: match?.localRun,
        offsetMilliseconds: match?.offsetMilliseconds,
        reportDungeonId,
      };

      return {
        comparisons: [...state.comparisons, comparison],
        remainingLocalRuns: state.remainingLocalRuns.filter((localRun) => {
          return localRun !== match?.localRun;
        }),
      };
    },
    initial,
  );

  return {
    fights: comparisons,
    unmatchedLocalRuns: remainingLocalRuns,
  };
}

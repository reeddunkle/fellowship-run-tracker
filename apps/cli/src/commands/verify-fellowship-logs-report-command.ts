import * as Console from "effect/Console";
import * as Command from "effect/cli/Command";
import * as Flag from "effect/cli/Flag";
import * as DateTime from "effect/DateTime";
import * as E from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";

import { appConfig } from "@frt/api/app-config.ts";
import { FellowshipLogsGatewayRequestError } from "@frt/api/errors/fellowship-logs-gateway-error.ts";
import { NodeHttpClientLayer } from "@frt/api/layers/node-platform-layer.ts";
import { parseFellowshipEventStream } from "@frt/api/services/fellowship/parsing/parse-fellowship-event-stream.ts";
import { makeClientCredentialsGatewayAccessSource } from "@frt/api/services/fellowship-logs-gateway/fellowship-logs-gateway-access.ts";
import { makeFellowshipLogsGatewayHttpQuery } from "@frt/api/services/fellowship-logs-gateway/fellowship-logs-gateway-http-query.ts";
import { FellowshipLogsGatewayRequestPacer } from "@frt/api/services/fellowship-logs-gateway/fellowship-logs-gateway-request-pacer.ts";
import {
  getGraphQLResponseData,
  getReportOrFail,
} from "@frt/api/services/fellowship-logs-gateway/fellowship-logs-gateway-response-helpers.ts";
import { makeQuery } from "@frt/api/services/fellowship-logs-gateway/query/make-query.ts";
import { RATE_LIMIT_DATA_SELECTION } from "@frt/api/services/fellowship-logs-gateway/query/rate-limit-data-query.ts";
import { makeFellowshipLogsGatewayGraphQLResponseSchema } from "@frt/api/services/fellowship-logs-gateway/validation/fellowship-logs-gateway-graphql-schema.ts";
import {
  compareReportFightsWithLocalRuns,
  type FightComparison,
  type LocalRunForComparison,
} from "@frt/api/services/fellowship-logs-gateway/verification/compare-report-fights-with-local-runs.ts";
import { FELLOWSHIP_EVENT } from "@frt/shared/fellowship/constants/fellowship-event.ts";
import { withRateLimitData } from "@frt/shared/fellowship-logs/fellowship-logs-rate-limit-schema.ts";
import { FellowshipLogsReportCodeSchema } from "@frt/shared/fellowship-logs/fellowship-logs-report-code-schema.ts";
import { NonEmptyStringSchema } from "@frt/shared/util/common-schemas.ts";

const DEFAULT_CACHE_DIRECTORY = "test-logs/fellowship-logs-reports";

const MATCH_TOLERANCE_MILLISECONDS = 10_000;

const REPORT_FIGHTS_QUERY = makeQuery({
  capability: "USER_POINT_ELIGIBLE",
  name: "GetReportFights",
  selections: [
    `
      reportData {
        report(code: $reportCode) {
          startTime
          fights {
            id
            name
            encounterID
            difficulty
            difficultyLevel
            startTime
          }
        }
      }
    `,
    RATE_LIMIT_DATA_SELECTION,
  ],
  variables: ["$reportCode: String!"],
});

const ReportFightsResponseDataSchema = withRateLimitData({
  reportData: Schema.Struct({
    report: Schema.Struct({
      fights: Schema.Array(
        Schema.Struct({
          difficulty: Schema.NullOr(Schema.Int),
          difficultyLevel: Schema.NullOr(Schema.Int),
          encounterID: Schema.Int,
          id: Schema.Int,
          name: Schema.String,
          startTime: Schema.Finite,
        }),
      ),
      startTime: Schema.Finite,
    }).pipe(Schema.NullOr),
  }),
});

const ReportFightsResponseSchema =
  makeFellowshipLogsGatewayGraphQLResponseSchema(
    ReportFightsResponseDataSchema,
  );

const decodeCachedResponse = Schema.decodeEffect(
  Schema.fromJsonString(ReportFightsResponseSchema),
);

const encodePrettyJson = Schema.encodeEffect(
  Schema.fromJsonString(Schema.Unknown, { space: 2 }),
);

type VerifyFellowshipLogsReportCommandInput = {
  readonly cacheDirectory: string;
  readonly logFilePath: string;
  readonly refresh: boolean;
  readonly reportCode: typeof FellowshipLogsReportCodeSchema.Type;
};

const fetchReportFightsResponse = E.fn("fetchReportFightsResponse")(function* (
  reportCode: string,
) {
  const clientIdOption = yield* appConfig.fellowshipLogsClientId;
  const clientSecretOption = yield* appConfig.fellowshipLogsClientSecret;

  if (Option.isNone(clientIdOption) || Option.isNone(clientSecretOption)) {
    return yield* new FellowshipLogsGatewayRequestError({
      cause: new Error(
        "Fellowship Logs credentials are not configured in the environment.",
      ),
      operation: "GetAccessToken",
    });
  }

  const query = yield* makeFellowshipLogsGatewayHttpQuery(
    makeClientCredentialsGatewayAccessSource({
      clientId: clientIdOption.value,
      clientSecret: clientSecretOption.value,
    }),
  );

  return yield* query(
    { query: REPORT_FIGHTS_QUERY, variables: { reportCode } },
    ReportFightsResponseDataSchema,
  );
});

const loadReportFightsResponse = E.fn("loadReportFightsResponse")(function* ({
  cacheDirectory,
  refresh,
  reportCode,
}: Pick<
  VerifyFellowshipLogsReportCommandInput,
  "cacheDirectory" | "refresh" | "reportCode"
>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const cacheFilePath = path.resolve(cacheDirectory, `${reportCode}.json`);

  const isCached = yield* fileSystem.exists(cacheFilePath);

  if (isCached && !refresh) {
    yield* E.logInfo("Using saved Fellowship Logs response.", {
      cacheFilePath,
    });

    return yield* fileSystem
      .readFileString(cacheFilePath)
      .pipe(E.flatMap(decodeCachedResponse));
  }

  const response = yield* fetchReportFightsResponse(reportCode);

  yield* fileSystem.makeDirectory(path.dirname(cacheFilePath), {
    recursive: true,
  });

  yield* fileSystem.writeFileString(
    cacheFilePath,
    `${yield* encodePrettyJson(response)}\n`,
  );

  yield* E.logInfo("Saved Fellowship Logs response.", { cacheFilePath });

  return response;
});

const readLocalRuns = E.fn("readLocalRuns")(function* (logFilePath: string) {
  const fileSystem = yield* FileSystem.FileSystem;

  const events = yield* fileSystem
    .stream(logFilePath)
    .pipe(
      Stream.decodeText,
      Stream.splitLines,
      parseFellowshipEventStream,
      Stream.runCollect,
    );

  return events.flatMap((event): ReadonlyArray<LocalRunForComparison> => {
    return event.type === FELLOWSHIP_EVENT.DUNGEON_START
      ? [
          {
            absoluteDungeonLevel: event.absoluteDungeonLevel,
            adventureDifficulty: event.adventureDifficulty,
            dungeonCategory: event.dungeonCategory,
            dungeonId: event.dungeonId,
            dungeonName: event.dungeonName,
            loggedAtMilliseconds: DateTime.toEpochMillis(event.timestamp),
            startedAtMilliseconds: DateTime.toEpochMillis(event.startedAt),
          },
        ]
      : [];
  });
});

function describeLocalRun(localRun: LocalRunForComparison | undefined) {
  if (localRun === undefined) {
    return "(no local run within 10s)";
  }

  const mode =
    localRun.dungeonCategory === "ADVENTURE"
      ? `Adventure ${localRun.adventureDifficulty ?? "?"}`
      : `Eternal ${localRun.absoluteDungeonLevel}`;

  return `${localRun.dungeonId} ${localRun.dungeonName}, ${mode}`;
}

function formatFightComparison(comparison: FightComparison) {
  const { fight, localRun } = comparison;

  const offset =
    comparison.offsetMilliseconds === undefined
      ? "-"
      : `${(comparison.offsetMilliseconds / 1_000).toFixed(1)}s`;

  return [
    `fight ${String(fight.id).padStart(3)}`,
    `${fight.encounterID} -> ${comparison.reportDungeonId.padEnd(3)}`,
    `level ${String(fight.difficultyLevel).padStart(3)}`,
    `difficulty ${String(fight.difficulty).padStart(4)}`,
    fight.name.padEnd(24),
    `| local: ${describeLocalRun(localRun).padEnd(40)}`,
    `offset ${offset.padStart(5)}`,
    `id ${comparison.isDungeonIdMatch ? "OK" : "MISMATCH"}`,
    `level ${comparison.isLevelMatch ? "OK" : "MISMATCH"}`,
  ].join("  ");
}

const runVerifyFellowshipLogsReportCommand = E.fn(
  "runVerifyFellowshipLogsReportCommand",
)(function* (input: VerifyFellowshipLogsReportCommandInput) {
  const response = yield* loadReportFightsResponse(input);
  const responseData = yield* getGraphQLResponseData(response);
  const report = yield* getReportOrFail({
    report: responseData.reportData.report,
    reportCode: input.reportCode,
  });

  const localRuns = yield* readLocalRuns(input.logFilePath);

  const comparison = compareReportFightsWithLocalRuns({
    fights: report.fights,
    localRuns,
    reportStartTime: report.startTime,
    toleranceMilliseconds: MATCH_TOLERANCE_MILLISECONDS,
  });

  const mismatchCount = comparison.fights.filter((fightComparison) => {
    return !fightComparison.isDungeonIdMatch || !fightComparison.isLevelMatch;
  }).length;

  yield* Console.log(
    [
      `Report ${input.reportCode}: ${comparison.fights.length} dungeon fights, ${localRuns.length} local runs`,
      "",
      ...comparison.fights.map(formatFightComparison),
      "",
      "Local runs with no matching fight:",
      ...(comparison.unmatchedLocalRuns.length === 0
        ? ["  (none)"]
        : comparison.unmatchedLocalRuns.map((localRun) => {
            return `  ${DateTime.formatIso(DateTime.makeUnsafe(localRun.startedAtMilliseconds))}  ${describeLocalRun(localRun)}`;
          })),
      "",
      `Mismatches: ${mismatchCount}, unmatched local runs: ${comparison.unmatchedLocalRuns.length}`,
    ].join("\n"),
  );
});

export const verifyFellowshipLogsReportCommand = Command.make(
  "verify-fellowship-logs-report",
  {
    cacheDirectory: Flag.String("cache-dir").pipe(
      Flag.withSchema(NonEmptyStringSchema),
      Flag.withDefault(DEFAULT_CACHE_DIRECTORY),
      Flag.withDescription(
        "Directory for the saved Fellowship Logs response, one file per report.",
      ),
    ),
    logFilePath: Flag.String("log").pipe(
      Flag.withAlias("l"),
      Flag.withSchema(NonEmptyStringSchema),
      Flag.withDescription("The local combat log that was uploaded."),
    ),
    refresh: Flag.Boolean("refresh").pipe(
      Flag.withDefault(false),
      Flag.withDescription(
        "Fetch the report again instead of using the saved response.",
      ),
    ),
    reportCode: Flag.String("report-code").pipe(
      Flag.withSchema(FellowshipLogsReportCodeSchema),
      Flag.withDescription("Fellowship Logs report code."),
    ),
  },
  runVerifyFellowshipLogsReportCommand,
).pipe(
  Command.withDescription(
    "Compare each dungeon fight in a Fellowship Logs report with the same run in the local combat log: dungeon ID, level, and Eternal or Adventure mode. Makes one API call per report, then reuses the saved response.",
  ),
  Command.provide(
    Layer.mergeAll(
      NodeHttpClientLayer,
      FellowshipLogsGatewayRequestPacer.layer,
    ),
  ),
);

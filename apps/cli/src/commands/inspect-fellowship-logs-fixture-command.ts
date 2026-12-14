import * as Console from "effect/Console";
import * as Command from "effect/cli/Command";
import * as Flag from "effect/cli/Flag";
import * as DateTime from "effect/DateTime";
import * as E from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";

import { streamFellowshipLogsGatewayEvents } from "@frt/api/services/fellowship-logs-gateway/events/stream-fellowship-logs-gateway-events.ts";
import { FELLOWSHIP_LOGS_FIXTURE_DIRECTORY } from "@frt/api/services/fellowship-logs-gateway/fellowship-logs-gateway-fixture-paths.ts";
import { FellowshipLogsGateway } from "@frt/api/services/fellowship-logs-gateway/fellowship-logs-gateway-service.ts";
import { makeAnalyticsDatabaseLayer } from "@frt/db/databases/analytics-database.ts";
import { makeFellowshipLogsCacheDatabaseLayer } from "@frt/db/databases/fellowship-logs-cache-database.ts";
import { FELLOWSHIP_EVENT } from "@frt/shared/fellowship/constants/fellowship-event.ts";
import { type FellowshipEvent } from "@frt/shared/fellowship/validation/fellowship-event-schema.ts";
import { FellowshipLogsFightIdSchema } from "@frt/shared/fellowship-logs/fellowship-logs-fight-id-schema.ts";
import { FellowshipLogsReportCodeSchema } from "@frt/shared/fellowship-logs/fellowship-logs-report-code-schema.ts";

type InspectFellowshipLogsFixtureCommandInput = {
  readonly fightId: typeof FellowshipLogsFightIdSchema.Type;
  readonly reportCode: typeof FellowshipLogsReportCodeSchema.Type;
};

const encodePrettyJson = Schema.encodeEffect(
  Schema.fromJsonString(Schema.Unknown, { space: 2 }),
);

const RAW_RUN_EVENT_TYPES = new Set(["dungeonstart", "dungeonend"]);

function isRawRunEvent(event: unknown): boolean {
  return (
    typeof event === "object" &&
    event !== null &&
    "type" in event &&
    typeof event.type === "string" &&
    RAW_RUN_EVENT_TYPES.has(event.type)
  );
}

function summarizeDecodedEvent(event: FellowshipEvent) {
  switch (event.type) {
    case FELLOWSHIP_EVENT.DUNGEON_START: {
      return {
        absoluteDungeonLevel: event.absoluteDungeonLevel,
        adventureDifficulty: event.adventureDifficulty ?? null,
        affixIds: event.affixIds,
        dungeonCategory: event.dungeonCategory,
        dungeonId: event.dungeonId,
        dungeonLevel: event.dungeonLevel ?? null,
        dungeonName: event.dungeonName,
        type: event.type,
      };
    }
    case FELLOWSHIP_EVENT.DUNGEON_END: {
      return {
        dungeonCategory: event.dungeonCategory,
        dungeonLevel: event.dungeonLevel ?? null,
        succeeded: event.succeeded,
        type: event.type,
      };
    }
    case FELLOWSHIP_EVENT.ENCOUNTER_START: {
      return {
        encounterId: event.encounterId,
        encounterNames: event.encounterNames,
        type: event.type,
      };
    }
    case FELLOWSHIP_EVENT.ENCOUNTER_END: {
      return {
        encounterId: event.encounterId,
        encounterNames: event.encounterNames,
        succeeded: event.succeeded,
        type: event.type,
      };
    }
    default: {
      return undefined;
    }
  }
}

const runInspectFellowshipLogsFixtureCommand = E.fn(
  "runInspectFellowshipLogsFixtureCommand",
)(function* ({
  fightId,
  reportCode,
}: InspectFellowshipLogsFixtureCommandInput) {
  const gateway = yield* FellowshipLogsGateway;

  const metadata = yield* gateway.getDungeonRunMetadata({
    fightId,
    reportCode,
  });

  const reportPages = yield* gateway
    .streamReportPages({ fightId, reportCode })
    .pipe(Stream.runCollect);

  const rawRunEvents = reportPages.flatMap((reportPage) => {
    return reportPage.events.data.filter(isRawRunEvent);
  });

  const decodedEvents = yield* streamFellowshipLogsGatewayEvents(
    Stream.fromIterable(reportPages),
  ).pipe(Stream.runCollect);

  const runEvents = decodedEvents.flatMap((event) => {
    const summary = summarizeDecodedEvent(event);

    return summary === undefined ? [] : [summary];
  });

  const deathCount = decodedEvents.filter((event) => {
    return event.type === FELLOWSHIP_EVENT.UNIT_DEATH;
  }).length;

  const output = yield* encodePrettyJson({
    decoded: {
      deathCount,
      eventCount: decodedEvents.length,
      runEvents,
    },
    fixtureDirectory: FELLOWSHIP_LOGS_FIXTURE_DIRECTORY,
    metadata: {
      dungeonId: metadata.dungeonId,
      dungeonLevel: metadata.dungeonLevel,
      endedAt: DateTime.formatIso(metadata.endedAt),
      isInProgress: metadata.isInProgress,
      startedAt: DateTime.formatIso(metadata.startedAt),
    },
    raw: {
      pageCount: reportPages.length,
      runEvents: rawRunEvents,
    },
  });

  yield* Console.log(output);
});

export const inspectFellowshipLogsFixtureCommand = Command.make(
  "inspect-fellowship-logs-fixture",
  {
    fightId: Flag.Int("fight-id").pipe(
      Flag.withSchema(FellowshipLogsFightIdSchema),
      Flag.withDescription("Fight ID within the report."),
    ),
    reportCode: Flag.String("report-code").pipe(
      Flag.withSchema(FellowshipLogsReportCodeSchema),
      Flag.withDescription("Fellowship Logs report code."),
    ),
  },
  runInspectFellowshipLogsFixtureCommand,
).pipe(
  Command.withDescription(
    "Decode a captured Fellowship Logs fixture the way an import does and print the raw and decoded run fields. Reads only fixture files.",
  ),
  Command.provide(
    FellowshipLogsGateway.fixtureLayer.pipe(
      Layer.provide([
        makeAnalyticsDatabaseLayer(":memory:"),
        makeFellowshipLogsCacheDatabaseLayer(":memory:"),
      ]),
    ),
  ),
);

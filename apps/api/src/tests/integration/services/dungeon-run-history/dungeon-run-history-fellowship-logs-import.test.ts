import * as E from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as SqlSchema from "effect/sql/SqlSchema";
import { describe, expect, test } from "vitest";

import { FellowshipLogsDungeonRunImporter } from "@frt/api/application/fellowship-logs-dungeon-run-importer/fellowship-logs-dungeon-run-importer-service.ts";
import { DungeonRunHistory } from "@frt/api/services/dungeon-run-history/dungeon-run-history-service.ts";
import { makeFellowshipLogsDungeonRunImporterIntegrationTestHarness } from "@frt/api/tests/common/harnesses/fellowship-logs-dungeon-run-importer-integration-test-harness.ts";
import { runTest } from "@frt/api/tests/common/run-test.ts";
import { MainDatabase } from "@frt/db/databases/main-database.ts";
import { DungeonIdSchema } from "@frt/shared/fellowship/validation/fellowship-common.ts";
import { FellowshipLogsFightIdSchema } from "@frt/shared/fellowship-logs/fellowship-logs-fight-id-schema.ts";
import { FellowshipLogsReportCodeSchema } from "@frt/shared/fellowship-logs/fellowship-logs-report-code-schema.ts";

const REPORT_CODE = Schema.decodeSync(FellowshipLogsReportCodeSchema)(
  "XdfFZzgHBJNr6m3v",
);

const FIGHT_ID = Schema.decodeSync(FellowshipLogsFightIdSchema)(15);

describe("DungeonRunHistory with Fellowship Logs import", () => {
  test("returns history created from imported Fellowship Logs observations", async () => {
    const harness =
      makeFellowshipLogsDungeonRunImporterIntegrationTestHarness();

    const DungeonRunHistoryTestLive = DungeonRunHistory.layer.pipe(
      Layer.provide(harness.layer),
    );

    const TestLive = Layer.merge(harness.layer, DungeonRunHistoryTestLive);

    const program = E.gen(function* () {
      const fellowshipLogsDungeonRunImporter =
        yield* FellowshipLogsDungeonRunImporter;
      const dungeonRunHistory = yield* DungeonRunHistory;
      const sql = yield* MainDatabase;

      const importResult = yield* fellowshipLogsDungeonRunImporter.importReport(
        {
          fightId: FIGHT_ID,
          isOwnRun: true,
          reportCode: REPORT_CODE,
        },
      );

      const dungeonRunRows = yield* SqlSchema.findAll({
        execute: () => {
          return sql`
            SELECT
              dungeon_id,
              dungeon_level
            FROM
              dungeon_run
            WHERE
              id = ${importResult.dungeonRunId}
          `;
        },
        Request: Schema.Void,
        Result: Schema.Struct({
          dungeonId: Schema.String,
          dungeonLevel: Schema.Finite,
        }),
      })(undefined);

      expect(dungeonRunRows).toHaveLength(1);

      const [dungeonRun] = dungeonRunRows;

      if (dungeonRun === undefined) {
        return yield* E.die("Expected imported dungeon run.");
      }

      const dungeonId = yield* Schema.decodeEffect(DungeonIdSchema)(
        dungeonRun.dungeonId,
      );

      const result = yield* dungeonRunHistory.getHistory({
        dungeonId,
        dungeonLevel: dungeonRun.dungeonLevel,
      });

      const [observationCount] = yield* SqlSchema.findAll({
        execute: () => {
          return sql`
            SELECT
              COUNT(*) AS count
            FROM
              dungeon_run_observation
            WHERE
              dungeon_run_id = ${importResult.dungeonRunId}
          `;
        },
        Request: Schema.Void,
        Result: Schema.Struct({ count: Schema.Finite }),
      })(undefined);

      const ownObservations = result.observations.filter((observation) => {
        return observation.comparisonGroup === "OWN";
      });

      const allObservations = result.observations.filter((observation) => {
        return observation.comparisonGroup === "ALL";
      });

      expect(observationCount?.count).toBeGreaterThan(0);

      expect(result).toMatchObject({
        comparisonRunCount: 0,
        comparisonSampleCount: 0,
        ownRunCount: 1,
        ownSampleCount: observationCount?.count,
      });

      expect(result.observations).toHaveLength(
        ownObservations.length + allObservations.length,
      );

      expect(ownObservations).toHaveLength(observationCount?.count ?? 0);
      expect(allObservations).toEqual(
        ownObservations.map((observation) => {
          return {
            ...observation,
            comparisonGroup: "ALL",
          };
        }),
      );
    }).pipe(E.provide(TestLive));

    await runTest(program);
  });
});

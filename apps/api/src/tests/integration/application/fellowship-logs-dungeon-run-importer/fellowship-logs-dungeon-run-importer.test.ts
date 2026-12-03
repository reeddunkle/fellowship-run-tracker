import * as E from "effect/Effect";
import * as Schema from "effect/Schema";
import * as SqlSchema from "effect/sql/SqlSchema";
import { describe, expect, test } from "vitest";

import { FellowshipLogsDungeonRunImporter } from "@frt/api/application/fellowship-logs-dungeon-run-importer/fellowship-logs-dungeon-run-importer-service.ts";
import { makeFellowshipLogsDungeonRunImporterIntegrationTestHarness } from "@frt/api/tests/common/harnesses/fellowship-logs-dungeon-run-importer-integration-test-harness.ts";
import { makeFellowshipLogsFetchControl } from "@frt/api/tests/common/layers/controlled-fellowship-logs-fixture-layer.ts";
import { runTest } from "@frt/api/tests/common/run-test.ts";
import { MainDatabase } from "@frt/db/databases/main-database.ts";
import { FellowshipLogsFightIdSchema } from "@frt/shared/fellowship-logs/fellowship-logs-fight-id-schema.ts";
import { FellowshipLogsReportCodeSchema } from "@frt/shared/fellowship-logs/fellowship-logs-report-code-schema.ts";

const REPORT_CODE = Schema.decodeSync(FellowshipLogsReportCodeSchema)(
  "XdfFZzgHBJNr6m3v",
);

const FIGHT_ID = Schema.decodeSync(FellowshipLogsFightIdSchema)(15);

describe("FellowshipLogsDungeonRunImporter", () => {
  test("reports progress as report pages are fetched", async () => {
    const reported: Array<number> = [];

    await E.gen(function* () {
      const fellowshipLogsDungeonRunImporter =
        yield* FellowshipLogsDungeonRunImporter;

      yield* fellowshipLogsDungeonRunImporter.importReport({
        fightId: FIGHT_ID,
        isOwnRun: true,
        onProgress: (fraction) => {
          return E.sync(() => {
            reported.push(fraction);
          });
        },
        reportCode: REPORT_CODE,
      });
    }).pipe(
      E.provide(
        makeFellowshipLogsDungeonRunImporterIntegrationTestHarness({
          fellowshipLogsFetchControl: makeFellowshipLogsFetchControl(),
        }).layer,
      ),
      runTest,
    );

    const isNonDecreasing = reported.every((fraction, index) => {
      return index === 0 || fraction >= (reported[index - 1] ?? 0);
    });

    expect(reported.length).toBeGreaterThan(1);
    expect(isNonDecreasing).toBe(true);
    expect(reported.at(-1)).toBe(1);
  });

  test("imports a Fellowship Logs dungeon run and its observations", async () => {
    await E.gen(function* () {
      const harness =
        makeFellowshipLogsDungeonRunImporterIntegrationTestHarness();

      yield* E.gen(function* () {
        const fellowshipLogsDungeonRunImporter =
          yield* FellowshipLogsDungeonRunImporter;
        const sql = yield* MainDatabase;

        const result = yield* fellowshipLogsDungeonRunImporter.importReport({
          fightId: FIGHT_ID,
          isOwnRun: true,
          reportCode: REPORT_CODE,
        });

        const dungeonRunRows = yield* SqlSchema.findAll({
          execute: () => {
            return sql`
              SELECT
                id,
                started_at,
                ended_at,
                source,
                is_own_run
              FROM
                dungeon_run
              WHERE
                id = ${result.dungeonRunId}
            `;
          },
          Request: Schema.Void,
          Result: Schema.Struct({
            endedAt: Schema.NullOr(Schema.Finite),
            id: Schema.String,
            isOwnRun: Schema.Finite,
            source: Schema.String,
            startedAt: Schema.Finite,
          }),
        })(undefined);

        expect(dungeonRunRows).toEqual([
          {
            endedAt: expect.any(Number),
            id: result.dungeonRunId,
            isOwnRun: 1,
            source: "FELLOWSHIP_LOGS",
            startedAt: expect.any(Number),
          },
        ]);

        const fellowshipLogsDungeonRunRows = yield* SqlSchema.findAll({
          execute: () => {
            return sql`
              SELECT
                dungeon_run_id,
                report_code,
                fight_id
              FROM
                fellowship_logs_dungeon_run
              WHERE
                dungeon_run_id = ${result.dungeonRunId}
            `;
          },
          Request: Schema.Void,
          Result: Schema.Struct({
            dungeonRunId: Schema.String,
            fightId: Schema.Finite,
            reportCode: Schema.String,
          }),
        })(undefined);

        expect(fellowshipLogsDungeonRunRows).toEqual([
          expect.objectContaining({
            dungeonRunId: result.dungeonRunId,
            fightId: FIGHT_ID,
            reportCode: REPORT_CODE,
          }),
        ]);

        const observationRows = yield* SqlSchema.findAll({
          execute: () => {
            return sql`
              SELECT
                dungeon_run_id
              FROM
                dungeon_run_observation
              WHERE
                dungeon_run_id = ${result.dungeonRunId}
            `;
          },
          Request: Schema.Void,
          Result: Schema.Struct({ dungeonRunId: Schema.String }),
        })(undefined);

        expect(observationRows.length).toBeGreaterThan(0);
      }).pipe(E.provide(harness.layer));
    }).pipe(runTest);
  });
});

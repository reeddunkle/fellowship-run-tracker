import * as NodeServices from "@effect/platform-node/NodeServices";
import * as E from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";
import * as SqlSchema from "effect/sql/SqlSchema";
import { describe, expect, test } from "vitest";

import {
  AnalyticsDatabase,
  makeAnalyticsDatabaseLayer,
} from "@frt/db/databases/analytics-database.ts";
import {
  FellowshipLogsCacheDatabase,
  makeFellowshipLogsCacheDatabaseLayer,
} from "@frt/db/databases/fellowship-logs-cache-database.ts";
import { FELLOWSHIP_LOGS_CACHE_SCHEMA_VERSION } from "@frt/db/databases/fellowship-logs-cache-schema.ts";
import {
  MainDatabase,
  makeMainDatabaseLayer,
} from "@frt/db/databases/main-database.ts";
import {
  makeStateDatabaseLayer,
  StateDatabase,
} from "@frt/db/databases/state-database.ts";
import { DatabaseNewerThanAppError } from "@frt/db/errors/database-newer-than-app-error.ts";
import { runTest } from "@frt/db/tests/common/run-test.ts";

const TableRowSchema = Schema.Struct({ name: Schema.String });

const PragmaRowSchema = Schema.Record(
  Schema.String,
  Schema.Union([Schema.Finite, Schema.String]),
);

function listTables(sql: SqlClient.SqlClient) {
  return SqlSchema.findAll({
    execute: () => {
      return sql`
        SELECT
          name
        FROM
          sqlite_master
        WHERE
          type = 'table'
          AND name NOT LIKE 'sqlite_%'
          AND name != 'effect_sql_migrations'
        ORDER BY
          name
      `;
    },
    Request: Schema.Void,
    Result: TableRowSchema,
  })(undefined);
}

function getPragma(sql: SqlClient.SqlClient, pragma: string) {
  return SqlSchema.findOneOption({
    execute: () => {
      return sql`
        PRAGMA ${sql.literal(pragma)}
      `;
    },
    Request: Schema.Void,
    Result: PragmaRowSchema,
  })(undefined).pipe(
    E.map((row) => {
      return Option.match(row, {
        onNone: () => {
          return undefined;
        },
        onSome: (values) => {
          return Object.values(values)[0];
        },
      });
    }),
  );
}

const withTempDirectory = <A, Error, Requirements>(
  program: (directory: string) => E.Effect<A, Error, Requirements>,
) => {
  return E.scoped(
    E.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const directory = yield* fileSystem.makeTempDirectoryScoped({
        prefix: "fellowship-run-tracker-",
      });

      return yield* program(directory);
    }),
  ).pipe(E.provide(NodeServices.layer));
};

describe("Databases", () => {
  test("the main database holds settings, the catalog, configurations and runs", async () => {
    const program = E.gen(function* () {
      const sql = yield* MainDatabase;

      const tableNames = (yield* listTables(sql)).map((table) => {
        return table.name;
      });

      expect(tableNames).toEqual(
        expect.arrayContaining([
          "app_setting",
          "configuration",
          "dungeon",
          "dungeon_run",
          "fellowship_logs_authorization_transaction",
          "fellowship_logs_connection",
        ]),
      );

      expect(tableNames).not.toContain("fellowship_logs_credential");

      expect(tableNames).not.toContain("background_job");
      expect(tableNames).not.toContain("fellowship_logs_request");
      expect(tableNames).not.toContain("fellowship_logs_response");
    }).pipe(E.provide(makeMainDatabaseLayer(":memory:")));

    await runTest(program);
  });

  test("the state database holds the background job queue", async () => {
    const program = E.gen(function* () {
      const sql = yield* StateDatabase;

      const tables = yield* listTables(sql);

      expect(tables).toEqual([{ name: "background_job" }]);

      const columns = yield* SqlSchema.findAll({
        execute: () => {
          return sql`
            PRAGMA table_info (background_job)
          `;
        },
        Request: Schema.Void,
        Result: TableRowSchema,
      })(undefined);

      const columnNames = columns.map((column) => {
        return column.name;
      });

      expect(columnNames).toEqual(
        expect.arrayContaining([
          "waiting_kind",
          "waiting_reason",
          "binding_key",
        ]),
      );
      expect(columnNames).not.toContain("connection_identity");
    }).pipe(E.provide(makeStateDatabaseLayer(":memory:")));

    await runTest(program);
  });

  test("the analytics database holds Fellowship Logs requests and import costs", async () => {
    const program = E.gen(function* () {
      const sql = yield* AnalyticsDatabase;
      const tables = yield* listTables(sql);

      expect(tables).toEqual([
        { name: "fellowship_logs_import_cost" },
        { name: "fellowship_logs_lookup_workflow" },
        { name: "fellowship_logs_request" },
      ]);
    }).pipe(E.provide(makeAnalyticsDatabaseLayer(":memory:")));

    await runTest(program);
  });

  test("the Fellowship Logs cache database holds responses, at the current schema version", async () => {
    const program = E.gen(function* () {
      const sql = yield* FellowshipLogsCacheDatabase;
      const tables = yield* listTables(sql);
      const userVersion = yield* getPragma(sql, "user_version");

      expect(tables).toEqual([{ name: "fellowship_logs_response" }]);

      expect(userVersion).toBe(FELLOWSHIP_LOGS_CACHE_SCHEMA_VERSION);
    }).pipe(E.provide(makeFellowshipLogsCacheDatabaseLayer(":memory:")));

    await runTest(program);
  });

  test("opens each database with incremental auto-vacuum, WAL, its synchronous mode and foreign keys on", async () => {
    const program = withTempDirectory((directory) => {
      return E.gen(function* () {
        const path = yield* Path.Path;

        const main = yield* E.gen(function* () {
          const sql = yield* MainDatabase;

          return [
            yield* getPragma(sql, "auto_vacuum"),
            yield* getPragma(sql, "journal_mode"),
            yield* getPragma(sql, "synchronous"),
            yield* getPragma(sql, "foreign_keys"),
          ];
        }).pipe(
          E.provide(makeMainDatabaseLayer(path.join(directory, "main.db"))),
        );

        const state = yield* E.gen(function* () {
          const sql = yield* StateDatabase;

          return [
            yield* getPragma(sql, "auto_vacuum"),
            yield* getPragma(sql, "journal_mode"),
            yield* getPragma(sql, "synchronous"),
            yield* getPragma(sql, "foreign_keys"),
          ];
        }).pipe(
          E.provide(makeStateDatabaseLayer(path.join(directory, "state.db"))),
        );

        const cache = yield* E.gen(function* () {
          const sql = yield* FellowshipLogsCacheDatabase;

          return [
            yield* getPragma(sql, "auto_vacuum"),
            yield* getPragma(sql, "journal_mode"),
            yield* getPragma(sql, "synchronous"),
            yield* getPragma(sql, "foreign_keys"),
          ];
        }).pipe(
          E.provide(
            makeFellowshipLogsCacheDatabaseLayer(
              path.join(directory, "cache.db"),
            ),
          ),
        );

        // An `auto_vacuum` of 2 is INCREMENTAL.
        expect({ cache, main, state }).toEqual({
          cache: [2, "wal", 1, 1],
          main: [2, "wal", 2, 1],
          state: [2, "wal", 1, 1],
        });
      });
    });

    await runTest(program);
  });

  test("rebuilds a Fellowship Logs cache left by another schema version", async () => {
    const program = withTempDirectory((directory) => {
      return E.gen(function* () {
        const path = yield* Path.Path;
        const filename = path.join(directory, "cache.db");

        yield* E.gen(function* () {
          const sql = yield* FellowshipLogsCacheDatabase;

          yield* sql`
            INSERT INTO
              fellowship_logs_response (
                request_key,
                operation,
                report_code,
                body,
                byte_size,
                created_at,
                last_accessed_at
              )
            VALUES
              ('key', 'FIGHT', 'report', X'00', 1, 1000, 1000)
          `;

          yield* sql`PRAGMA user_version = 999`;
          yield* sql`CREATE TABLE left_behind (id INTEGER)`;
        }).pipe(E.provide(makeFellowshipLogsCacheDatabaseLayer(filename)));

        const reopened = yield* E.gen(function* () {
          const sql = yield* FellowshipLogsCacheDatabase;

          return {
            responses: yield* sql`
              SELECT
                request_key
              FROM
                fellowship_logs_response
            `,
            tables: yield* listTables(sql),
            userVersion: yield* getPragma(sql, "user_version"),
          };
        }).pipe(E.provide(makeFellowshipLogsCacheDatabaseLayer(filename)));

        expect(reopened).toEqual({
          responses: [],
          tables: [{ name: "fellowship_logs_response" }],
          userVersion: FELLOWSHIP_LOGS_CACHE_SCHEMA_VERSION,
        });
      });
    });

    await runTest(program);
  });

  test("refuses to open a main database migrated by a newer app version", async () => {
    const program = withTempDirectory((directory) => {
      return E.gen(function* () {
        const path = yield* Path.Path;
        const filename = path.join(directory, "main.db");

        yield* E.gen(function* () {
          const sql = yield* MainDatabase;

          yield* sql`
            INSERT INTO
              effect_sql_migrations (migration_id, name)
            VALUES
              (999, 'from_the_future')
          `;
        }).pipe(E.provide(makeMainDatabaseLayer(filename)));

        return yield* E.void.pipe(
          E.provide(makeMainDatabaseLayer(filename)),
          E.flip,
        );
      });
    });

    expect(await runTest(program)).toEqual(
      new DatabaseNewerThanAppError({
        database: "Main",
        databaseVersion: 999,
        supportedDatabaseVersion: 1,
      }),
    );
  });

  test("creates the database parent directory on first startup", async () => {
    const program = withTempDirectory((directory) => {
      return E.gen(function* () {
        const path = yield* Path.Path;

        const databaseFilename = path.join(
          directory,
          "nested",
          "data",
          "fellowship-run-tracker.db",
        );

        yield* E.gen(function* () {
          const sql = yield* MainDatabase;

          expect((yield* listTables(sql)).length).toBeGreaterThan(0);
        }).pipe(E.provide(makeMainDatabaseLayer(databaseFilename)));
      });
    });

    await runTest(program);
  });
});

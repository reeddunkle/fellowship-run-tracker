import * as E from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";
import * as SqlSchema from "effect/sql/SqlSchema";

const FreelistCountRowSchema = Schema.Struct({ freelistCount: Schema.Finite });

export function countFreePages(sql: SqlClient.SqlClient) {
  return SqlSchema.findOne({
    execute: () => {
      return sql`PRAGMA freelist_count`;
    },
    Request: Schema.Void,
    Result: FreelistCountRowSchema,
  })(undefined).pipe(
    E.map(({ freelistCount }) => {
      return freelistCount;
    }),
    E.catchTag(["SchemaError", "NoSuchElementError"], E.die),
  );
}

import * as E from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";
import type * as SqlError from "effect/sql/SqlError";
import * as SqlSchema from "effect/sql/SqlSchema";

const FreelistCountRowSchema = Schema.Struct({ freelistCount: Schema.Finite });

export function reclaimFreePages(
  sql: SqlClient.SqlClient,
): E.Effect<void, SqlError.SqlError> {
  const countFreePages = SqlSchema.findOneOption({
    execute: () => {
      return sql`PRAGMA freelist_count`;
    },
    Request: Schema.Void,
    Result: FreelistCountRowSchema,
  })(undefined).pipe(
    E.map((row) => {
      return Option.match(row, {
        onNone: () => {
          return 0;
        },
        onSome: ({ freelistCount }) => {
          return freelistCount;
        },
      });
    }),
    E.catchTag("SchemaError", E.die),
  );

  const freePagesWhileShrinking = (
    freePages: number,
  ): E.Effect<void, SqlError.SqlError> => {
    if (freePages === 0) {
      return E.void;
    }

    return sql`PRAGMA incremental_vacuum`.pipe(
      E.andThen(countFreePages),
      E.flatMap((remainingFreePages) => {
        return remainingFreePages < freePages
          ? freePagesWhileShrinking(remainingFreePages)
          : E.void;
      }),
    );
  };

  return countFreePages.pipe(E.flatMap(freePagesWhileShrinking));
}

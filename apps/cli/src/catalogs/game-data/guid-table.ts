import * as Result from "effect/Result";

import { GuidTableParseError } from "@frt/cli/errors/game-data-error.ts";

export type GuidTableRow = {
  readonly name: string;
  readonly netId: string;
  readonly superseded: boolean;
};

export type GuidTable = {
  readonly kind: string;
  readonly rows: ReadonlyArray<GuidTableRow>;
};

const FIELDS_PER_ROW = 3;

const SUPERSEDED_FLAG = "1";

const CURRENT_FLAG = "0";

function toRow(fields: ReadonlyArray<string>): GuidTableRow | null {
  const [name, netId, flag] = fields;

  if (
    name === undefined ||
    netId === undefined ||
    !/^\d+$/.test(netId) ||
    (flag !== CURRENT_FLAG && flag !== SUPERSEDED_FLAG)
  ) {
    return null;
  }

  return {
    name,
    netId,
    superseded: flag === SUPERSEDED_FLAG,
  };
}

export function parseGuidTable({
  contents,
  filePath,
}: {
  readonly contents: string;
  readonly filePath: string;
}): Result.Result<GuidTable, GuidTableParseError> {
  const [kindLine = "", ...lines] = contents.split(/\r\n|\r|\n/);
  const fields = lines
    .flatMap((line) => {
      return line.split(",");
    })
    .filter((field) => {
      return field !== "";
    });

  if (fields.length % FIELDS_PER_ROW !== 0) {
    return Result.fail(
      new GuidTableParseError({
        filePath,
        reason: `${fields.length} fields don't divide into name, net id, and flag triples`,
      }),
    );
  }

  const rowFields = Array.from(
    { length: fields.length / FIELDS_PER_ROW },
    (_, index) => {
      return fields.slice(index * FIELDS_PER_ROW, (index + 1) * FIELDS_PER_ROW);
    },
  );
  const rows = rowFields.map(toRow);
  const invalidIndex = rows.indexOf(null);

  if (invalidIndex !== -1) {
    return Result.fail(
      new GuidTableParseError({
        filePath,
        reason: `row ${invalidIndex + 1} (${rowFields[invalidIndex]?.join(",")}) isn't a name, net id, and 0 or 1 flag`,
      }),
    );
  }

  return Result.succeed({
    kind: kindLine.trim(),
    rows: rows.filter((row): row is GuidTableRow => {
      return row !== null;
    }),
  });
}

export function currentRows(table: GuidTable): ReadonlyArray<GuidTableRow> {
  return table.rows.filter((row) => {
    return !row.superseded;
  });
}

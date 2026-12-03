import path from "node:path";

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as A from "effect/Array";
import * as Digest from "effect/crypto/Digest";
import * as E from "effect/Effect";
import * as Hex from "effect/encoding/Hex";
import * as FileSystem from "effect/FileSystem";
import { pipe } from "effect/Function";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Order from "effect/Order";

import { CATALOG_CHECKSUMS_FILE_PATH } from "@frt/db/catalogs/catalog-paths.ts";
import { loadEffectiveFellowshipCatalogs } from "@frt/db/catalogs/load-effective-fellowship-catalogs.ts";
import { encodeJson } from "@frt/shared/util/common-schemas.ts";

const OUTPUT_FILE_PATH = CATALOG_CHECKSUMS_FILE_PATH;

const GENERATED_DIRECTORY_PATH = path.dirname(OUTPUT_FILE_PATH);

const stringOrder = Order.String;

type JsonSortEntry<Value> = {
  readonly encodedValue: string;
  readonly value: Value;
};

const sortByJson = E.fn("sortByJson")(function* <Value>(
  values: Iterable<Value>,
) {
  const encodedValues = yield* E.forEach(
    values,
    (value) => {
      return encodeJson(value).pipe(
        E.map((encodedValue): JsonSortEntry<Value> => {
          return {
            encodedValue,
            value,
          };
        }),
      );
    },
    { concurrency: 1 },
  );

  return pipe(
    encodedValues,
    A.sort(
      Order.mapInput(stringOrder, (entry: JsonSortEntry<Value>) => {
        return entry.encodedValue;
      }),
    ),
    A.map((entry) => {
      return entry.value;
    }),
  );
});

const hashCatalog = E.fn("hashCatalog")(function* (
  catalog: ReadonlyArray<unknown>,
) {
  const digestService = yield* Digest.Digest;

  const contents = yield* encodeJson(catalog);
  const digest = yield* digestService.digest(
    Digest.sha256,
    new TextEncoder().encode(contents),
  );

  return Hex.encode(digest);
});

const generateCatalogChecksums = E.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;

  const catalogs = yield* loadEffectiveFellowshipCatalogs;

  const checksums = {
    ability: yield* sortByJson(catalogs.abilities).pipe(E.flatMap(hashCatalog)),
    dungeon: yield* sortByJson(catalogs.dungeons).pipe(E.flatMap(hashCatalog)),
    encounter: yield* sortByJson(catalogs.encounters).pipe(
      E.flatMap(hashCatalog),
    ),
    unit: yield* sortByJson(catalogs.units).pipe(E.flatMap(hashCatalog)),
  } as const;

  const encodedChecksums = yield* encodeJson(checksums);

  const contents = `// This file is generated. Do not edit manually.

export const CATALOG_CHECKSUMS = ${encodedChecksums} as const;
`;

  yield* fileSystem.makeDirectory(GENERATED_DIRECTORY_PATH, {
    recursive: true,
  });

  yield* fileSystem.writeFileString(OUTPUT_FILE_PATH, contents);
});

const RuntimeLayer = Layer.mergeAll(NodeCrypto.layerDigest, NodeServices.layer);

const runtime = ManagedRuntime.make(RuntimeLayer);

try {
  await runtime.runPromise(generateCatalogChecksums);
} finally {
  await runtime.dispose();
}

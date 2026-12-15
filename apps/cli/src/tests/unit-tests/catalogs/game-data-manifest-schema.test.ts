import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { describe, expect, test } from "vitest";

import { GameDataManifestSchema } from "@frt/cli/catalogs/game-data/game-data-manifest-schema.ts";

const MANIFEST = {
  buildDate: "2026-12-09T00:00:00Z",
  engineVersion: "5.4",
  extractorVersion: "0.3.0",
  schemaVersion: 1,
  steamBuildId: "27319798",
  usmapSha256: null,
};

const decodeManifest = Schema.decodeUnknownResult(GameDataManifestSchema);

describe("GameDataManifestSchema", () => {
  test("decodes a schema version 1 manifest", () => {
    expect(Result.getOrThrow(decodeManifest(MANIFEST))).toEqual(MANIFEST);
  });

  test("rejects an unknown schema version", () => {
    expect(
      Result.isFailure(decodeManifest({ ...MANIFEST, schemaVersion: 2 })),
    ).toBe(true);
  });

  test("rejects a manifest without a steam build id", () => {
    const { steamBuildId: _, ...withoutBuildId } = MANIFEST;

    expect(Result.isFailure(decodeManifest(withoutBuildId))).toBe(true);
  });
});

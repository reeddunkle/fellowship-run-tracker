import * as Option from "effect/Option";
import { describe, expect, test } from "vitest";

import { resolveUnrealText } from "@frt/cli/catalogs/game-data/unreal-text.ts";

const LOCALIZATION = {
  "": { "6A1F": "Namespace-less text" },
  ST_NPCs: { NPC_UM_Outrunner_Name: "Hoofed Outrunner" },
};

describe("resolveUnrealText", () => {
  test("looks up string table text by table id and key", () => {
    expect(
      resolveUnrealText({
        localization: LOCALIZATION,
        text: {
          Key: "NPC_UM_Outrunner_Name",
          SourceString: "Old Outrunner",
          TableId: "ST_NPCs",
        },
      }),
    ).toEqual(Option.some("Hoofed Outrunner"));
  });

  test("looks up text without a namespace under the empty namespace", () => {
    expect(
      resolveUnrealText({
        localization: LOCALIZATION,
        text: { Key: "6A1F" },
      }),
    ).toEqual(Option.some("Namespace-less text"));
  });

  test("falls back to the localized and then the source string", () => {
    expect(
      resolveUnrealText({
        localization: LOCALIZATION,
        text: { Key: "missing", LocalizedString: "Localized", Namespace: "x" },
      }),
    ).toEqual(Option.some("Localized"));
    expect(
      resolveUnrealText({
        localization: LOCALIZATION,
        text: { Key: "missing", LocalizedString: "", SourceString: "Source" },
      }),
    ).toEqual(Option.some("Source"));
  });

  test("returns none when no text is available", () => {
    expect(
      resolveUnrealText({ localization: LOCALIZATION, text: { Key: "x" } }),
    ).toEqual(Option.none());
  });
});

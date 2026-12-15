import * as E from "effect/Effect";
import * as Schema from "effect/Schema";

import { FellowshipDungeonCatalogFileSchema } from "@frt/db/catalogs/dungeon/fellowship-dungeon-catalog-schema.ts";

// [KEEP] Imported rather than read from disk so the catalog is bundled into the
// Electron main build, where this module no longer sits next to the JSON file.
import fellowshipDungeonCatalogJson from "./fellowship-dungeon-catalog.json" with {
  type: "json",
};

export const loadFellowshipDungeonCatalog = E.fn(
  "loadFellowshipDungeonCatalog",
)(function* () {
  const catalog = yield* Schema.decodeEffect(
    FellowshipDungeonCatalogFileSchema,
  )(fellowshipDungeonCatalogJson);

  return catalog.dungeons;
});

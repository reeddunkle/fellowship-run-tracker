import * as E from "effect/Effect";
import * as Schema from "effect/Schema";

import { FellowshipEncounterCatalogFileSchema } from "@frt/db/catalogs/encounter/fellowship-encounter-catalog-schema.ts";

// [KEEP] Imported rather than read from disk so the catalog is bundled into the
// Electron main build, where this module no longer sits next to the JSON file.
import fellowshipEncounterCatalogJson from "./fellowship-encounter-catalog.json" with {
  type: "json",
};

export const loadFellowshipEncounterCatalog = E.fn(
  "loadFellowshipEncounterCatalog",
)(function* () {
  const catalog = yield* Schema.decodeEffect(
    FellowshipEncounterCatalogFileSchema,
  )(fellowshipEncounterCatalogJson);

  return catalog.encounters;
});

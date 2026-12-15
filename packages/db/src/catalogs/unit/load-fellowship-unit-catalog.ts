import * as E from "effect/Effect";
import * as Schema from "effect/Schema";

import { FellowshipUnitCatalogFileSchema } from "@frt/db/catalogs/unit/fellowship-unit-catalog-schema.ts";

// [KEEP] Imported rather than read from disk so the catalog is bundled into the
// Electron main build, where this module no longer sits next to the JSON file.
import fellowshipUnitCatalogJson from "./fellowship-unit-catalog.json" with {
  type: "json",
};

export const loadFellowshipUnitCatalog = E.fn("loadFellowshipUnitCatalog")(
  function* () {
    const catalog = yield* Schema.decodeUnknownEffect(
      FellowshipUnitCatalogFileSchema,
    )(fellowshipUnitCatalogJson);

    return catalog.units;
  },
);

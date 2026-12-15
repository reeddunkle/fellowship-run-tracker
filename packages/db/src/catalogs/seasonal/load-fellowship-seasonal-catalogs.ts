import * as E from "effect/Effect";
import * as Schema from "effect/Schema";

import { FellowshipSeasonalCatalogSchema } from "@frt/db/catalogs/seasonal/fellowship-seasonal-catalog-schema.ts";

import october2026SeasonalCatalogJson from "./2026-10-22.json" with {
  type: "json",
};
import december2026SeasonalCatalogJson from "./2026-12-10.json" with {
  type: "json",
};

const SEASONAL_CATALOGS_JSON = [
  october2026SeasonalCatalogJson,
  december2026SeasonalCatalogJson,
];

export const loadFellowshipSeasonalCatalogs = E.fn(
  "loadFellowshipSeasonalCatalogs",
)(function* () {
  return yield* Schema.decodeUnknownEffect(
    Schema.Array(FellowshipSeasonalCatalogSchema),
  )(SEASONAL_CATALOGS_JSON);
});

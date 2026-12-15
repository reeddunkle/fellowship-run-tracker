import * as Command from "effect/cli/Command";
import * as Flag from "effect/cli/Flag";

import { generateFellowshipCatalogs } from "@frt/cli/catalogs/generate-fellowship-catalogs.ts";
import { APP_CONFIG_DEFAULTS } from "@frt/shared/app-config/app-config-defaults.ts";
import { NonEmptyStringSchema } from "@frt/shared/util/common-schemas.ts";

const DEFAULT_GAME_DATA_DIRECTORY = "external/game-data";

export const generateCatalogsCommand = Command.make(
  "generate-catalogs",
  {
    combatLogDirectory: Flag.String("combat-logs").pipe(
      Flag.withSchema(NonEmptyStringSchema),
      Flag.withDefault(APP_CONFIG_DEFAULTS.FELLOWSHIP_LOG_DIRECTORY),
      Flag.withDescription(
        "Combat logs to cross-check the catalogs against. The check is skipped when it has none.",
      ),
    ),
    gameDataDirectory: Flag.String("game-data").pipe(
      Flag.withSchema(NonEmptyStringSchema),
      Flag.withDefault(DEFAULT_GAME_DATA_DIRECTORY),
      Flag.withDescription(
        "A game-data dump, or a directory of dumps to take the highest build id from.",
      ),
    ),
  },
  ({ combatLogDirectory, gameDataDirectory }) => {
    return generateFellowshipCatalogs({
      combatLogDirectory,
      gameDataDirectory,
    });
  },
).pipe(
  Command.withDescription(
    "Regenerate the bundled unit, dungeon, and encounter catalogs from a game-data dump.",
  ),
);

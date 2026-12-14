import { describe, expect, test } from "vitest";

import { getDungeonIdFromFellowshipLogsEncounterId } from "@frt/api/services/fellowship-logs-gateway/fellowship-logs-gateway-response-helpers.ts";

const WORLD_DATA_ZONE_ENCOUNTERS: ReadonlyArray<
  readonly [
    zone: string,
    encounterId: number,
    dungeonName: string,
    dungeonId: string,
  ]
> = [
  ["Winter Reset", 200023, "Ransack of Drakheim", "23"],
  ["Winter Reset", 200007, "Cithrel's Fall", "7"],
  ["Winter Reset", 200005, "The Heart of Tuzari", "5"],
  ["Winter Reset", 200008, "Wyrmheart", "8"],
  ["Winter Reset", 200012, "Stormwatch", "12"],
  ["Winter Reset", 200015, "Sailor's Abyss", "15"],
  ["Winter Reset", 200006, "Empyrean Sands", "6"],
  ["Winter Reset", 200021, "Urrak Markets", "21"],
  ["Winter Reset", 200011, "Everdawn Grove", "11"],
  ["Winter Reset", 200025, "Godfall Quarry", "25"],
  ["Winter Reset", 200024, "Silken Hollow", "24"],
  ["Winter Reset", 200036, "Crown of the Wild", "36"],
  ["Winter Reset", 200031, "Scryer's Peak", "31"],
  ["Winter Reset", 200030, "Xul, The Blood Monolith", "30"],
  ["Halloween Reset", 150007, "Cithrel's Fall", "7"],
  ["Halloween Reset", 150013, "Wraithtide Vault", "13"],
  ["Halloween Reset", 150006, "Empyrean Sands", "6"],
  ["Halloween Reset", 150025, "Godfall Quarry", "25"],
  ["Halloween Reset", 150024, "Silken Hollow", "24"],
  ["Halloween Reset", 150012, "Stormwatch", "12"],
  ["Halloween Reset", 150021, "Urrak Markets", "21"],
  ["Halloween Reset", 50029, "Ruins of Regath", "29"],
  ["Halloween Reset", 50031, "Scryer's Peak", "31"],
  ["Halloween Reset", 36, "Crown of the Wild", "36"],
  ["Halloween Reset", 50030, "Xul, The Blood Monolith", "30"],
  ["Early Access Season 3", 100007, "Cithrel's Fall", "7"],
  ["Early Access Season 3", 100023, "Ransack of Drakheim", "23"],
  ["Early Access Season 3", 100005, "The Heart of Tuzari", "5"],
  ["Early Access Season 3", 100013, "Wraithtide Vault", "13"],
  ["Early Access Season 3", 100006, "Empyrean Sands", "6"],
  ["Early Access Season 3", 100011, "Everdawn Grove", "11"],
  ["Early Access Season 3", 100025, "Godfall Quarry", "25"],
  ["Early Access Season 3", 100015, "Sailor's Abyss", "15"],
  ["Early Access Season 3", 100024, "Silken Hollow", "24"],
  ["Early Access Season 3", 100012, "Stormwatch", "12"],
  ["Early Access Season 3", 100021, "Urrak Markets", "21"],
  ["Early Access Season 3", 100008, "Wyrmheart", "8"],
  ["Early Access Season 3", 29, "Ruins of Regath", "29"],
  ["Early Access Season 3", 31, "Scryer's Peak", "31"],
  ["Early Access Season 3", 30, "Xul, The Blood Monolith", "30"],
  ["Early Access Season 2", 50007, "Cithrel's Fall", "7"],
  ["Early Access Season 2", 50023, "Ransack of Drakheim", "23"],
  ["Early Access Season 2", 50005, "The Heart of Tuzari", "5"],
  ["Early Access Season 2", 50013, "Wraithtide Vault", "13"],
  ["Early Access Season 2", 50006, "Empyrean Sands", "6"],
  ["Early Access Season 2", 50011, "Everdawn Grove", "11"],
  ["Early Access Season 2", 50025, "Godfall Quarry", "25"],
  ["Early Access Season 2", 50015, "Sailor's Abyss", "15"],
  ["Early Access Season 2", 50024, "Silken Hollow", "24"],
  ["Early Access Season 2", 50012, "Stormwatch", "12"],
  ["Early Access Season 2", 50021, "Urrak Markets", "21"],
  ["Early Access Season 2", 50008, "Wyrmheart", "8"],
  ["Early Access Season 1", 7, "Cithrel's Fall", "7"],
  ["Early Access Season 1", 23, "Ransack of Drakheim", "23"],
  ["Early Access Season 1", 5, "The Heart of Tuzari", "5"],
  ["Early Access Season 1", 13, "Wraithtide Vault", "13"],
  ["Early Access Season 1", 6, "Empyrean Sands", "6"],
  ["Early Access Season 1", 11, "Everdawn Grove", "11"],
  ["Early Access Season 1", 25, "Godfall Quarry", "25"],
  ["Early Access Season 1", 15, "Sailor's Abyss", "15"],
  ["Early Access Season 1", 24, "Silken Hollow", "24"],
  ["Early Access Season 1", 12, "Stormwatch", "12"],
  ["Early Access Season 1", 21, "Urrak Markets", "21"],
  ["Early Access Season 1", 8, "Wyrmheart", "8"],
];

describe("getDungeonIdFromFellowshipLogsEncounterId", () => {
  test.each(WORLD_DATA_ZONE_ENCOUNTERS)(
    "%s %i (%s) is dungeon %s",
    (_zone, encounterId, _dungeonName, dungeonId) => {
      expect(getDungeonIdFromFellowshipLogsEncounterId(encounterId)).toBe(
        dungeonId,
      );
    },
  );
});

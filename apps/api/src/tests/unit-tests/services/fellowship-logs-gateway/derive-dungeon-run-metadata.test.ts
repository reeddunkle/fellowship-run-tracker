import { describe, expect, test } from "vitest";

import { deriveDungeonRunMetadata } from "@frt/api/services/fellowship-logs-gateway/fellowship-logs-gateway-response-helpers.ts";
import { runTest } from "@frt/api/tests/common/run-test.ts";

describe("deriveDungeonRunMetadata", () => {
  test("uses the dungeon ID from the combat log, without the report's prefix", async () => {
    const metadata = await runTest(
      deriveDungeonRunMetadata({
        fightId: 11,
        reportCode: "wFLN9zGBX7mkCRbJ",
        responseData: {
          reportData: {
            report: {
              fights: [
                {
                  difficultyLevel: 32,
                  encounterID: 200_008,
                  endTime: 10_235_954,
                  id: 11,
                  inProgress: false,
                  startTime: 9_584_126,
                },
              ],
              startTime: 1_797_174_812_308,
            },
          },
        },
      }),
    );

    expect(metadata).toEqual({
      dungeonId: "8",
      dungeonLevel: 32,
      endedAtMilliseconds: 1_797_174_812_308 + 10_235_954,
      isInProgress: false,
      startedAtMilliseconds: 1_797_174_812_308 + 9_584_126,
    });
  });
});

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { render } from "vitest-browser-react";

import { type TrackingApiStatus } from "@frt/api-contract/application/fellowship-tracker/tracking-api-schema.ts";
import { ConfigurationIdSchema } from "@frt/shared/configuration/configuration-id-schema.ts";

import { TrackingStartStopButtons } from "@/renderer/components/tracking/tracking-start-stop-buttons.tsx";
import { useSelectedConfigurationId } from "@/renderer/stores/configuration/configuration-provider.tsx";
import { useDungeonRunServerState } from "@/renderer/stores/dungeon-run/dungeon-run-provider.tsx";
import {
  useTrackingActionState,
  useTrackingActions,
  useTrackingServerState,
} from "@/renderer/stores/tracking/tracking-provider.tsx";

vi.mock("@/renderer/stores/configuration/configuration-provider.tsx", () => {
  return { useSelectedConfigurationId: vi.fn() };
});

vi.mock("@/renderer/stores/dungeon-run/dungeon-run-provider.tsx", () => {
  return { useDungeonRunServerState: vi.fn() };
});

vi.mock("@/renderer/stores/tracking/tracking-provider.tsx", () => {
  return {
    useTrackingActionState: vi.fn(),
    useTrackingActions: vi.fn(),
    useTrackingServerState: vi.fn(),
  };
});

const CONFIGURATION_ID = ConfigurationIdSchema.make(
  "0193b5a0-7c3f-7a1e-9b5d-4c8e9f601a2b",
);

function makeActiveStatus(
  status: "Starting" | "Tracking" | "WaitingForLogFile",
): TrackingApiStatus {
  return {
    dungeonId: "dungeon",
    source: { configurationId: CONFIGURATION_ID, type: "Persisted" },
    status,
  };
}

function renderButtons(trackingStatus: TrackingApiStatus) {
  vi.mocked(useTrackingServerState).mockReturnValue({
    eventConnectionState: "CONNECTED",
    trackingStatus,
  });

  return render(<TrackingStartStopButtons />);
}

beforeEach(() => {
  vi.mocked(useSelectedConfigurationId).mockReturnValue(CONFIGURATION_ID);
  vi.mocked(useTrackingActions).mockReturnValue({
    start: vi.fn(),
    stop: vi.fn(),
  });
  vi.mocked(useTrackingActionState).mockReturnValue({
    isPending: false,
    isStarting: false,
    isStopping: false,
    startError: undefined,
    stopError: undefined,
  });
  vi.mocked(useDungeonRunServerState).mockReturnValue({
    isActiveRun: false,
  } as ReturnType<typeof useDungeonRunServerState>);
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("TrackingStartStopButtons", () => {
  test("offers Start and disables Stop while idle", async () => {
    const screen = await renderButtons({ status: "Idle" });

    await expect
      .element(screen.getByRole("button", { name: "Start" }))
      .toBeEnabled();
    await expect
      .element(screen.getByRole("button", { name: "Stop" }))
      .toBeDisabled();
  });

  test.each([
    { label: "Starting…", status: "Starting" },
    { label: "Waiting for log", status: "WaitingForLogFile" },
    { label: "Waiting for run", status: "Tracking" },
  ] as const)(
    "shows a spinner with $label and allows stopping while $status",
    async ({ label, status }) => {
      const screen = await renderButtons(makeActiveStatus(status));

      await expect
        .element(screen.getByRole("button", { name: `Loading ${label}` }))
        .toBeDisabled();
      await expect
        .element(screen.getByRole("button", { name: "Stop" }))
        .toBeEnabled();
    },
  );
});

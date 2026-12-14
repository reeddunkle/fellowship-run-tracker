import { PlayIcon, SquareIcon } from "lucide-react";

import { Button } from "@frt/ui/primitives/button.tsx";
import { Spinner } from "@frt/ui/primitives/spinner.tsx";

import { useSelectedConfigurationId } from "@/renderer/stores/configuration/configuration-provider.tsx";
import { useDungeonRunServerState } from "@/renderer/stores/dungeon-run/dungeon-run-provider.tsx";
import {
  type ActiveTrackingApiStatus,
  isTrackingActive,
} from "@/renderer/stores/tracking/is-tracking-active.ts";
import {
  useTrackingActionState,
  useTrackingActions,
  useTrackingServerState,
} from "@/renderer/stores/tracking/tracking-provider.tsx";

type TrackingStartStopButtonsProps = {
  readonly onStart?: () => void;
};

function getActiveLabel({
  isActiveRun,
  status,
}: {
  readonly isActiveRun: boolean;
  readonly status: ActiveTrackingApiStatus["status"];
}): string {
  if (status === "Starting") {
    return "Starting…";
  }

  if (status === "WaitingForLogFile") {
    return "Waiting for log";
  }

  return isActiveRun ? "Active run" : "Waiting for run";
}

export function TrackingStartStopButtons({
  onStart,
}: TrackingStartStopButtonsProps) {
  const selectedConfigurationId = useSelectedConfigurationId();

  const { start, stop } = useTrackingActions();
  const { isPending } = useTrackingActionState();
  const { trackingStatus } = useTrackingServerState();
  const { isActiveRun } = useDungeonRunServerState();

  const isActive = isTrackingActive(trackingStatus);

  return (
    <>
      <Button
        className="min-w-32"
        disabled={selectedConfigurationId === null || isPending || isActive}
        onClick={() => {
          if (selectedConfigurationId === null) {
            return;
          }

          start(selectedConfigurationId);
          onStart?.();
        }}
        size="xl"
        type="button"
        variant="success"
      >
        {isActive ? (
          <>
            <Spinner className="size-6" />
            {getActiveLabel({ isActiveRun, status: trackingStatus.status })}
          </>
        ) : (
          <>
            <PlayIcon className="fill-current" />
            Start
          </>
        )}
      </Button>
      <Button
        className="min-w-32"
        disabled={!isActive || isPending}
        onClick={stop}
        size="xl"
        type="button"
        variant="destructive"
      >
        <SquareIcon className="fill-current" />
        Stop
      </Button>
    </>
  );
}

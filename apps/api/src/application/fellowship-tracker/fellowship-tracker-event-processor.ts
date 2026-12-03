import * as E from "effect/Effect";
import * as Ref from "effect/Ref";
import * as Stream from "effect/Stream";

import { DungeonRunWebSocketBroadcaster } from "@frt/api/api/websocket/dungeon-run/dungeon-run-websocket-broadcaster-service.ts";
import { publishDungeonRunState } from "@frt/api/api/websocket/dungeon-run/publish-dungeon-run-state.ts";
import { type LocalLogDungeonRunPersistence } from "@frt/api/application/dungeon-run-processing/local-log-dungeon-run-persistence.ts";
import { logDungeonRunProcessingEvent } from "@frt/api/application/dungeon-run-processing/log-dungeon-run-processing-event.ts";
import { type DungeonRunProcessingState } from "@frt/api/services/fellowship/dungeon-runs/dungeon-run-processing-state.ts";
import {
  type ProcessDungeonRunEventStreamResult,
  processDungeonRunEventStream,
} from "@frt/api/services/fellowship/dungeon-runs/process-dungeon-run-event-stream.ts";
import { LiveSplit } from "@frt/api/services/live-split/live-split-service.ts";
import { type FellowshipMilestoneConfiguration } from "@frt/shared/fellowship/configurations/configuration-types.ts";
import { type FellowshipEvent } from "@frt/shared/fellowship/validation/fellowship-event-schema.ts";

type ProcessFellowshipTrackerEventsOptions<Error> = {
  readonly configuration: FellowshipMilestoneConfiguration;
  readonly dungeonRunStateRef: Ref.Ref<DungeonRunProcessingState>;
  readonly events: Stream.Stream<FellowshipEvent, Error>;
  readonly localLogDungeonRunPersistence:
    | LocalLogDungeonRunPersistence
    | undefined;
};

export const makeFellowshipTrackerEventProcessor = E.gen(function* () {
  const dungeonRunWebSocketBroadcaster = yield* DungeonRunWebSocketBroadcaster;
  const liveSplit = yield* LiveSplit;

  const handleProcessedDungeonRunEvent = E.fnUntraced(function* ({
    dungeonRunStateRef,
    localLogDungeonRunPersistence,
    result,
  }: {
    readonly dungeonRunStateRef: Ref.Ref<DungeonRunProcessingState>;
    readonly localLogDungeonRunPersistence:
      | LocalLogDungeonRunPersistence
      | undefined;
    readonly result: ProcessDungeonRunEventStreamResult;
  }) {
    const previousState = yield* Ref.getAndSet(
      dungeonRunStateRef,
      result.state,
    );

    const hasRelevantResult =
      result.observation !== undefined || result.processingEvents.length > 0;

    if (!hasRelevantResult) {
      return;
    }

    const isConfiguredRunChanged =
      result.state.configuredRun !== previousState.configuredRun;

    const persistResultEffect =
      localLogDungeonRunPersistence === undefined
        ? E.void
        : localLogDungeonRunPersistence
            .persist({
              observation: result.observation,
              processingEvents: result.processingEvents,
            })
            .pipe(
              E.catch((error) => {
                return E.logError(
                  "Failed to persist local log dungeon run event result.",
                  {
                    error,
                  },
                );
              }),
            );

    const sendLiveSplitCommandsEffect = E.forEach(
      result.processingEvents,
      (processingEvent) => {
        return liveSplit.handleRunEvent(processingEvent);
      },
      { concurrency: 1, discard: true },
    );

    const logEffects = E.forEach(
      result.processingEvents,
      (processingEvent) => {
        return logDungeonRunProcessingEvent({
          processingEvent,
        });
      },
      { concurrency: 1, discard: true },
    );

    const publishStateEffect = isConfiguredRunChanged
      ? publishDungeonRunState({
          state: result.state,
        }).pipe(
          E.provideService(
            DungeonRunWebSocketBroadcaster,
            dungeonRunWebSocketBroadcaster,
          ),
        )
      : E.void;

    yield* E.all(
      [
        logEffects,
        sendLiveSplitCommandsEffect,
        persistResultEffect,
        publishStateEffect,
      ],
      {
        concurrency: "unbounded",
        discard: true,
      },
    );
  });

  function process<Error>({
    configuration,
    dungeonRunStateRef,
    events,
    localLogDungeonRunPersistence,
  }: ProcessFellowshipTrackerEventsOptions<Error>) {
    return processDungeonRunEventStream({
      configuration,
      events,
    }).pipe(
      Stream.runForEach((result) => {
        return handleProcessedDungeonRunEvent({
          dungeonRunStateRef,
          localLogDungeonRunPersistence,
          result,
        });
      }),
    );
  }

  return {
    process,
  };
});

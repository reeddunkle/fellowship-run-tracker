import type * as Cause from "effect/Cause";
import * as Context from "effect/Context";
import * as Deferred from "effect/Deferred";
import * as E from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Match from "effect/Match";
import * as Option from "effect/Option";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import * as Queue from "effect/Queue";
import * as Result from "effect/Result";

import { NodePlatformLayer } from "@frt/api/layers/node-platform-layer.ts";
import {
  type AppStateValue,
  DEFAULT_APP_STATE,
} from "@frt/shared/app-state/app-state-schema.ts";
import { type ConfigurationId } from "@frt/shared/configuration/configuration-id-schema.ts";
import { type DungeonRunComparisonGroupSchema } from "@frt/shared/dungeon-run/dungeon-run-comparison-group-schema.ts";

import {
  AppStateStoreClosedError,
  type AppStateStoreError,
} from "@/errors/app-state-error.ts";

import { migratePersistedAppState } from "./persistence/app-state-migrations.ts";
import {
  CURRENT_APP_STATE_VERSION,
  PersistedAppStateSchema,
} from "./persistence/app-state-persistence-schema.ts";
import { layerAtomicFileSystem } from "./persistence/atomic-file-system-key-value-store.ts";

const APP_STATE_KEY = "app-state";
const CORRUPT_APP_STATE_BACKUP_KEY = "app-state-corrupt-backup";

export type AppStateStoreShape = {
  readonly getDungeonRunComparisonGroup: E.Effect<
    typeof DungeonRunComparisonGroupSchema.Type,
    AppStateStoreError
  >;

  readonly getDungeonRunTimeColumns: E.Effect<
    AppStateValue["dungeonRun"]["timeColumns"],
    AppStateStoreError
  >;

  readonly getSelectedConfigurationId: E.Effect<
    ConfigurationId | null,
    AppStateStoreError
  >;

  readonly getSidebarOpen: E.Effect<
    AppStateValue["sidebarOpen"],
    AppStateStoreError
  >;

  readonly getTheme: E.Effect<AppStateValue["theme"], AppStateStoreError>;

  readonly setDungeonRunComparisonGroup: (
    comparisonGroup: typeof DungeonRunComparisonGroupSchema.Type,
  ) => E.Effect<void, AppStateStoreError>;

  readonly setDungeonRunTimeColumns: (
    timeColumns: AppStateValue["dungeonRun"]["timeColumns"],
  ) => E.Effect<void, AppStateStoreError>;

  readonly setSelectedConfigurationId: (
    id: ConfigurationId | null,
  ) => E.Effect<void, AppStateStoreError>;

  readonly setSidebarOpen: (
    sidebarOpen: AppStateValue["sidebarOpen"],
  ) => E.Effect<void, AppStateStoreError>;

  readonly setTheme: (
    theme: AppStateValue["theme"],
  ) => E.Effect<void, AppStateStoreError>;
};

type AppStateUpdate =
  | {
      readonly _tag: "SetDungeonRunComparisonGroup";
      readonly comparisonGroup: typeof DungeonRunComparisonGroupSchema.Type;
    }
  | {
      readonly _tag: "SetDungeonRunTimeColumns";
      readonly timeColumns: AppStateValue["dungeonRun"]["timeColumns"];
    }
  | {
      readonly _tag: "SetSelectedConfigurationId";
      readonly selectedConfigurationId: ConfigurationId | null;
    }
  | { readonly _tag: "SetSidebarOpen"; readonly sidebarOpen: boolean }
  | { readonly _tag: "SetTheme"; readonly theme: AppStateValue["theme"] };

type AppStateUpdateRequest = {
  readonly deferred: Deferred.Deferred<void, AppStateStoreError>;
  readonly update: AppStateUpdate;
};

function applyAppStateUpdate(
  state: AppStateValue,
  update: AppStateUpdate,
): AppStateValue {
  return Match.value(update).pipe(
    Match.tagsExhaustive({
      SetDungeonRunComparisonGroup: ({ comparisonGroup }) => ({
        ...state,
        dungeonRun: {
          ...state.dungeonRun,
          comparisonGroup,
        },
      }),
      SetDungeonRunTimeColumns: ({ timeColumns }) => ({
        ...state,
        dungeonRun: {
          ...state.dungeonRun,
          timeColumns,
        },
      }),
      SetSelectedConfigurationId: ({ selectedConfigurationId }) => ({
        ...state,
        selectedConfigurationId,
      }),
      SetSidebarOpen: ({ sidebarOpen }) => ({
        ...state,
        sidebarOpen,
      }),
      SetTheme: ({ theme }) => ({
        ...state,
        theme,
      }),
    }),
  );
}

export const makeAppStateStore = E.gen(function* () {
  const keyValueStore = yield* KeyValueStore.KeyValueStore;

  const appStateSchemaStore = KeyValueStore.toSchemaStore(
    keyValueStore,
    PersistedAppStateSchema,
  );

  const readState = appStateSchemaStore.get(APP_STATE_KEY).pipe(
    E.flatMap(
      Option.match({
        onNone: () => {
          return E.succeed(DEFAULT_APP_STATE);
        },
        onSome: E.fnUntraced(function* (persistedAppState) {
          const currentPersistedAppState =
            migratePersistedAppState(persistedAppState);

          if (currentPersistedAppState.version !== persistedAppState.version) {
            yield* appStateSchemaStore.set(
              APP_STATE_KEY,
              currentPersistedAppState,
            );
          }

          return currentPersistedAppState.state;
        }),
      }),
    ),
    E.catchTag("SchemaError", (error) => {
      return E.gen(function* () {
        const invalidPersistedState = yield* keyValueStore.get(APP_STATE_KEY);

        if (invalidPersistedState !== undefined) {
          yield* keyValueStore.set(
            CORRUPT_APP_STATE_BACKUP_KEY,
            invalidPersistedState,
          );
        }

        yield* E.logWarning(
          "Invalid persisted app state. Backed it up and reset to defaults.",
          {
            backupKey: CORRUPT_APP_STATE_BACKUP_KEY,
            error,
          },
        );

        yield* appStateSchemaStore.set(APP_STATE_KEY, {
          state: DEFAULT_APP_STATE,
          version: CURRENT_APP_STATE_VERSION,
        });

        return DEFAULT_APP_STATE;
      });
    }),
  );

  const getTheme = readState.pipe(
    E.map((state) => {
      return state.theme;
    }),
    E.withSpan("AppStateStore.getTheme"),
  );

  const getSidebarOpen = readState.pipe(
    E.map((state) => {
      return state.sidebarOpen;
    }),
    E.withSpan("AppStateStore.getSidebarOpen"),
  );

  const getSelectedConfigurationId = readState.pipe(
    E.map((state) => {
      return state.selectedConfigurationId;
    }),
    E.withSpan("AppStateStore.getSelectedConfigurationId"),
  );

  const getDungeonRunTimeColumns = readState.pipe(
    E.map((state) => {
      return state.dungeonRun.timeColumns;
    }),
    E.withSpan("AppStateStore.getDungeonRunTimeColumns"),
  );

  const getDungeonRunComparisonGroup = readState.pipe(
    E.map((state) => {
      return state.dungeonRun.comparisonGroup;
    }),
    E.withSpan("AppStateStore.getDungeonRunComparisonGroup"),
  );

  const write = (state: AppStateValue) => {
    return appStateSchemaStore.set(APP_STATE_KEY, {
      state,
      version: CURRENT_APP_STATE_VERSION,
    });
  };

  const queue = yield* Queue.unbounded<AppStateUpdateRequest, Cause.Done>();

  const processRequests = E.fn("AppStateStore.processRequests")(function* (
    requests: ReadonlyArray<AppStateUpdateRequest>,
  ) {
    const result = yield* E.result(
      E.gen(function* () {
        const state = yield* readState;
        const updatedState = requests.reduce((currentState, request) => {
          return applyAppStateUpdate(currentState, request.update);
        }, state);

        yield* write(updatedState);
      }),
    );

    yield* E.forEach(
      requests,
      ({ deferred }) => {
        return Result.match(result, {
          onFailure: (failure) =>
            Deferred.fail(deferred, failure).pipe(E.asVoid),
          onSuccess: () => Deferred.succeed(deferred, undefined).pipe(E.asVoid),
        });
      },
      { concurrency: 1 },
    );
  });

  const processBatch = E.uninterruptibleMask((restore) => {
    return restore(Queue.takeAll(queue)).pipe(E.flatMap(processRequests));
  });

  const processLoop: E.Effect<never, Cause.Done> = E.suspend(() => {
    return processBatch.pipe(E.andThen(processLoop));
  });

  yield* E.addFinalizer(() => {
    return Queue.end(queue).pipe(
      E.andThen(Queue.clear(queue)),
      E.flatMap((requests) => {
        return requests.length === 0 ? E.void : processRequests(requests);
      }),
    );
  });

  yield* processLoop.pipe(E.tapCause(E.logError), E.forkScoped);

  const update = E.fnUntraced(function* (appStateUpdate: AppStateUpdate) {
    const deferred = yield* Deferred.make<void, AppStateStoreError>();

    const wasOffered = yield* Queue.offer(queue, {
      deferred,
      update: appStateUpdate,
    });

    if (!wasOffered) {
      return yield* new AppStateStoreClosedError();
    }

    yield* Deferred.await(deferred);
  });

  const setDungeonRunComparisonGroup: AppStateStoreShape["setDungeonRunComparisonGroup"] =
    E.fn("AppStateStore.setDungeonRunComparisonGroup")(
      function* (comparisonGroup) {
        return yield* update({
          _tag: "SetDungeonRunComparisonGroup",
          comparisonGroup,
        });
      },
    );

  const setDungeonRunTimeColumns: AppStateStoreShape["setDungeonRunTimeColumns"] =
    E.fn("AppStateStore.setDungeonRunTimeColumns")(function* (timeColumns) {
      return yield* update({
        _tag: "SetDungeonRunTimeColumns",
        timeColumns,
      });
    });

  const setSelectedConfigurationId: AppStateStoreShape["setSelectedConfigurationId"] =
    E.fn("AppStateStore.setSelectedConfigurationId")(function* (id) {
      return yield* update({
        _tag: "SetSelectedConfigurationId",
        selectedConfigurationId: id,
      });
    });

  const setSidebarOpen: AppStateStoreShape["setSidebarOpen"] = E.fn(
    "AppStateStore.setSidebarOpen",
  )(function* (sidebarOpen) {
    return yield* update({
      _tag: "SetSidebarOpen",
      sidebarOpen,
    });
  });

  const setTheme: AppStateStoreShape["setTheme"] = E.fn(
    "AppStateStore.setTheme",
  )(function* (theme) {
    return yield* update({
      _tag: "SetTheme",
      theme,
    });
  });

  return {
    getDungeonRunComparisonGroup,
    getDungeonRunTimeColumns,
    getSelectedConfigurationId,
    getSidebarOpen,
    getTheme,
    setDungeonRunComparisonGroup,
    setDungeonRunTimeColumns,
    setSelectedConfigurationId,
    setSidebarOpen,
    setTheme,
  } satisfies AppStateStoreShape;
});

export class AppStateStore extends Context.Service<
  AppStateStore,
  AppStateStoreShape
>()(
  "@frt/electron/services/app-state-store/app-state-store-service/AppStateStore",
) {
  static readonly layerWith = (directoryPath: string) =>
    Layer.effect(this, makeAppStateStore).pipe(
      Layer.provide(layerAtomicFileSystem(directoryPath)),
      Layer.provide(NodePlatformLayer),
    );
}

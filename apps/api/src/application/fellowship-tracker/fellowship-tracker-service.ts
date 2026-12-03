import * as Context from "effect/Context";
import type * as E from "effect/Effect";
import type * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import type * as PlatformError from "effect/PlatformError";
import type * as Schema from "effect/Schema";
import type * as Stream from "effect/Stream";

import { DungeonRunWebSocketBroadcaster } from "@frt/api/api/websocket/dungeon-run/dungeon-run-websocket-broadcaster-service.ts";
import { type DuplicateMilestoneRequirementsError } from "@frt/api/errors/duplicate-milestone-requirements-error.ts";
import {
  type FellowshipTrackerAlreadyRunningError,
  type FellowshipTrackerConfigurationNotFoundError,
} from "@frt/api/errors/fellowship-tracker-error.ts";
import { type FellowshipLiveLogItem } from "@frt/api/services/fellowship/fellowship-live-log.ts";
import { Fellowship } from "@frt/api/services/fellowship/fellowship-service.ts";
import { LiveSplit } from "@frt/api/services/live-split/live-split-service.ts";
import { ConfigurationDAO } from "@frt/db/daos/configuration/configuration-dao.ts";
import { type ConfigurationDAOError } from "@frt/db/errors/configuration-dao-error.ts";
import { DungeonRunStore } from "@frt/db/stores/dungeon-run/dungeon-run-store.ts";
import { type ConfigurationId } from "@frt/shared/configuration/configuration-id-schema.ts";
import { type FellowshipMilestoneConfiguration } from "@frt/shared/fellowship/configurations/configuration-types.ts";
import { type DungeonId } from "@frt/shared/fellowship/validation/fellowship-common.ts";

import { makeFellowshipTracker } from "./make-fellowship-tracker-service.ts";

export type FellowshipTrackerConfigurationSource =
  | {
      readonly _tag: "Persisted";
      readonly configurationId: ConfigurationId;
    }
  | {
      readonly _tag: "External";
    };

export type FellowshipTrackerFailure =
  | { readonly _tag: "Configuration" }
  | { readonly _tag: "FileSystem" }
  | { readonly _tag: "Unexpected" };

export type FellowshipTrackerStatus =
  | {
      readonly _tag: "Idle";
    }
  | {
      readonly _tag: "Starting";
      readonly dungeonId: DungeonId;
      readonly source: FellowshipTrackerConfigurationSource;
    }
  | {
      readonly _tag: "WaitingForLogFile";
      readonly dungeonId: DungeonId;
      readonly source: FellowshipTrackerConfigurationSource;
    }
  | {
      readonly _tag: "Tracking";
      readonly dungeonId: DungeonId;
      readonly source: FellowshipTrackerConfigurationSource;
    }
  | {
      readonly _tag: "Failed";
      readonly dungeonId: DungeonId;
      readonly failure: FellowshipTrackerFailure;
      readonly source: FellowshipTrackerConfigurationSource;
    };

type StartFellowshipTrackerOptions = {
  readonly configurationId: ConfigurationId;
};

type StartFellowshipTrackerConfigurationOptions = {
  readonly configuration: FellowshipMilestoneConfiguration;
};

type ReplayFellowshipTrackerLogOptions = {
  readonly configuration: FellowshipMilestoneConfiguration;
  readonly logFilePath: string;
};

export type FellowshipTrackerStartError =
  | ConfigurationDAOError
  | FellowshipTrackerAlreadyRunningError
  | FellowshipTrackerConfigurationNotFoundError;

type FellowshipTrackingError =
  | DuplicateMilestoneRequirementsError
  | PlatformError.PlatformError
  | Schema.SchemaError;

export type ActiveTracker = {
  readonly dungeonId: DungeonId;
  readonly fiber: Fiber.Fiber<void, FellowshipTrackingError>;
  readonly source: FellowshipTrackerConfigurationSource;
};

export type StartTrackingOptions = {
  readonly configuration: FellowshipMilestoneConfiguration;
  readonly liveLog: Stream.Stream<
    FellowshipLiveLogItem,
    PlatformError.PlatformError
  >;
  readonly source: FellowshipTrackerConfigurationSource;
};

export type FellowshipTrackerShape = {
  readonly replayLog: (
    options: ReplayFellowshipTrackerLogOptions,
  ) => E.Effect<
    void,
    FellowshipTrackerAlreadyRunningError | FellowshipTrackingError
  >;

  readonly start: (
    options: StartFellowshipTrackerOptions,
  ) => E.Effect<void, FellowshipTrackerStartError>;

  readonly startConfiguration: (
    options: StartFellowshipTrackerConfigurationOptions,
  ) => E.Effect<void, FellowshipTrackerAlreadyRunningError>;

  readonly status: E.Effect<FellowshipTrackerStatus>;

  readonly statusChanges: Stream.Stream<FellowshipTrackerStatus>;

  readonly stop: () => E.Effect<void>;
};

export class FellowshipTracker extends Context.Service<
  FellowshipTracker,
  FellowshipTrackerShape
>()(
  "@frt/api/application/fellowship-tracker/fellowship-tracker-service/FellowshipTracker",
) {
  static readonly layerNoDeps = Layer.effect(this, makeFellowshipTracker);

  static readonly layer = this.layerNoDeps.pipe(
    Layer.provide(ConfigurationDAO.layer),
    Layer.provide(DungeonRunStore.layer),
    Layer.provide(DungeonRunWebSocketBroadcaster.layer),
    Layer.provide(Fellowship.layer),
    Layer.provide(LiveSplit.layer),
  );
}

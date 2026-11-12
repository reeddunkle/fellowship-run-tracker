import * as Schema from "effect/Schema";

import { ConfigurationIdSchema } from "@frt/shared/configuration/configuration-id-schema.ts";

export class TrackingApiAlreadyRunningError extends Schema.TaggedError<
  TrackingApiAlreadyRunningError,
  { readonly brand: unique symbol }
>()("TrackingApiAlreadyRunningError", {}, { httpApiStatus: 409 }) {
  override get message() {
    return "Tracking is already running.";
  }
}

export class TrackingApiConfigurationNotFoundError extends Schema.TaggedError<
  TrackingApiConfigurationNotFoundError,
  { readonly brand: unique symbol }
>()(
  "TrackingApiConfigurationNotFoundError",
  {
    configurationId: ConfigurationIdSchema,
  },
  { httpApiStatus: 404 },
) {
  override get message() {
    return "The selected configuration could not be found.";
  }
}

export class TrackingApiStartError extends Schema.TaggedError<
  TrackingApiStartError,
  { readonly brand: unique symbol }
>()("TrackingApiStartError", {}, { httpApiStatus: 500 }) {
  override get message() {
    return "Tracking could not be started.";
  }
}

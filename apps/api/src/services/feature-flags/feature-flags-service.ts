import * as Context from "effect/Context";
import * as Layer from "effect/Layer";

import {
  FEATURE_FLAGS,
  type FeatureFlagValues,
} from "@frt/shared/feature-flags/feature-flags.ts";

export class FeatureFlags extends Context.Service<
  FeatureFlags,
  FeatureFlagValues
>()("@frt/api/services/feature-flags/feature-flags-service/FeatureFlags") {
  static readonly layer = Layer.succeed(this)(FEATURE_FLAGS);

  static readonly layerWith = (overrides: Partial<FeatureFlagValues>) => {
    return Layer.succeed(this)({ ...FEATURE_FLAGS, ...overrides });
  };
}

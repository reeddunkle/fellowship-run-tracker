# Effect upgrade

## Implementation status

Complete.

| Slice | Scope | Status |
| --- | --- | --- |
| 1.1 Version bump | Effect packages and tsgo | Complete |
| 1.2 New tsgo rules | Configure every tsgo 0.74.4 rule and fix the violations | Complete |

## 1.1 Version bump

The `effect` catalog in `pnpm-workspace.yaml` names these versions:

| Package | From | To |
| --- | --- | --- |
| `effect` | 4.1.4 | 4.2.0 |
| `@effect/platform-node` | 4.1.4 | 4.2.0 |
| `@effect/platform-node-shared` | 4.1.4 | 4.2.0 |
| `@effect/sql-sqlite-node` | 4.1.4 | 4.2.0 |
| `@effect/tsgo` | 0.68.1 | 0.74.4 |
| `@effect/tsgo-win32-x64` | 0.68.1 | 0.74.4 |

`minimumReleaseAgeExclude` lists the same exact 4.2.0 versions, following the 4.1.4 upgrade. It also lists `undici@8.14.0` and `ws@8.23.1`, which `@effect/platform-node` 4.2.0 and `@effect/platform-node-shared` 4.2.0 require. Both were published November 27, 2026, inside the 7-day window. The next Effect upgrade removes the `undici` and `ws` entries, whether or not it changes those packages.

No source changes were needed. On December 3, 2026, `pnpm check` passed and `pnpm test:browser` passed 66 tests in 15 files.

## 1.2 New tsgo rules

No rule in `tsconfig.effect.base.json` was renamed or removed in tsgo 0.74.4. The config doesn't list 58 of the rules tsgo knows, and it can't tell which of them are new since 0.68.1. They're adopted in the base `diagnosticSeverity` block like this, so that every rule tsgo knows is listed, and a rule a future upgrade adds stands out because it isn't listed:

- The 13 rules that default to `error`, the 17 that default to `suggestion`, and the 1 that defaults to `warning` are listed at `error`. None of them reported a violation on December 3, 2026.
- The 27 rules that default to `off` are listed at `error`, with these exceptions:
  - `preferSchemaOverJson` is not listed. It's deprecated in favor of `globalJson` and `globalJsonInEffect`, which the config already sets.
  - `preferBarrelImport` is not listed. It reports nothing without `barrelImportPackages`.
  - These are listed as `"off"`:
    - `unnecessaryArrowBlock`, because the codebase writes arrow functions with block bodies.
    - `newSchemaClass` and `preferNamespaceImport`, because they conflict with the project's Effect conventions, such as `new HttpApiError.InternalServerError()` and `import { pipe } from "effect/Function"`.
    - `apiStabilityLeak`, because `@frt/api-contract` exposes unstable `effect/http-api` types on purpose.
    - `preferEffectArray`, `preferEffectString`, and `preferEffectRecord`.
    - `preferSchemaTaggedError`, until [migrate-to-schema-tagged-error.md](../../tasks/migrate-to-schema-tagged-error.md) lands.

[review-tsgo-rules.md](../../tasks/review-tsgo-rules.md) reconsiders the rules that are off.

On December 3, 2026, turning on the rules that stay on reported about 310 violations, all of which get fixed in this slice:

| Rule | Violations |
| --- | --- |
| `yieldInCallArgument` | 165 |
| `missingConcurrencyOption` | 55 |
| `anyUnknownInErrorContext` | 53 |
| `sqlTaggedRowTypeToSqlSchema` | 17 |
| `provideMergeAllToArray` | 10 |
| `mapMapErrorToMapBoth` | 2 |
| `nestedEffectGenYield`, `forLoopPushToForEach`, `effectTryWithoutCatch` | 1 each |

For `missingConcurrencyOption`, choose each concurrency deliberately. Use `{ concurrency: 1 }` only where ordering or dependencies require sequential execution.

Every `missingConcurrencyOption` site got `{ concurrency: 1 }`. Most are ordered or share a resource, such as SQLite writes, file appends, or the Fellowship Logs API. The rest gain nothing from running concurrently, so their behavior is unchanged. Two changes go beyond lint cleanup:

- `reclaimFreePages` now decodes its row with `SqlSchema`, so a malformed `freelistCount` dies instead of passing through unchecked.
- `StartTrackingOptions.liveLog` now fails with `PlatformError` instead of `unknown`. The tracker fiber and `replayLog` now fail with a `FellowshipTrackingError` union.

On December 3, 2026, `pnpm check` passed and `pnpm test:browser` passed 66 tests in 15 files.

## Scope

- Upgrade only the Effect family. React, TanStack, and other packages stay at their current versions because step 8 removes them.
- Fix every type error, Effect language service diagnostic, and test failure the upgrade causes, in this step.
- Write no UI code in this step. Step 2 adds the `effect/ui*` entries to `allowedUnstableApis` and installs `@effect/vitest`.

## Relevant code

- `pnpm-workspace.yaml`
- `pnpm-lock.yaml`
- `tsconfig.effect.base.json`

## Complete when

- `pnpm install` succeeds with exact Effect versions.
- `tsconfig.effect.base.json` lists every tsgo 0.74.4 rule as described in slice 1.2, except `preferSchemaOverJson` and `preferBarrelImport`.
- `pnpm check` passes.
- `pnpm test:browser` passes in `apps/electron`.

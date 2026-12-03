# Effect upgrade

## Implementation status

Complete. The `effect` catalog in `pnpm-workspace.yaml` names these versions:

| Package | From | To |
| --- | --- | --- |
| `effect` | 4.1.4 | 4.2.0 |
| `@effect/platform-node` | 4.1.4 | 4.2.0 |
| `@effect/platform-node-shared` | 4.1.4 | 4.2.0 |
| `@effect/sql-sqlite-node` | 4.1.4 | 4.2.0 |
| `@effect/tsgo` | 0.68.1 | 0.74.4 |
| `@effect/tsgo-win32-x64` | 0.68.1 | 0.74.4 |

`minimumReleaseAgeExclude` names the same exact 4.2.0 versions, following the 4.1.4 upgrade. It also names `undici@8.14.0` and `ws@8.23.1`, which `@effect/platform-node` 4.2.0 and `@effect/platform-node-shared` 4.2.0 require. Both were published November 27, 2026, inside the 7-day window.

No source changes were needed. On December 3, 2026, `pnpm check` passed and `pnpm test:browser` passed 66 tests in 15 files.

## Scope

- Upgrade only the Effect family. React, TanStack, and other packages stay at their current versions because step 8 removes them.
- Fix every type error, Effect language service diagnostic, and test failure the upgrade causes, in this step.
- Update `tsconfig.effect.base.json` if tsgo 0.74 renames, adds, or removes diagnostics.
- Write no UI code in this step.

## Relevant code

- `pnpm-workspace.yaml`
- `tsconfig.effect.base.json`
- `tools/dev-scripts/src/generate-catalog-checksums.ts`

## Complete when

- `pnpm install` succeeds with exact Effect versions.
- `pnpm check` passes.
- `pnpm test:browser` passes in `apps/electron`.

# Review the tsgo rules that are off

Source: step 1 of the [Effect UI plan](../plans/effect-ui/01-effect-upgrade.md), which configured every tsgo 0.74.4 rule and turned some off.

## Problem

`tsconfig.effect.base.json` turns off rules that might be worth adopting. Step 1 of the Effect UI plan turned these off because they conflicted with conventions or were too large to adopt during the upgrade. The counts are from December 3, 2026:

| Rule | Violations | Why it is off |
| --- | --- | --- |
| `preferEffectArray` | 423 | Large; the rule warns of semantic differences from native methods |
| `preferEffectString` | 142 | Same as `preferEffectArray` |
| `preferEffectRecord` | 52 | Same as `preferEffectArray` |
| `apiStabilityLeak` | 825 | `@frt/api-contract` exposes unstable `effect/http-api` types on purpose |
| `newSchemaClass` | 70 | The project's convention is `new HttpApiError.InternalServerError()` rather than `.make(...)` |
| `unnecessaryArrowBlock` | 1402 | The codebase writes arrow functions with block bodies |
| `preferNamespaceImport` | 34 | The project's convention is `import { pipe } from "effect/Function"` |

`preferSchemaTaggedError` is off too, but [migrate-to-schema-tagged-error.md](migrate-to-schema-tagged-error.md) handles it.

## Direction

Review `preferEffectArray`, `preferEffectString`, `preferEffectRecord`, `apiStabilityLeak`, and `newSchemaClass` first. For each rule, decide whether to adopt it, adopt it with an override for some paths, or keep it off. Then review the other rules that are off in the same way. If a rule changes a convention, update the matching skill or convention doc too.

## Open questions

- Should the `preferEffect*` rules apply everywhere, or only inside Effect code?
- Can `apiStabilityLeak` be scoped to leave out `packages/api-contract`, or should the contract stop exposing unstable types?
- Is `.make(...)` a better convention than `new` for Schema classes?

## Done when

- Each rule that is off is either turned on, with its violations fixed, or kept off for a recorded reason.

## Relevant code

- `tsconfig.effect.base.json`
- `node_modules/@effect/tsgo/schema.json`, which describes every rule and its default

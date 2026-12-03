# Effect UI

## Outcome

The Electron renderer is written entirely in Effect UI (`effect/ui`, `effect/ui/kit`, `effect/ui/html`), which ships in `effect` 4.2.0. React, React DOM, TanStack Router, Query, Form and Table, zustand, Base UI, `lucide-react`, `vitest-browser-react`, `@shadcn/lint`, and the router code generator are gone.

| Concern | Today | After |
| --- | --- | --- |
| Views | React components in `apps/electron/src/renderer` and `packages/ui` | Effect UI components with Schema models and messages, pure `init`, `update`, and `view` |
| Routing | TanStack Router, file-based, hash history | One flat `Route.union` on `BrowserRouter.layerHash` |
| Server state | TanStack Query over `browserRuntime.runPromise` | `Query.Service` and `Command.Service` over `AppApiClient` |
| WebSocket state | Four `useSyncExternalStore` event stores | One shared `Query.StreamService` factory |
| Reference data | zustand fellowship-data store | A long-lived `Query.Service` plus pure lookups |
| Forms | TanStack Form | `Validation` with kit `Form`, `Field`, and `Fieldset` |
| Tables | TanStack Table | `h.table`, with sort and column state in the model |
| Components | shadcn on Base UI in `@frt/ui` | Styled components over `effect/ui/kit` in `@frt/ui` |
| Icons | `lucide-react` | `lucide` icon data rendered through an `h.svg` helper |
| Services | One `browserRuntime` `ManagedRuntime` | Platform Layers at the mount; app Layers provided at the root component |
| UI tests | Vitest browser mode with `vitest-browser-react` | Story, Scene, and Play tests in Node with `@effect/vitest` |

## Product invariants

- Users see the same pages, copy, behavior, and visual design. This is a framework migration, not a redesign.
- Rendering stays client-only, matching today's architecture. Server rendering and prerendering are follow-ups.
- `apps/api`, `packages/api-contract`, `packages/shared`, and `packages/db` don't change except where the Effect upgrade requires it.
- The persistence of UI state through the main-process AppState IPC stays as it is.
- Secrets and tokens never enter renderer models, messages, DevTools traces, or logs. Secret field values use `Schema.Redacted`.
- Plan 06 of [fellowship-logs-pkce](../fellowship-logs-pkce/README.md) defines the Fellowship Logs page's behavior, and this migration must keep all of it.

## Execution order

1. [Effect upgrade](01-effect-upgrade.md). Lands before any UI work.
2. [Scaffolding](02-scaffolding.md). From here until step 5 ends, the renderer on this branch does not run.
3. [UI components](03-ui-components.md).
4. [Data layer](04-data-layer.md).
5. [Routes](05-routes.md): Settings, History, Dashboard, then Fellowship Logs.
6. [Detached window](06-detached-window.md).
7. [Verification](07-verification.md). Runs before React is removed.
8. [React removal](08-react-removal.md).

The work is a big-bang rewrite on the `effect-ui` branch. The React renderer is not kept running alongside the new one, and the two are never mounted in the same document.

## Implementation progress

| Step | Status | Next action |
| --- | --- | --- |
| 1. Effect upgrade | In progress | `effect` 4.2.0 and `@effect/tsgo` 0.74.4 are installed. Next is slice 1.2: configure the new tsgo rules and fix their violations. |
| 2. Scaffolding | Not started | Waits for step 1. Start with slice 2.1. |
| 3. UI components | Not started | Waits for step 2. |
| 4. Data layer | Not started | Waits for step 2. |
| 5. Routes | Not started | Waits for steps 3 and 4. |
| 6. Detached window | Not started | The child-window experiment runs in step 2. |
| 7. Verification | Not started | Waits for steps 5 and 6. |
| 8. React removal | Not started | Waits for step 7. |

## Task docs absorbed by this plan

Each of these tasks becomes acceptance criteria for a step. Delete the task file when that step lands, following [the tasks convention](../../tasks/README.md).

| Task | Absorbed by |
| --- | --- |
| [renderer-api-client-seam.md](../../tasks/renderer-api-client-seam.md) | [04-data-layer.md](04-data-layer.md) |
| [simplify-renderer-action-providers.md](../../tasks/simplify-renderer-action-providers.md) | [04-data-layer.md](04-data-layer.md) |
| [move-settings-to-react-query.md](../../tasks/move-settings-to-react-query.md) | [05-routes.md](05-routes.md), slice 5.1 |
| [clean-up-detached-window.md](../../tasks/clean-up-detached-window.md) | [06-detached-window.md](06-detached-window.md) |

[app-state-key-schema-table.md](../../tasks/app-state-key-schema-table.md) stays a separate task. Step 4 rewrites its renderer section to describe Effect UI queries and commands instead of React Query. The tasks index's Dependencies section, which refers to react-query, is rewritten in the same step.

## Delivery boundaries

- `effect` and its `@effect/*` packages are pinned to exact versions. Effect UI modules are marked unstable and may change in minor releases, so every Effect upgrade is a deliberate step.
- Approved new packages: `lucide` (step 3), and `@effect/ui-devtools` and `@effect/vitest` (step 2). Any other package needs a separate provenance review and approval.
- Tailwind v4, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`, and `date-fns` stay.
- The Node integration tests that run the renderer API clients against a real test API server stay. They change only where the clients change.
- Each route's React UI tests are deleted and replaced by Effect UI tests in the slice that migrates the route. A slice is not complete until its tests pass.

## Follow-ups after this plan

- Evaluate server rendering, prerendering, and `HtmlServerVite` where they help an Electron app.
- Evaluate sharing one query cache between the main and detached windows.

## Plan completion

The plan is complete when step 8's Complete when list passes and `pnpm check` passes with no React packages left in the workspace.

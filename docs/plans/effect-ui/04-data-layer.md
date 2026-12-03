# Data layer

## Implementation status

Not started.

| Slice | Scope | Status |
| --- | --- | --- |
| 4.1 Queries and commands | One module per API domain, calling `AppApiClient` directly | Not started |
| 4.2 Event streams | One shared WebSocket `Query.StreamService` factory | Not started |
| 4.3 Reference data | Replace the zustand fellowship-data store | Not started |
| 4.4 App state | AppState queries and commands over the IPC Layer | Not started |
| 4.5 Task docs | Delete the absorbed task files and rewrite the remaining references | Not started |

## 4.1 Queries and commands

- Each API domain under `apps/electron/src/renderer/api/<domain>/` gets one module that declares its `Query.Service` and `Command.Service` classes. Their Layers call `AppApiClient` directly.
- Delete the 12 `*-client.ts` modules that only forward to `AppApiClient`, and the `*-queries.ts`, `*-mutations.ts`, and `*-invalidation.ts` modules.
- Declare invalidation on each command with `invalidates`, and use `optimistic` or `writes` where the React code updates the cache by hand.
- Use `refetchInterval` for polling. The Fellowship Logs connection status polls every second only while an authorization is pending.
- Map API errors to typed command failures. Rendered errors must not contain secrets, tokens, verifiers, or callback URLs.

Command pattern for actions, replacing `useActionState` and the action providers:

- The owning component's update runs `$.run(SomeCommand.make(args))`.
- Its success and failure messages update the owning component's model, which holds the error to show.
- Views read pending state with `h.isRunning(SomeCommand)`.
- Story tests drive `update` and resolve the command without a component tree.

This settles [renderer-api-client-seam.md](../../tasks/renderer-api-client-seam.md) and [simplify-renderer-action-providers.md](../../tasks/simplify-renderer-action-providers.md).

## 4.2 Event streams

The tracking, live-split, dungeon-run, and background-job stores are four copies of one pattern. Replace `make-api-event-store.ts`, the per-domain stores, and their providers with one factory that builds a `Query.StreamService` from a WebSocket route and its message schema, on top of `make-api-event-stream.ts`. Components that watch the same stream share one socket.

The LiveSplit stream runs only while LiveSplit is enabled in settings. The server-side disconnect in [disconnect-livesplit-when-disabled.md](../../tasks/disconnect-livesplit-when-disabled.md) remains a separate task.

Replace `stores/clock` with a `Subscription` over a `Stream.tick`, so tests can drive it with `TestClock`.

## 4.3 Reference data

Replace `stores/fellowship-data/fellowship-data-store.tsx` with a `Query.Service` for abilities, dungeons, encounters, and units with a long `staleTime`. Move the derived lookups, such as `createRequirementTargetsByEventType`, into pure functions over the query result.

## 4.4 App state

Keep `BrowserAppStateLayer` and the IPC tagged union. Expose each AppState key the renderer reads as a query and each write as a command, so theme, sidebar state, selected configuration, and time columns follow the same pattern as API data.

## 4.5 Task docs

- Delete `renderer-api-client-seam.md` and `simplify-renderer-action-providers.md`.
- Rewrite the renderer section of `app-state-key-schema-table.md` for Effect UI queries and commands.
- Rewrite the Dependencies section of `docs/tasks/README.md` and remove the deleted tasks from its priority list.

## Tests

- Keep the Node integration tests in `apps/electron/src/tests/browser/integration`, and point them at the new query and command Layers where they called the deleted client modules.
- Add Story tests for the command pattern, including failure and pending states.
- Replace the event-store browser tests with tests of the stream factory, using a test socket Layer.

## Relevant code

- `apps/electron/src/renderer/api`
- `apps/electron/src/renderer/query/query-client.ts`
- `apps/electron/src/renderer/services/app-api-client/app-api-client.ts`
- `apps/electron/src/renderer/services/app-state/browser-app-state-layer.ts`
- `apps/electron/src/renderer/stores`
- `apps/electron/src/renderer/runtimes`
- `apps/electron/src/tests/browser/ui/*-event-store.test.tsx`
- `apps/electron/src/tests/browser/app-state-queries.test.tsx`
- `apps/electron/src/tests/browser/app-state-mutations.test.tsx`

## Complete when

- No renderer module imports TanStack Query or zustand, or calls `runPromise` on a runtime.
- One stream factory backs every WebSocket stream.
- The absorbed task files are deleted and the tasks index is updated.

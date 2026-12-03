# Routes

## Implementation status

Not started.

| Slice | Scope | Status |
| --- | --- | --- |
| 5.0 Root | Root layout, navigation, contract-version gate, theme | Not started |
| 5.1 Settings | Settings editor | Not started |
| 5.2 History | History page and comparison table | Not started |
| 5.3 Dashboard | Dashboard, tracking, dungeon run, LiveSplit, configuration editor | Not started |
| 5.4 Fellowship Logs | Connection, Points, imports, waiting jobs | Not started |

Each slice deletes the React components and React UI tests it replaces and adds Effect UI tests: Story tests for update logic and Scene or Play tests for views. A slice is complete only when its tests pass.

## 5.0 Root

- The root component's view renders the layout and sidebar, then `AppRoute.match(model.route, ...)`, with each page keyed by `AppRoute.printPath(route)`.
- `Router.subscription` keeps `model.route` current. Navigation links use `AppRoute.X.href()`.
- The root loader in `__root.tsx` becomes root component queries: the API contract version check, configurations, settings, and the catalog. The root view shows a loading or error gate until they succeed. A contract mismatch shows the same message it does today.
- Theme reads `prefers-color-scheme` through `HtmlSubscription.onMediaQuery`, combines it with the saved theme from AppState, and sets the theme class on `<html>` through `HtmlHead`. This replaces `theme-provider.tsx`.

## 5.1 Settings

- Settings loads through a query and saves through a command in the settings component's update. This replaces the root loader, `useActionState`, `useOptimistic`, and `router.invalidate`.
- Build the editor from shared `@frt/ui` field components with `Validation` and kit `Form` and `Field`. Secret values use `Schema.Redacted`.
- Test the client secret field and the save failure path.

This settles [move-settings-to-react-query.md](../../tasks/move-settings-to-react-query.md). Delete it when the slice lands.

## 5.2 History

- Replace TanStack Table in `history-comparison-table.tsx` with styled `h.table` parts. Sort order and column visibility live in the model, and visibility is saved through AppState as it is today.
- Port the `history-page-content` browser test.

## 5.3 Dashboard

- Port the dashboard, tracking controls, dungeon run, and LiveSplit views onto the step 4 streams.
- Replace TanStack Table in `dungeon-run-table.tsx` the same way as 5.2. Time column choices stay in AppState.
- The configuration editor uses field arrays: milestones, and requirements within each milestone. Each milestone row and each requirement row becomes a keyed child component with its own `Validation` state. The parent model holds the ordered row ids and row data. Children report changes and removal as events. Submit validates every row before saving.
- Port the dungeon-run provider tests.

## 5.4 Fellowship Logs

Plan 06 of [fellowship-logs-pkce](../fellowship-logs-pkce/06-fellowship-logs-ui.md) is the definition of done. In particular:

- The Connection card's three profiles, copy, and disclosure, with no username or password fields.
- Connection status polls every second only while a sign-in is pending.
- Pending sign-in shows expiry, Cancel, the copyable sign-in link, and the callback paste field.
- An outcome appears only for a sign-in started in this view.
- Replacement and local-encryption confirmations happen in place. Disconnect and Continue with current connection use a labelled `AlertDialog` that returns focus to its trigger.
- Every connection command sends the generation of the connection shown.
- Lookups and imports are gated on a usable connection and on the pools that matter for the active profile.
- `CLIENT_REVOKED` and the other blocked statuses show the messages from `get-connection-blocked-message.ts`.
- The Points card and waiting-job reasons match slice 6.2.

Port `fellowship-logs-connection-section.test.tsx`, `fellowship-logs-suspense.test.tsx`, and `resume-import-with-current-connection.test.tsx`, keeping each case they cover.

## Relevant code

- `apps/electron/src/renderer/router`
- `apps/electron/src/renderer/components`
- `apps/electron/src/renderer/components/providers/theme-provider.tsx`
- `apps/electron/src/renderer/components/form`
- `apps/electron/src/renderer/components/configuration/configuration-editor-form-fields.tsx`
- `apps/electron/src/renderer/components/configuration/milestone/milestone-editor.tsx`
- `apps/electron/src/renderer/components/fellowship-logs`
- `apps/electron/src/tests/browser/ui`

## Complete when

- Every page works in the Electron app as it does on `main`.
- No route or component imports React or a TanStack package.
- Every React UI test has an Effect UI replacement covering the same cases.

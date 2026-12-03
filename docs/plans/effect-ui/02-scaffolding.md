# Scaffolding

## Implementation status

Not started.

| Slice | Scope | Status |
| --- | --- | --- |
| 2.1 Build and mount | Vite and tsconfig for a non-JSX renderer, the root component, the mount, and the app Layers | Not started |
| 2.2 DevTools | `@effect/ui-devtools` in development builds | Not started |
| 2.3 Child-window experiment | Prove kit popups work in a second document | Not started |

## 2.1 Build and mount

- Remove `@vitejs/plugin-react` and the TanStack Router plugin from `apps/electron/vite.config.ts`. Keep `@tailwindcss/vite`, the `@` alias, the renderer root, and the production CSP injection.
- Remove `"jsx": "react-jsx"` from `apps/electron/src/renderer/tsconfig.json`. `strict` and `exactOptionalPropertyTypes` are already on.
- Mount the root component from `main.tsx` with `BrowserHost.mount(App, Router.props(AppRoute), element)`, then `Layer.launch` and `Effect.runFork`.
- Provide platform Layers at the mount: `BrowserRouter.layerHash({ routes: AppRoute, warnOnUnload: false })`, `FetchHttpClient.layer`, `Socket.layerWebSocketConstructorGlobal`, and the logger.
- Provide app Layers at the root component with `Component.provide`: `BrowserAppStateLayer`, `AppApiClient`, and `FellowshipCatalogData`. Give each fallible Layer an `onFailure` view.
- Delete `browserRuntime` and the manual `runFork` and `.start()` calls in `main.tsx`. Step 4 replaces the event stores they start.
- Add the `AppRoute` union with Dashboard, History, Fellowship Logs, Settings, and NotFound. Each page renders a placeholder until step 5.
- Add each `effect/ui*` module to `allowedUnstableApis` in `tsconfig.effect.base.json` when the renderer first imports it. Add only modules the renderer imports.
- Add `@effect/vitest` 4.2.0 to the `effect` catalog at an exact version, together with the first Effect UI test.

## 2.2 DevTools

Add `@effect/ui-devtools` 4.2.0 to the `effect` catalog at an exact version, and register `DevToolsVite.plugin` in the renderer Vite config for development only. The inspector, time travel, workbench, and MCP server must not ship in production builds.

`@effect/vitest` 4.2.0 and `@effect/ui-devtools` 4.2.0 were published December 2, 2026. If either is installed before December 9, 2026, add its exact version to `minimumReleaseAgeExclude`. After that date, neither needs an entry.

## 2.3 Child-window experiment

Some kit code reads the global `document` instead of the node's owner document, for example parts of `Dialog` and the Drawer keyboard handling. Before step 6 depends on it:

- Open a child window the way `detached-window.tsx` does, and mount a small component into it with `BrowserHost.mount(..., { head: false })`.
- Open and dismiss a kit `Dialog`, `Menu`, `Popover`, and `Tooltip` in the child window, with keyboard and pointer.
- Record the result here. If a popup fails, record which one and choose between avoiding it in the detached view and reporting it upstream.

## Relevant code

- `pnpm-workspace.yaml`
- `tsconfig.effect.base.json`
- `apps/electron/vite.config.ts`
- `apps/electron/src/renderer/main.tsx`
- `apps/electron/src/renderer/index.html`
- `apps/electron/src/renderer/tsconfig.json`
- `apps/electron/src/renderer/runtimes/browser-runtime.ts`
- `apps/electron/src/renderer/router/router.ts`
- `apps/electron/src/renderer/router/router-context.ts`
- `apps/electron/src/renderer/components/detached-window/detached-window.tsx`

## Complete when

- `pnpm dev` opens a window that renders the root component and switches between the placeholder pages through hash URLs.
- The DevTools overlay works in development and is absent from a production build.
- The child-window experiment's result is recorded.

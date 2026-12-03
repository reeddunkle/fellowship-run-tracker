# Detached window

## Implementation status

Not started. Depends on the child-window experiment in [02-scaffolding.md](02-scaffolding.md), slice 2.3.

## Design

- Open the child window from a command, the way `detached-window.tsx` opens it today.
- Mount the detached view into the child window's document with `BrowserHost.mount(..., { head: false })`. It gets its own `Router.memory`, or no router if the view has a single screen.
- Build both mounts from one Layer graph, for example `Layer.mergeAll(mainMount, childMount).pipe(Layer.provide(AppLayers))`, so they share service instances.
- Each mount owns its own query cache. The detached view gets live data from the shared WebSocket streams of step 4.
- Split the DOM helpers that copy styles into the child document and measure it into a module with no UI code, with browser-mode tests. Resizing runs as a `Subscription` and calls `resizeWindowToContent` over the preload bridge.
- Share the `detachedWindow=true` flag through one constant that both the renderer and the main process import.
- DevTools and hot reload don't attach to the child window. Debug its state through the main window's services.

This settles [clean-up-detached-window.md](../../tasks/clean-up-detached-window.md). Delete it when this step lands.

## Relevant code

- `apps/electron/src/renderer/components/detached-window/detached-window.tsx`
- `apps/electron/src/renderer/components/detached-window/detached-window-provider.tsx`
- `apps/electron/src/renderer/components/dashboard/dashboard-page.tsx`
- `apps/electron/src/renderer/components/dashboard/tracking-controls.tsx`
- `apps/electron/src/renderer/components/dungeon-run/dungeon-run.tsx`
- `apps/electron/src/renderer/components/dungeon-run/dungeon-run-dropdown-menu.tsx`
- `apps/electron/src/preload.ts`

## Complete when

- The dungeon run detaches into its own window, stays live, resizes to its content, and closes cleanly with the main window.
- The kit popups it uses work in the child window.
- The flag constant is shared, and the DOM helpers have tests.

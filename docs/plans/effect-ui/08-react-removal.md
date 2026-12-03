# React removal

## Implementation status

Not started. Runs after step 7.

## Scope

Remove these packages from every `package.json` and from the `pnpm-workspace.yaml` catalogs:

- `react`, `react-dom`, `@types/react`, `@types/react-dom`
- `@tanstack/react-router`, `@tanstack/router-plugin`, `@tanstack/react-query`, `@tanstack/react-form`, `@tanstack/react-table`
- `zustand`
- `@base-ui/react`, `shadcn`, `lucide-react`
- `@vitejs/plugin-react`
- `vitest-browser-react`
- `@shadcn/lint`

Then:

- Delete `routeTree.gen.ts` and its knip and lint exclusions.
- Remove the `@shadcn/lint` settings and rules from `oxlint.config.ts`.
- Update `knip.jsonc` for the removed entry points and packages.
- Remove `vitest.browser.config.ts` and the `test:browser` script if no browser tests remain. Keep them if step 6's DOM helper tests still need browser mode.
- Remove `@standard-schema/spec` if nothing imports it.
- Remove `apps/electron/components.json` and `packages/ui/components.json`.

## Relevant code

- `pnpm-workspace.yaml`
- `apps/electron/package.json`
- `packages/ui/package.json`
- `oxlint.config.ts`
- `knip.jsonc`
- `apps/electron/vitest.browser.config.ts`

## Complete when

- `pnpm why react` finds nothing.
- `pnpm check` passes.
- The Electron app builds, packages, and runs.

# Migrate Data.TaggedError to Schema.TaggedError

Source: step 1 of the [Effect UI plan](../plans/effect-ui/01-effect-upgrade.md), which turns off tsgo's `preferSchemaTaggedError` rule until this task lands.

## Problem

The codebase defines its errors with `Data.TaggedError`. tsgo 0.74.4's `preferSchemaTaggedError` rule recommends `Schema.TaggedError` instead, because it gives each error an explicit schema. On December 3, 2026, the rule reported 113 violations in 60 files across `apps/api`, `apps/electron`, `packages/db`, `tools/dev-scripts`, `apps/cli`, and `packages/ui`.

Migrating them is a refactor, not lint cleanup, so it was kept out of the Effect upgrade.

## Direction

Convert each `Data.TaggedError` class to `Schema.TaggedError`, one package at a time, then set `preferSchemaTaggedError` to `error` in `tsconfig.effect.base.json`.

## Open questions

- How should fields that aren't serializable, such as `cause: unknown`, be represented in the error schemas?
- Should errors that never cross a process or wire boundary migrate too, or only the ones that do?
- Does the migration change how errors are logged or how they appear in spans?

## Done when

- `preferSchemaTaggedError` is set to `error`, and `pnpm check` passes.

## Relevant code

- `tsconfig.effect.base.json`
- Files that define errors with `Data.TaggedError`

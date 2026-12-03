# UI components

## Implementation status

Not started.

| Slice | Scope | Status |
| --- | --- | --- |
| 3.1 Primitives | Rewrite the `@frt/ui` primitives the renderer uses over `effect/ui/kit` | Not started |
| 3.2 Composites | Rewrite the composites in `packages/ui/src/composites` | Not started |
| 3.3 Icons | Add `lucide` and an `h.svg` icon helper | Not started |

## Approach

Rewrite `@frt/ui` in place. Keep the package boundary, the Tailwind and `cva` classes, and component names where they still fit. Port only components the renderer uses, and delete the rest.

Each component is a styled view over a kit part. The kit provides ARIA, keyboard handling, focus management, and data attributes. Styles move from Base UI's data attributes to the kit's data attributes.

| Current primitive | Kit module |
| --- | --- |
| `dialog`, `sheet` | `Dialog`, `AlertDialog`, `Drawer` |
| `dropdown-menu` | `Menu` |
| `select` | `Select` |
| `native-select` | Plain `h.select` |
| `popover` | `Popover` |
| `tooltip` | `Tooltip` |
| `tabs` | `Tabs` |
| `radio-group` | `RadioGroup` |
| `checkbox` | `Checkbox` |
| `collapsible` | `Collapsible` |
| `navigation-menu` | `NavigationMenu`, `NavigationLinks` |
| `number-field` | `NumberField` |
| `toast`, `toast-stack-layout` | `Toast`, `Toaster` |
| `field`, `label` | `Field`, `Fieldset` |
| `input`, `textarea`, `input-group`, `file-input` | `Input` or plain elements, and `FileDrop` if the file input needs it |
| `progress` | `Progress` |
| `separator` | `Separator` |
| `sidebar` | Composed from `Collapsible`, `NavigationLinks`, and `Drawer`. The kit has no Sidebar. |
| `table` | Styled `h.table` parts. See step 5. |
| `alert`, `badge`, `button`, `card`, `empty`, `item`, `skeleton`, `spinner` | Plain styled elements, with `Button` from the kit where it adds behavior |

Remove `use-mobile.ts` if the sidebar no longer needs it. Use `HtmlSubscription.onMediaQuery` where a component needs a breakpoint.

Remove `ReactContextError` in `packages/ui/src/errors` when nothing uses it.

## 3.3 Icons

Add the `lucide` package, the framework-free build from the same project as `lucide-react`, at an exact version. Write one helper that renders a `lucide` icon node through `h.svg` with `stroke="currentColor"` and `aria-hidden="true"` by default. Replace the 37 `lucide-react` icons the renderer and `@frt/ui` import.

## Tests

- A Scene test for each interactive component the renderer depends on: open, close, keyboard selection, and the disabled state.
- An icon helper test that checks the rendered `svg` attributes.

## Relevant code

- `packages/ui/src/primitives`
- `packages/ui/src/composites`
- `packages/ui/src/styles`
- `packages/ui/package.json`
- `oxlint.config.ts` (the `@shadcn/lint` settings)

## Complete when

- Every `@frt/ui` export the renderer needs exists as an Effect UI component and has a Scene test where it has behavior.
- `@frt/ui` no longer imports React, Base UI, or `lucide-react`.

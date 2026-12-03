# Verification

## Implementation status

Not started. Runs after steps 5 and 6, before React is removed.

## Checks

These checks are still open in plans 07 and 08 of [fellowship-logs-pkce](../fellowship-logs-pkce/README.md). Run them on the new renderer:

- Keyboard, focus-return, browser-return, error, and screen-reader flows on the Fellowship Logs page, the Settings page, and every dialog and menu.
- Renderer error redaction: no secrets, tokens, verifiers, authorization codes, or callback URLs in rendered errors, logs, or DevTools message payloads.
- A live end-to-end run in the Electron app: connect, import, wait on quota, resume, and disconnect.

Also check:

- Each page against `main` for layout, copy, and behavior.
- The detached window across opening, live updates, resizing, and closing.
- A production build contains no DevTools code and keeps the CSP.

Record the results in this file with dates.

## Relevant code

- `docs/plans/fellowship-logs-pkce/07-testing-security-and-release.md`
- `docs/plans/fellowship-logs-pkce/08-path-forward.md`

## Complete when

- Every check above passes or has a recorded, accepted exception.
- The fellowship-logs-pkce plan's accessibility items are updated to point at these results.

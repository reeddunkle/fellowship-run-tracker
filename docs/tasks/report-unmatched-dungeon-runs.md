# Report dungeon runs that don't match the active configuration

## Problem

When a run starts and doesn't match the active configuration, the tracker ignores it without telling anyone. The UI keeps showing "Waiting for run", so a mismatch looks exactly like the tracker not reading the log at all.

This hid a real bug in season 3.2. The game changed how it writes eternal levels: a 3.2 eternal logs as absolute level 11–17, but the tracker still subtracted a +20 offset. Every eternal run decoded as an Adventure run and failed to match an Eternal configuration. The UI showed no sign of it.

## Direction

When `processDungeonRunEvent` sees a run start that fails `doesDungeonRunStartMatchConfiguration`, emit a processing event for it. The renderer then shows something like "Detected Empyrean Sands Adventure 16, but the active configuration is Empyrean Sands Eternal 16" until the run ends or a matching run starts.

## Open questions

- Should a mismatch be its own processing event, or part of the run-state stream the renderer already reads?
- Should the message say which part differs (dungeon, category, level, difficulty), or show both identities and let the user compare?
- Should a mismatch clear on the next `ZONE_CHANGE` out of the dungeon, on `DUNGEON_END`, or when a run starts?
- Should mismatches also be logged on the server, so a replayed log shows them in the CLI output?

## Done when

- Starting a run that doesn't match the active configuration shows a message in the UI that names the detected run.
- Starting a run that matches the active configuration behaves exactly as it does now.
- A replay-log test of a mismatched run shows the message.

## Relevant code

- `apps/api/src/services/fellowship/dungeon-runs/process-dungeon-run-event.ts` (`getConfiguredDungeonRunTransition`, `doesDungeonRunStartMatchConfiguration`)
- `apps/api/src/services/fellowship/utilities/does-dungeon-run-match-configuration.ts`
- `apps/api/src/services/fellowship/utilities/does-dungeon-identity-match.ts`
- `apps/electron/src/renderer/components/tracking/tracking-start-stop-buttons.tsx` ("Waiting for run")

# Shared client kill switch

## Threat model

"Connect with Fellowship Logs" signs users in with the maintainer's public PKCE client. The app sends every request on that profile with `@onlySpendUserPoints`, and Fellowship Logs enforces the directive on its side: a field that would spend non-user points errors, and the one-point application hold is released.

Tampering with a provider response cannot spend application points. The local preflight that reads `userHasRemainingPoints` and `userPointsResetIn` only holds requests back, so a forged "points remain" response only sends a request the provider refuses.

The real exposure is outside the app's control. The app runs on the user's machine, and the client ID is public by design:

- A user can patch the app to drop the directive.
- A user can copy the access token from the local database and call `/api/v2/user` without the directive. Default spending then falls back to the maintainer's application points.
- Anyone can run PKCE with the public client ID on a loopback redirect without the app at all.

No client-side check prevents a determined local user from doing this. The design therefore limits the damage instead of preventing it.

The application allocation is an hourly allowance, not billed usage. The worst case is an hour in which the allocation is drained, every other user's strict requests wait because the application hold is unavailable, and Fellowship Logs may act against the client. That is an outage and terms-of-service risk, not a monetary one.

## Response to abuse

1. Delete or disable the client in Fellowship Logs. This revokes every token issued to it, including those held by installs that never update.
2. Ship a build with `offerSharedClientPkce` set to `false`.

Do not create a replacement client ID. A new public client is as exposed as the old one. A replacement makes sense only if Fellowship Logs adds a client-level setting that enforces user-point spending for every token.

## Feature flags

`FEATURE_FLAGS` in `packages/shared/src/feature-flags/feature-flags.ts` is a typed record set at build time. Changing a value requires a release; there is no remote override. The API reads it through the `FeatureFlags` service. `FeatureFlags.layer` provides the source values, and `FeatureFlags.layerWith(overrides)` replaces individual values in tests.

`offerSharedClientPkce` is the only flag. Add another only when a second switch is needed.

## Behavior when the flag is off

The API owns the decision. The renderer reads it from the API.

- `GET` connection status returns `availableProfiles`. Without the flag, it omits `FELLOWSHIP_RUN_TRACKER_USER`, and the renderer hides the Basic option.
- Starting "Connect with Fellowship Logs" sign-in fails as not configured, the same refusal as a build with no client ID.
- A saved "Connect with Fellowship Logs" connection reports `PROFILE_UNAVAILABLE`. At API startup its tokens are cleared locally, and the row is kept so the status can explain what happened. The row is replaced when the user picks another option, or deleted on disconnect. No revocation call is made, because deleting the client has already revoked the tokens.
- Gateway requests on that profile fail with `FellowshipLogsGatewayAccessError` reason `ProfileUnavailable` before anything is sent. Import jobs wait with `SHARED_CLIENT_UNAVAILABLE` and resume when the connection changes.

## Revoked client

Builds that still have the flag on lose the client when it is deleted. A token refresh that Fellowship Logs rejects with `invalid_client` on "Connect with Fellowship Logs" sets `client_revoked_at`, clears the tokens, and reports `CLIENT_REVOKED`. Gateway requests then fail with reason `ClientRevoked`, jobs wait with `SHARED_CLIENT_UNAVAILABLE`, and the renderer shows the same prompt to choose another connection. While the connection is `CLIENT_REVOKED`, `availableProfiles` omits `FELLOWSHIP_RUN_TRACKER_USER`, so the renderer hides the Basic option. Saving a new connection clears the column, which can only happen through another option.

Any other refresh error keeps its existing handling. An `invalid_client` on "Use my own client and sign in" also keeps its existing handling.

## Release evidence

The `invalid_client` classification follows RFC 6749 and is not yet proven against Fellowship Logs. Before release, run:

```powershell
$env:FELLOWSHIP_LOGS_OAUTH_CLIENT_ID = "<throwaway public client ID>"; pnpm cli authorize-fellowship-logs --check-client-deletion
```

Use a throwaway public client with the `127.0.0.1` loopback redirect. After sign-in, the command waits while you delete the client in Fellowship Logs, then refreshes the stored token directly and through the app's services, and reports the provider error and resulting connection status. Record the result in [01-provider-and-infrastructure.md](01-provider-and-infrastructure.md). If the provider returns something other than `invalid_client`, update the classification in `FellowshipLogsAccessToken`.

## Relevant code

- `packages/shared/src/feature-flags/feature-flags.ts`
- `apps/api/src/services/feature-flags/feature-flags-service.ts`
- `apps/api/src/services/fellowship-logs-connection/fellowship-logs-connection-service.ts`
- `apps/api/src/services/fellowship-logs-access-token/fellowship-logs-access-token-service.ts`
- `apps/api/src/services/fellowship-logs-gateway/fellowship-logs-gateway-access.ts`
- `apps/api/src/services/fellowship-logs-authorization/fellowship-logs-authorization-service.ts`
- `apps/cli/src/commands/authorize-fellowship-logs-command.ts`

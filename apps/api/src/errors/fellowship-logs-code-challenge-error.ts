import * as Data from "effect/Data";

export class FellowshipLogsCodeChallengeError extends Data.TaggedError(
  "FellowshipLogsCodeChallengeError",
)<{
  readonly cause: unknown;
}> {
  override get message() {
    return "Failed to derive the Fellowship Logs PKCE code challenge.";
  }
}

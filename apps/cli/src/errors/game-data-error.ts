import * as Data from "effect/Data";

export class GuidTableParseError extends Data.TaggedError(
  "GuidTableParseError",
)<{
  readonly filePath: string;
  readonly reason: string;
}> {
  override get message() {
    return `Couldn't parse the guid table ${this.filePath}: ${this.reason}.`;
  }
}

export class GameDataDumpNotFoundError extends Data.TaggedError(
  "GameDataDumpNotFoundError",
)<{
  readonly directory: string;
}> {
  override get message() {
    return `No game-data dump was found under ${this.directory}.`;
  }
}

export class GameDataJsonParseError extends Data.TaggedError(
  "GameDataJsonParseError",
)<{
  readonly cause: unknown;
  readonly filePath: string;
}> {
  override get message() {
    return `Invalid JSON in the game-data dump: ${this.filePath}.`;
  }
}

export class GameDataAssetMissingError extends Data.TaggedError(
  "GameDataAssetMissingError",
)<{
  readonly gamePath: string;
}> {
  override get message() {
    return `The game-data dump has no ${this.gamePath}.`;
  }
}

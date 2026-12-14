import * as E from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Stream from "effect/Stream";

import { getEventType } from "@frt/api/services/fellowship/parsing/get-event-type.ts";
import {
  type InspectedFellowshipLogLine,
  inspectFellowshipLogLines,
  isTrackerLogLine,
} from "@frt/api/services/fellowship/parsing/parse-fellowship-event-stream.ts";
import { FELLOWSHIP_EVENT } from "@frt/shared/fellowship/constants/fellowship-event.ts";
import { type DungeonStartEvent } from "@frt/shared/fellowship/validation/events/dungeon-start.ts";

import { isDungeonExitEvent } from "./is-dungeon-exit-event.ts";

export type SplitFellowshipLogFileOptions = {
  readonly filter: boolean;
  readonly inputFilePath: string;
  readonly outputDirectoryPath: string;
};

type SplitFellowshipLogFileOutput = {
  readonly dungeonCategory: DungeonStartEvent["dungeonCategory"];
  readonly dungeonId: DungeonStartEvent["dungeonId"];
  readonly dungeonLevel: DungeonStartEvent["dungeonLevel"];
  readonly dungeonName: DungeonStartEvent["dungeonName"];
  readonly filePath: string;
  readonly isComplete: boolean;
  readonly retainedLineCount: number;
};

type DungeonRunAttempt = {
  readonly isComplete: boolean;
  readonly lines: ReadonlyArray<InspectedFellowshipLogLine>;
  readonly start: DungeonStartEvent;
};

type OpenDungeonRunAttempt = {
  readonly lines: InspectedFellowshipLogLine[];
  readonly start: DungeonStartEvent;
};

type ZonePrelude = {
  readonly absoluteDungeonLevel: number;
  readonly dungeonId: string;
  readonly lines: InspectedFellowshipLogLine[];
};

function createDungeonSlug(dungeonName: string): string {
  return dungeonName
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "");
}

function getAttemptName(start: DungeonStartEvent): string {
  const dungeonSlug = createDungeonSlug(start.dungeonName);

  if (start.dungeonCategory === "ADVENTURE") {
    const difficulty = start.adventureDifficulty?.toLowerCase() ?? "unknown";

    return `${dungeonSlug}-adventure-${difficulty}`;
  }

  return `${dungeonSlug}-eternal-${start.dungeonLevel ?? start.absoluteDungeonLevel}`;
}

function isLoggingStartedLine({ event, line }: InspectedFellowshipLogLine) {
  return (
    event === undefined &&
    getEventType(line.split("|")) === FELLOWSHIP_EVENT.LOGGING_STARTED
  );
}

function getAttemptOpeningLines({
  header,
  prelude,
  start,
}: {
  readonly header: InspectedFellowshipLogLine | undefined;
  readonly prelude: ZonePrelude | undefined;
  readonly start: DungeonStartEvent;
}): InspectedFellowshipLogLine[] {
  const preludeLines =
    prelude !== undefined &&
    prelude.dungeonId === start.dungeonId &&
    prelude.absoluteDungeonLevel === start.absoluteDungeonLevel
      ? prelude.lines
      : [];

  return header === undefined || preludeLines.includes(header)
    ? [...preludeLines]
    : [header, ...preludeLines];
}

function splitRunAttempts(
  inspectedLines: ReadonlyArray<InspectedFellowshipLogLine>,
): ReadonlyArray<DungeonRunAttempt> {
  const attempts: DungeonRunAttempt[] = [];
  let header: InspectedFellowshipLogLine | undefined;
  let prelude: ZonePrelude | undefined;
  let currentAttempt: OpenDungeonRunAttempt | undefined;

  for (const inspectedLine of inspectedLines) {
    const { event } = inspectedLine;

    if (isLoggingStartedLine(inspectedLine)) {
      header = inspectedLine;
    }

    if (event?.type === FELLOWSHIP_EVENT.DUNGEON_START) {
      if (currentAttempt !== undefined) {
        attempts.push({ ...currentAttempt, isComplete: false });
      }

      currentAttempt = {
        lines: [
          ...getAttemptOpeningLines({ header, prelude, start: event }),
          inspectedLine,
        ],
        start: event,
      };

      prelude = undefined;
    } else if (
      currentAttempt !== undefined &&
      (event === undefined ||
        !isDungeonExitEvent({ event, runStart: currentAttempt.start }))
    ) {
      currentAttempt.lines.push(inspectedLine);

      if (
        event?.type === FELLOWSHIP_EVENT.DUNGEON_END &&
        event.dungeonId === currentAttempt.start.dungeonId &&
        event.absoluteDungeonLevel === currentAttempt.start.absoluteDungeonLevel
      ) {
        attempts.push({ ...currentAttempt, isComplete: true });
        currentAttempt = undefined;
      }
    } else {
      if (currentAttempt !== undefined) {
        attempts.push({ ...currentAttempt, isComplete: false });
        currentAttempt = undefined;
      }

      if (event?.type === FELLOWSHIP_EVENT.ZONE_CHANGE) {
        prelude = {
          absoluteDungeonLevel: event.absoluteDungeonLevel,
          dungeonId: event.dungeonId,
          lines: [inspectedLine],
        };
      } else {
        prelude?.lines.push(inspectedLine);
      }
    }
  }

  if (currentAttempt !== undefined) {
    attempts.push({ ...currentAttempt, isComplete: false });
  }

  return attempts;
}

export const splitFellowshipLogFile = E.fn("splitFellowshipLogFile")(
  function* ({
    filter,
    inputFilePath,
    outputDirectoryPath,
  }: SplitFellowshipLogFileOptions) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const inspectedLines = yield* fileSystem
      .stream(inputFilePath)
      .pipe(
        Stream.decodeText,
        Stream.splitLines,
        inspectFellowshipLogLines,
        Stream.runCollect,
      );

    const attempts = splitRunAttempts(inspectedLines);

    yield* fileSystem.makeDirectory(outputDirectoryPath, {
      recursive: true,
    });

    const attemptCountsByName = new Map<string, number>();

    const outputs: SplitFellowshipLogFileOutput[] = [];

    for (const attempt of attempts) {
      const attemptName = getAttemptName(attempt.start);

      const attemptNumber = (attemptCountsByName.get(attemptName) ?? 0) + 1;

      attemptCountsByName.set(attemptName, attemptNumber);

      const attemptSuffix = String(attemptNumber).padStart(2, "0");

      const filePath = path.join(
        outputDirectoryPath,
        `${attemptName}-attempt-${attemptSuffix}.txt`,
      );

      const lines = (
        filter ? attempt.lines.filter(isTrackerLogLine) : attempt.lines
      ).map(({ line }) => {
        return line;
      });

      const contents = lines.length === 0 ? "" : `${lines.join("\n")}\n`;

      yield* fileSystem.writeFileString(filePath, contents);

      outputs.push({
        dungeonCategory: attempt.start.dungeonCategory,
        dungeonId: attempt.start.dungeonId,
        dungeonLevel: attempt.start.dungeonLevel,
        dungeonName: attempt.start.dungeonName,
        filePath,
        isComplete: attempt.isComplete,
        retainedLineCount: lines.length,
      });
    }

    const completeAttemptCount = outputs.filter((output) => {
      return output.isComplete;
    }).length;

    const incompleteAttemptCount = outputs.length - completeAttemptCount;

    yield* E.annotateCurrentSpan("fellowship.attempt_count", attempts.length);

    yield* E.annotateCurrentSpan(
      "fellowship.complete_attempt_count",
      completeAttemptCount,
    );

    yield* E.annotateCurrentSpan(
      "fellowship.incomplete_attempt_count",
      incompleteAttemptCount,
    );

    yield* E.annotateCurrentSpan(
      "fellowship.total_line_count",
      inspectedLines.length,
    );

    yield* E.annotateCurrentSpan(
      "fellowship.dungeon_count",
      attemptCountsByName.size,
    );

    return {
      attemptCount: attempts.length,
      outputs,
      totalLineCount: inspectedLines.length,
    };
  },
);

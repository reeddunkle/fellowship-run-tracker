import * as E from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Stream from "effect/Stream";

import { parseFellowshipLogLine } from "@frt/api/services/fellowship/parsing/parse-fellowship-log-line.ts";
import {
  type CombatLogObservations,
  makeCombatLogObserver,
  mergeCombatLogObservations,
  OBSERVED_EVENT_TYPES,
} from "@frt/cli/catalogs/combat-logs/combat-log-observations.ts";

const COMBAT_LOG_FILE = /^CombatLog.*\.txt$/i;

const FILE_CONCURRENCY = 4;

function isObservedLine(line: string): boolean {
  const eventType = line.split("|", 2)[1];

  return eventType !== undefined && OBSERVED_EVENT_TYPES.has(eventType);
}

const readFileObservations = E.fnUntraced(function* (filePath: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const observer = makeCombatLogObserver();

  yield* fileSystem.stream(filePath).pipe(
    Stream.decodeText,
    Stream.splitLines,
    Stream.filter(isObservedLine),
    Stream.mapEffect((line) => {
      return parseFellowshipLogLine(line).pipe(
        E.option,
        E.map(Option.getOrUndefined),
      );
    }),
    Stream.runForEach((event) => {
      return E.sync(() => {
        if (event !== undefined) {
          observer.observe(event);
        }
      });
    }),
  );

  return observer.result();
});

export const readCombatLogObservations = E.fn("readCombatLogObservations")(
  function* (combatLogDirectory: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const exists = yield* fileSystem.exists(combatLogDirectory);
    const fileNames = exists
      ? (yield* fileSystem.readDirectory(combatLogDirectory)).filter(
          (fileName) => {
            return COMBAT_LOG_FILE.test(fileName);
          },
        )
      : [];

    if (fileNames.length === 0) {
      return Option.none<{
        readonly fileCount: number;
        readonly observations: CombatLogObservations;
      }>();
    }

    const observations = yield* E.forEach(
      fileNames,
      (fileName) => {
        return readFileObservations(path.join(combatLogDirectory, fileName));
      },
      { concurrency: FILE_CONCURRENCY },
    );

    return Option.some({
      fileCount: fileNames.length,
      observations: mergeCombatLogObservations(observations),
    });
  },
);

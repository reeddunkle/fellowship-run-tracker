import * as A from "effect/Array";
import * as E from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { type PlatformError } from "effect/PlatformError";
import * as Schema from "effect/Schema";

import {
  type AssetExport,
  AssetSchema,
  CreatureDefaultsSchema,
  CurveSchema,
  LevelInfoAssetPropertiesSchema,
  type LevelInfoRow,
  LevelInfoRowSchema,
  LevelSummaryFileSchema,
} from "@frt/cli/catalogs/game-data/game-data-asset-schemas.ts";
import { GameDataManifestSchema } from "@frt/cli/catalogs/game-data/game-data-manifest-schema.ts";
import {
  type CreatureBlueprint,
  type GameDataSnapshot,
  type LevelInfo,
  type LevelSummary,
} from "@frt/cli/catalogs/game-data/game-data-snapshot.ts";
import {
  currentRows,
  type GuidTableRow,
  parseGuidTable,
} from "@frt/cli/catalogs/game-data/guid-table.ts";
import {
  packageKey,
  packageName,
  packagePathOfDumpFile,
  packagePathOfObjectPath,
} from "@frt/cli/catalogs/game-data/package-paths.ts";
import { LocalizationTableSchema } from "@frt/cli/catalogs/game-data/unreal-text.ts";
import {
  GameDataDumpNotFoundError,
  GameDataJsonParseError,
} from "@frt/cli/errors/game-data-error.ts";
import { parseJson } from "@frt/shared/util/parse-json.ts";

const MANIFEST_FILE = "manifest.json";

const ASSETS_DIRECTORY = "assets";

const LEVELS_DIRECTORY = "levels";

const GUID_DIRECTORY = "csv/fellowship/Content/guid";

const LOCALIZATION_FILE =
  "assets/fellowship/Content/Localization/Game/en/Game.json";

const LEVEL_INFO_TABLE_NAME = "dt_levelinfo";

const LEVEL_INFO_ROW_PREFIX = "Level.ID.";

const KILL_SCORE_ROW_SUFFIX = ".CRNpcAttributeSet.KillScore";

const MAX_TEMPLATE_DEPTH = 16;

const BUILD_ID_DIRECTORY = /^\d+$/;

function toForwardSlashes(value: string): string {
  return value.replaceAll("\\", "/");
}

function fileStem(relativePath: string): string {
  const name = relativePath.slice(relativePath.lastIndexOf("/") + 1);

  return name.replace(/\.json$/i, "");
}

export const findGameDataDumpDirectory = E.fn("findGameDataDumpDirectory")(
  function* (directory: string) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    if (yield* fileSystem.exists(path.join(directory, MANIFEST_FILE))) {
      return directory;
    }

    const entries = (yield* fileSystem.exists(directory))
      ? yield* fileSystem.readDirectory(directory)
      : [];
    const latest = pipeLatestBuild(entries);

    return yield* Option.match(latest, {
      onNone: () => {
        return E.fail(new GameDataDumpNotFoundError({ directory }));
      },
      onSome: (buildId) => {
        return E.succeed(path.join(directory, buildId));
      },
    });
  },
);

function pipeLatestBuild(
  entries: ReadonlyArray<string>,
): Option.Option<string> {
  return A.last(
    A.sort(
      entries.filter((entry) => {
        return BUILD_ID_DIRECTORY.test(entry);
      }),
      (left: string, right: string) => {
        const difference = BigInt(left) - BigInt(right);

        return difference < 0n ? -1 : difference > 0n ? 1 : 0;
      },
    ),
  );
}

export const loadGameDataSnapshot = E.fn("loadGameDataSnapshot")(function* (
  dumpDirectory: string,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const readJson = E.fnUntraced(function* <S extends Schema.Top>(
    relativePath: string,
    schema: S,
  ) {
    const filePath = path.join(dumpDirectory, relativePath);
    const contents = yield* fileSystem.readFileString(filePath);
    const json = yield* parseJson({
      contents,
      onError: (cause) => {
        return new GameDataJsonParseError({ cause, filePath });
      },
    });

    return yield* Schema.decodeUnknownEffect(schema)(json);
  });

  const readGuidTable = E.fnUntraced(function* (fileName: string) {
    const filePath = path.join(dumpDirectory, GUID_DIRECTORY, fileName);
    const contents = yield* fileSystem.readFileString(filePath);

    return yield* E.fromResult(parseGuidTable({ contents, filePath }));
  });

  const listJsonFiles = E.fnUntraced(function* (directory: string) {
    const entries = yield* fileSystem.readDirectory(
      path.join(dumpDirectory, directory),
      { recursive: true },
    );

    return A.sort(
      entries.map(toForwardSlashes).filter((entry) => {
        return entry.toLowerCase().endsWith(".json");
      }),
      (left: string, right: string) => {
        return left < right ? -1 : left > right ? 1 : 0;
      },
    );
  });

  const manifest = yield* readJson(MANIFEST_FILE, GameDataManifestSchema);
  const assetFiles = yield* listJsonFiles(ASSETS_DIRECTORY);
  const levelFiles = yield* listJsonFiles(LEVELS_DIRECTORY);

  const assetsByPackage = new Map(
    assetFiles.flatMap((file) => {
      return Option.match(packagePathOfDumpFile(file), {
        onNone: () => {
          return [];
        },
        onSome: (packagePath) => {
          return [[packageKey(packagePath), file] as const];
        },
      });
    }),
  );
  const assetsByName = A.groupBy(assetFiles, (file) => {
    return fileStem(file).toLowerCase();
  });

  const assetCache = new Map<string, ReadonlyArray<AssetExport>>();

  const readAsset = E.fnUntraced(function* (relativeAssetPath: string) {
    const cached = assetCache.get(relativeAssetPath);

    if (cached !== undefined) {
      return cached;
    }

    const exports = yield* readJson(
      `${ASSETS_DIRECTORY}/${relativeAssetPath}`,
      AssetSchema,
    );

    assetCache.set(relativeAssetPath, exports);

    return exports;
  });

  const readDefaults: (
    relativeAssetPath: string,
    name: string,
    depth: number,
  ) => E.Effect<
    Readonly<Record<string, unknown>>,
    PlatformError | GameDataJsonParseError | Schema.SchemaError
  > = E.fnUntraced(function* (relativeAssetPath, name, depth) {
    const exports = yield* readAsset(relativeAssetPath);
    const defaults = exports.find((entry) => {
      return entry.Name === `Default__${name}_C`;
    });

    if (defaults === undefined) {
      return {};
    }

    const parentAsset =
      depth >= MAX_TEMPLATE_DEPTH ||
      defaults.Template === undefined ||
      defaults.Template === null
        ? undefined
        : assetsByPackage.get(
            packageKey(packagePathOfObjectPath(defaults.Template.ObjectPath)),
          );
    const parent =
      parentAsset === undefined
        ? {}
        : yield* readDefaults(
            parentAsset,
            packageName(
              packagePathOfDumpFile(parentAsset).pipe(
                Option.getOrElse(() => {
                  return fileStem(parentAsset);
                }),
              ),
            ),
            depth + 1,
          );

    return {
      ...parent,
      ...defaults.Properties,
    };
  });

  const loadCreature = E.fnUntraced(function* (row: GuidTableRow) {
    const [blueprintAsset] = assetsByName[row.name.toLowerCase()] ?? [];

    if (blueprintAsset === undefined) {
      return Option.none<CreatureBlueprint>();
    }

    const defaults = yield* readDefaults(blueprintAsset, row.name, 0);
    const decoded = yield* Schema.decodeEffect(CreatureDefaultsSchema)(
      defaults,
    );
    const packagePath = packagePathOfDumpFile(blueprintAsset).pipe(
      Option.getOrElse(() => {
        return row.name;
      }),
    );

    return Option.some<CreatureBlueprint>({
      characterId: Option.fromUndefinedOr(decoded.CharacterID),
      classPath: `${packagePath}.${row.name}_C`,
      displayName: Option.fromUndefinedOr(decoded.DisplayName),
      guidName: row.name,
      netId: row.netId,
    });
  });

  const creatureTable = yield* readGuidTable("CRAICharacter.csv");
  const creatures = yield* E.forEach(currentRows(creatureTable), loadCreature, {
    concurrency: 1,
  });

  const curveTableFiles = assetFiles.filter((file) => {
    return fileStem(file).toUpperCase().startsWith("CT_");
  });
  const curveTables = yield* E.forEach(curveTableFiles, readAsset, {
    concurrency: 1,
  });
  const killScoreRows = curveTables.flatMap((exports) => {
    return exports.flatMap((entry) => {
      return entry.Type === "CurveTable"
        ? Object.entries(entry.Rows ?? {}).filter(([rowName]) => {
            return rowName.endsWith(KILL_SCORE_ROW_SUFFIX);
          })
        : [];
    });
  });
  const killScores = yield* E.forEach(
    killScoreRows,
    E.fnUntraced(function* ([rowName, curve]) {
      const decoded = yield* Schema.decodeUnknownEffect(CurveSchema)(curve);

      return Option.map(A.head(decoded.Keys), (key) => {
        return [
          rowName.slice(0, -KILL_SCORE_ROW_SUFFIX.length),
          key.Value,
        ] as const;
      });
    }),
    { concurrency: 1 },
  );

  const levelInfoTableFiles = assetsByName[LEVEL_INFO_TABLE_NAME] ?? [];
  const levelInfoAssetFiles = assetFiles.filter((file) => {
    return fileStem(file).toUpperCase().startsWith("LI_");
  });

  const toLevelInfo = (
    row: LevelInfoRow,
    levelIdTag: string,
    levelWorldPackagePath: Option.Option<string>,
  ): ReadonlyArray<LevelInfo> => {
    return row.LevelName === undefined
      ? []
      : [
          {
            displayName: row.DisplayName,
            isEnabledInGame: row.IsEnabledInGame ?? false,
            levelIdTag,
            levelName: row.LevelName,
            levelType: row.LevelType ?? "",
            levelWorldPackagePath,
          },
        ];
  };

  const tableLevelInfos = yield* E.forEach(
    levelInfoTableFiles,
    E.fnUntraced(function* (file) {
      const exports = yield* readAsset(file);
      const rows = exports.flatMap((entry) => {
        return entry.Type === "DataTable"
          ? Object.entries(entry.Rows ?? {})
          : [];
      });

      return yield* E.forEach(
        rows,
        E.fnUntraced(function* ([rowName, row]) {
          const decoded =
            yield* Schema.decodeUnknownEffect(LevelInfoRowSchema)(row);

          return rowName.startsWith(LEVEL_INFO_ROW_PREFIX)
            ? toLevelInfo(decoded, rowName, Option.none())
            : [];
        }),
        { concurrency: 1 },
      );
    }),
    { concurrency: 1 },
  );
  const assetLevelInfos = yield* E.forEach(
    levelInfoAssetFiles,
    E.fnUntraced(function* (file) {
      const exports = yield* readAsset(file);

      return yield* E.forEach(
        exports.filter((entry) => {
          return entry.Type === "CRLevelInfo";
        }),
        E.fnUntraced(function* (entry) {
          const decoded = yield* Schema.decodeUnknownEffect(
            LevelInfoAssetPropertiesSchema,
          )(entry.Properties ?? {});

          return toLevelInfo(
            decoded.Info,
            decoded.LevelID.TagName,
            Option.fromUndefinedOr(decoded.LevelWorld).pipe(
              Option.map((world) => {
                return packagePathOfObjectPath(world.AssetPathName);
              }),
            ),
          );
        }),
        { concurrency: 1 },
      );
    }),
    { concurrency: 1 },
  );

  const levels = yield* E.forEach(
    levelFiles,
    E.fnUntraced(function* (file) {
      const summary = yield* readJson(
        `${LEVELS_DIRECTORY}/${file}`,
        LevelSummaryFileSchema,
      );

      return packagePathOfDumpFile(file).pipe(
        Option.map((packagePath): LevelSummary => {
          return {
            classPaths: summary.classes.map((entry) => {
              return entry.classPath;
            }),
            imports: summary.imports,
            packagePath,
          };
        }),
      );
    }),
    { concurrency: 1 },
  );

  return {
    creatures: A.getSomes(creatures),
    creatureTable,
    encounterTable: yield* readGuidTable("Encounters.csv"),
    killScores: new Map(A.getSomes(killScores)),
    levelIdTable: yield* readGuidTable("Level.ID.csv"),
    levelInfos: [...tableLevelInfos, ...assetLevelInfos].flat(2),
    levels: A.getSomes(levels),
    localization: yield* readJson(LOCALIZATION_FILE, LocalizationTableSchema),
    manifest,
    uiMapTable: yield* readGuidTable("UIMaps.csv"),
  } satisfies GameDataSnapshot;
});

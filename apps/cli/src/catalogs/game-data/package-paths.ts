import * as Option from "effect/Option";

const GAME_CONTENT_PREFIX = ["fellowship", "Content"] as const;

const CONTENT_SEGMENT = "content";

export function packagePathOfDumpFile(
  relativePath: string,
): Option.Option<string> {
  const segments = relativePath.replace(/\.json$/i, "").split("/");
  const [first, second, ...rest] = segments;

  if (
    first?.toLowerCase() === GAME_CONTENT_PREFIX[0].toLowerCase() &&
    second?.toLowerCase() === GAME_CONTENT_PREFIX[1].toLowerCase()
  ) {
    return rest.length === 0
      ? Option.none()
      : Option.some(`/Game/${rest.join("/")}`);
  }

  const contentIndex = segments.findIndex((segment, index) => {
    return index > 0 && segment.toLowerCase() === CONTENT_SEGMENT;
  });
  const pluginName = segments[contentIndex - 1];
  const packageSegments = segments.slice(contentIndex + 1);

  return contentIndex === -1 ||
    pluginName === undefined ||
    packageSegments.length === 0
    ? Option.none()
    : Option.some(`/${pluginName}/${packageSegments.join("/")}`);
}

export function packagePathOfObjectPath(objectPath: string): string {
  const lastSlash = objectPath.lastIndexOf("/");
  const dot = objectPath.indexOf(".", lastSlash + 1);

  return dot === -1 ? objectPath : objectPath.slice(0, dot);
}

export function objectNameOfObjectPath(objectPath: string): string {
  const lastSlash = objectPath.lastIndexOf("/");
  const name = objectPath.slice(lastSlash + 1);
  const dot = name.lastIndexOf(".");

  return dot === -1 ? name : name.slice(dot + 1);
}

export function packageKey(packagePath: string): string {
  return packagePath.toLowerCase();
}

export function packageName(packagePath: string): string {
  return packagePath.slice(packagePath.lastIndexOf("/") + 1);
}

import * as E from "effect/Effect";
import * as Schema from "effect/Schema";
import { BrowserWindow, dialog, type OpenDialogOptions } from "electron";

const ChooseDirectoryArgsSchema = Schema.Struct({
  defaultPath: Schema.String,
});

const decodeChooseDirectoryArgs = Schema.decodeUnknownEffect(
  ChooseDirectoryArgsSchema,
);

export const chooseDirectory = E.fn("chooseDirectory")(function* (
  sender: Electron.WebContents,
  input: unknown,
) {
  const { defaultPath } = yield* decodeChooseDirectoryArgs(input);

  const window = BrowserWindow.fromWebContents(sender);

  const properties: OpenDialogOptions["properties"] = [
    "openDirectory",
    "createDirectory",
  ];

  const options: OpenDialogOptions =
    defaultPath === "" ? { properties } : { defaultPath, properties };

  const result = yield* E.promise(() => {
    return window === null
      ? dialog.showOpenDialog(options)
      : dialog.showOpenDialog(window, options);
  });

  if (result.canceled) {
    return null;
  }

  const [directoryPath] = result.filePaths;

  if (directoryPath === undefined) {
    return null;
  }

  return directoryPath;
});

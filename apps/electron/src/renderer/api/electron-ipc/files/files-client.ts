import * as E from "effect/Effect";

import { FilesClientError } from "@/errors/files-client-error.ts";

export function chooseDirectory(defaultPath: string) {
  return E.tryPromise({
    catch: (cause) => {
      return new FilesClientError({
        cause,
        operation: "ChooseDirectory",
      });
    },
    try: () => {
      return window.electronAPI.files.chooseDirectory({ defaultPath });
    },
  });
}

import * as E from "effect/Effect";
import type * as React from "react";

import { type Input } from "@frt/ui/primitives/input.tsx";
import { cn } from "@frt/ui/styles/class-names.ts";
import {
  controlFrameStyles,
  controlSizeStyles,
  textControlStyles,
} from "@frt/ui/styles/control.ts";

type DirectoryInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "disabled" | "onChange" | "readOnly" | "type"
> & {
  readonly chooseDirectory: () => Promise<string | null>;
  readonly onPathChange?: (path: string) => void;
};

export function DirectoryInput({
  chooseDirectory,
  className,
  onPathChange,
  value,
  ...props
}: DirectoryInputProps) {
  const handleChooseDirectory = () => {
    E.gen(function* () {
      const path = yield* E.promise(chooseDirectory);

      if (path === null || path === "") {
        return;
      }

      yield* E.sync(() => {
        onPathChange?.(path);
      });
    }).pipe(E.runFork);
  };

  return (
    <div className={cn("w-full min-w-0", className)}>
      <button
        className={cn(
          controlFrameStyles,
          controlSizeStyles.default,
          textControlStyles,
          "group grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-stretch overflow-hidden text-left",
        )}
        onClick={handleChooseDirectory}
        type="button"
      >
        <span className="min-w-0 self-center truncate px-2.5">
          {String(value ?? "")}
        </span>
        <span className="flex shrink-0 items-center border-l border-input px-3 font-medium transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
          Choose&hellip;
        </span>
      </button>
      <input {...props} type="hidden" value={value} />
    </div>
  );
}

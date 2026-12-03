import {
  type QueryClient,
  queryOptions,
  useSuspenseQuery,
} from "@tanstack/react-query";
import type * as E from "effect/Effect";

import { type AppStateValue } from "@frt/shared/app-state/app-state-schema.ts";
import { type ConfigurationId } from "@frt/shared/configuration/configuration-id-schema.ts";
import { type DungeonRunComparisonGroupSchema } from "@frt/shared/dungeon-run/dungeon-run-comparison-group-schema.ts";

import { browserRuntime } from "@/renderer/runtimes/browser-runtime.ts";
import {
  AppState,
  type AppStateError,
  type AppStateShape,
} from "@/services/app-state/app-state-service.ts";

function makeAppStateFieldQueryOptions<Value>(
  field: string,
  select: (service: AppStateShape) => E.Effect<Value, AppStateError>,
) {
  return queryOptions({
    queryFn: () => {
      return browserRuntime.runPromise(AppState.use(select));
    },
    queryKey: ["app-state", field] as const,
    staleTime: Infinity,
  });
}

export function getThemeQueryOptions() {
  return makeAppStateFieldQueryOptions<AppStateValue["theme"]>(
    "theme",
    (service) => {
      return service.getTheme;
    },
  );
}

export function getSidebarOpenQueryOptions() {
  return makeAppStateFieldQueryOptions<AppStateValue["sidebarOpen"]>(
    "sidebar-open",
    (service) => {
      return service.getSidebarOpen;
    },
  );
}

export function getSelectedConfigurationIdQueryOptions() {
  return makeAppStateFieldQueryOptions<ConfigurationId | null>(
    "selected-configuration-id",
    (service) => {
      return service.getSelectedConfigurationId;
    },
  );
}

export function getDungeonRunTimeColumnsQueryOptions() {
  return makeAppStateFieldQueryOptions<
    AppStateValue["dungeonRun"]["timeColumns"]
  >("dungeon-run-time-columns", (service) => {
    return service.getDungeonRunTimeColumns;
  });
}

export function getDungeonRunComparisonGroupQueryOptions() {
  return makeAppStateFieldQueryOptions<
    typeof DungeonRunComparisonGroupSchema.Type
  >("dungeon-run-comparison-group", (service) => {
    return service.getDungeonRunComparisonGroup;
  });
}

export function primeAppStateQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.ensureQueryData(getThemeQueryOptions()),
    queryClient.ensureQueryData(getSidebarOpenQueryOptions()),
    queryClient.ensureQueryData(getSelectedConfigurationIdQueryOptions()),
    queryClient.ensureQueryData(getDungeonRunTimeColumnsQueryOptions()),
    queryClient.ensureQueryData(getDungeonRunComparisonGroupQueryOptions()),
  ]);
}

export function useTheme() {
  return useSuspenseQuery(getThemeQueryOptions()).data;
}

export function useSidebarOpen() {
  return useSuspenseQuery(getSidebarOpenQueryOptions()).data;
}

export function useSelectedConfigurationId() {
  return useSuspenseQuery(getSelectedConfigurationIdQueryOptions()).data;
}

export function useDungeonRunTimeColumns() {
  return useSuspenseQuery(getDungeonRunTimeColumnsQueryOptions()).data;
}

export function useDungeonRunComparisonGroup() {
  return useSuspenseQuery(getDungeonRunComparisonGroupQueryOptions()).data;
}

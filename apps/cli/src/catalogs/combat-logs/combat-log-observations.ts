import { FELLOWSHIP_EVENT } from "@frt/shared/fellowship/constants/fellowship-event.ts";
import { type FellowshipEvent } from "@frt/shared/fellowship/validation/fellowship-event-schema.ts";

export const OBSERVED_EVENT_TYPES: ReadonlySet<string> = new Set([
  FELLOWSHIP_EVENT.ENCOUNTER_START,
  FELLOWSHIP_EVENT.MAP_CHANGE,
  FELLOWSHIP_EVENT.UNIT_DEATH,
  FELLOWSHIP_EVENT.UNIT_DESTROYED,
  FELLOWSHIP_EVENT.ZONE_CHANGE,
]);

const NPC_UNIT_PREFIX = "Npc-";

export type CombatLogObservations = {
  readonly encounterDungeonIds: ReadonlyMap<string, ReadonlySet<string>>;
  readonly encounterNames: ReadonlyMap<string, string>;
  readonly mapIdsByDungeonId: ReadonlyMap<string, ReadonlySet<string>>;
  readonly unitDungeonIds: ReadonlyMap<string, ReadonlySet<string>>;
  readonly unitNames: ReadonlyMap<string, string>;
};

type MutableObservations = {
  readonly encounterDungeonIds: Map<string, Set<string>>;
  readonly encounterNames: Map<string, string>;
  readonly mapIdsByDungeonId: Map<string, Set<string>>;
  readonly unitDungeonIds: Map<string, Set<string>>;
  readonly unitNames: Map<string, string>;
};

export type CombatLogObserver = {
  readonly observe: (event: FellowshipEvent) => void;
  readonly result: () => CombatLogObservations;
};

function addToSet(
  map: Map<string, Set<string>>,
  key: string,
  value: string | undefined,
): void {
  const values = map.get(key) ?? new Set<string>();

  if (value !== undefined) {
    values.add(value);
  }

  map.set(key, values);
}

export function makeCombatLogObserver(): CombatLogObserver {
  const observations: MutableObservations = {
    encounterDungeonIds: new Map(),
    encounterNames: new Map(),
    mapIdsByDungeonId: new Map(),
    unitDungeonIds: new Map(),
    unitNames: new Map(),
  };
  let currentDungeonId: string | undefined;

  const observeUnit = (unitId: string, unitTypeId: string, name: string) => {
    if (unitId.startsWith(NPC_UNIT_PREFIX)) {
      observations.unitNames.set(unitTypeId, name);
      addToSet(observations.unitDungeonIds, unitTypeId, currentDungeonId);
    }
  };

  const observe = (event: FellowshipEvent) => {
    if (event.type === FELLOWSHIP_EVENT.ZONE_CHANGE) {
      currentDungeonId = event.dungeonId;
    } else if (event.type === FELLOWSHIP_EVENT.MAP_CHANGE) {
      if (currentDungeonId !== undefined) {
        addToSet(observations.mapIdsByDungeonId, currentDungeonId, event.mapId);
      }
    } else if (event.type === FELLOWSHIP_EVENT.ENCOUNTER_START) {
      observations.encounterNames.set(
        event.encounterId,
        event.encounterNames.join(" and "),
      );
      addToSet(
        observations.encounterDungeonIds,
        event.encounterId,
        currentDungeonId,
      );
    } else if (
      event.type === FELLOWSHIP_EVENT.UNIT_DEATH ||
      event.type === FELLOWSHIP_EVENT.UNIT_DESTROYED
    ) {
      observeUnit(event.unitId, event.unitTypeId, event.unitName);
    }
  };

  return {
    observe,
    result: () => {
      return observations;
    },
  };
}

function mergeSetMaps(
  maps: ReadonlyArray<ReadonlyMap<string, ReadonlySet<string>>>,
): ReadonlyMap<string, ReadonlySet<string>> {
  const keys = new Set(
    maps.flatMap((map) => {
      return [...map.keys()];
    }),
  );

  return new Map(
    [...keys].map((key) => {
      return [
        key,
        new Set(
          maps.flatMap((map) => {
            return [...(map.get(key) ?? [])];
          }),
        ),
      ] as const;
    }),
  );
}

export function mergeCombatLogObservations(
  observations: ReadonlyArray<CombatLogObservations>,
): CombatLogObservations {
  return {
    encounterDungeonIds: mergeSetMaps(
      observations.map((observation) => {
        return observation.encounterDungeonIds;
      }),
    ),
    encounterNames: new Map(
      observations.flatMap((observation) => {
        return [...observation.encounterNames];
      }),
    ),
    mapIdsByDungeonId: mergeSetMaps(
      observations.map((observation) => {
        return observation.mapIdsByDungeonId;
      }),
    ),
    unitDungeonIds: mergeSetMaps(
      observations.map((observation) => {
        return observation.unitDungeonIds;
      }),
    ),
    unitNames: new Map(
      observations.flatMap((observation) => {
        return [...observation.unitNames];
      }),
    ),
  };
}

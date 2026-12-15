import { type DistilledUnit } from "@frt/cli/catalogs/game-data/distill-catalogs.ts";
import { type FellowshipUnitCatalog } from "@frt/db/catalogs/unit/fellowship-unit-catalog-schema.ts";

type FellowshipUnitCatalogEntry = FellowshipUnitCatalog[number];

export type UnitCatalogOverride = Partial<
  Omit<FellowshipUnitCatalogEntry, "dungeonIds" | "id">
> & {
  readonly dungeonIds?: "ALL_DUNGEONS" | ReadonlyArray<string>;
};

export const UNIT_CATALOG_OVERRIDES: Readonly<
  Record<string, UnitCatalogOverride>
> = {
  "89": {
    dungeonIds: ["24"],
  },
  "274": {
    dungeonIds: "ALL_DUNGEONS",
  },
  "276": {
    dungeonIds: "ALL_DUNGEONS",
    groupKey: "CHICKEN",
    name: "Chicken",
    variant: "Small",
  },
  "277": {
    dungeonIds: "ALL_DUNGEONS",
    groupKey: "CHICKEN",
    name: "Chicken",
    variant: "Medium",
  },
  "278": {
    dungeonIds: "ALL_DUNGEONS",
    groupKey: "CHICKEN",
    name: "Chicken",
    variant: "Large",
  },
  "280": {
    dungeonIds: "ALL_DUNGEONS",
    status: "ACTIVE",
  },
  "281": {
    dungeonIds: "ALL_DUNGEONS",
  },
  "282": {
    dungeonIds: "ALL_DUNGEONS",
    status: "INACTIVE",
  },
  "283": {
    dungeonIds: "ALL_DUNGEONS",
    status: "INACTIVE",
  },
  "284": {
    dungeonIds: "ALL_DUNGEONS",
    status: "INACTIVE",
  },
  "286": {
    dungeonIds: "ALL_DUNGEONS",
  },
};

export const UNIT_CATALOG_ADDITIONS: ReadonlyArray<DistilledUnit> = [
  {
    dungeonIds: ["11"],
    id: "CM_RubiliteTriggerstone",
    killScore: null,
    name: "Rubilite Triggerstone",
  },
  {
    dungeonIds: ["24"],
    id: "SH_QuiveringEggSac",
    killScore: null,
    name: "Quivering Egg Sac",
  },
];

export const ENCOUNTER_NAMES: Readonly<Record<string, string>> = {
  "1": "Noor",
  "2": "Ancient Koros",
  "3": "Cithrel",
  "10": "Moar'gore, Master of Sacrifice",
  "11": "Vun'Kahr, the Thorned Maw",
  "12": "Prophet Ez'rath",
  "13": "First Mate Marrow",
  "14": "Bael'Aurum",
  "15": "Deathless Katrine",
  "20": "Fodir Kaldur",
  "21": "Chilgar the Drowned",
  "22": "Auga Handhafi",
  "26": "Warlord Brogg",
  "27": "Apostate Veras",
  "28": "Sinthara",
  "30": "Malgut the Fetid",
  "31": "Sin-Magir",
  "32": "Drazhul the Fleshbroker and Slavetrader Brull",
  "33": "Vexira",
  "34": "Godfall Titan",
  "35": "Xurath",
  "36": "Varux",
  "37": "Xul'Vorith",
  "38": "Han-Eth, Sentry of Xul",
  "39": "Vel'korath",
  "40": "Scrofa, Wild Incarnate",
};

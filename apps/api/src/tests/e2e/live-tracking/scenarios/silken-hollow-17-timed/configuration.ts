import * as Schema from "effect/Schema";

import { ConfigurationLabelSchema } from "@frt/shared/configuration/configuration-label-schema.ts";
import { type FellowshipMilestoneConfiguration } from "@frt/shared/fellowship/configurations/configuration-types.ts";

export const label = Schema.decodeSync(ConfigurationLabelSchema)(
  "Silken Hollow Route",
);

export const configuration = {
  dungeonId: "24",
  dungeonLevel: 17,
  milestones: [
    {
      comparisonTime: null,
      label: "Bully Basher",
      requirements: [
        {
          requiredCount: 1,
          startOccurrence: 1,
          type: "UNIT_DEATH",
          unitTypeId: "132",
        },
      ],
    },
    {
      comparisonTime: null,
      label: "Speakers of Vexira",
      requirements: [
        {
          requiredCount: 6,
          startOccurrence: 1,
          type: "UNIT_DEATH",
          unitTypeId: "266",
        },
      ],
    },
    {
      comparisonTime: null,
      label: "Vexira pull",
      requirements: [
        {
          encounterId: "33",
          requiredCount: 1,
          startOccurrence: 1,
          type: "ENCOUNTER_START",
        },
      ],
    },
    {
      comparisonTime: null,
      label: "Vexira kill",
      requirements: [
        {
          encounterId: "33",
          requiredCount: 1,
          startOccurrence: 1,
          type: "ENCOUNTER_END",
        },
      ],
    },
    {
      comparisonTime: null,
      label: "Carrion Horror",
      requirements: [
        {
          requiredCount: 1,
          startOccurrence: 1,
          type: "UNIT_DEATH",
          unitTypeId: "268",
        },
      ],
    },
  ],
} satisfies FellowshipMilestoneConfiguration;

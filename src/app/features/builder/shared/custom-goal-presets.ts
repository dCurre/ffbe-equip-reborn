/** A formula the Custom Goal window can add to the field: the healing spells. */
export interface CustomGoalPreset {
  name: string;
  formula: string;
}

export interface CustomGoalPresetGroup {
  name: string;
  items: CustomGoalPreset[];
}

export const CUSTOM_GOAL_PRESETS: CustomGoalPresetGroup[] = [
  {
    name: "Healing",
    items: [
      { name: "Curaja", formula: "2500 + 9*SPR + 1.8*MAG" },
      { name: "Curaga", formula: "1000 + 1.7*SPR + 0.34*MAG" },
      { name: "Base healing coef", formula: "0.5*SPR + 0.1*MAG" },
    ],
  },
];

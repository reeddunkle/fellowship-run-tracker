import { PlusIcon } from "lucide-react";

import {
  ADVENTURE_DIFFICULTY_LABELS,
  ADVENTURE_DUNGEON_LEVEL,
} from "@frt/shared/fellowship/validation/fellowship-common.ts";
import { type RequirementEventType } from "@frt/shared/fellowship/validation/requirement-event-type-schema.ts";
import { Button } from "@frt/ui/primitives/button.tsx";
import { Field, FieldError, FieldLabel } from "@frt/ui/primitives/field.tsx";
import {
  NativeSelect,
  NativeSelectOption,
} from "@frt/ui/primitives/native-select.tsx";

import {
  type ConfigurationSaveStateResolver,
  getConfigurationPersistenceState,
  hasUnsavedChanges,
  resolveConfigurationSaveState,
  selectConfigurationEditorFormState,
} from "@/renderer/components/configuration/form/configuration-editor-persistence.ts";
import {
  type ConfigurationFormApi,
  createMilestoneEditorValue,
} from "@/renderer/components/configuration/form/configuration-form.ts";
import { type DungeonOption } from "@/renderer/components/configuration/helpers/configuration-editor-types.ts";
import { MilestoneEditor } from "@/renderer/components/configuration/milestone/milestone-editor.tsx";
import { useSelectedConfigurationId } from "@/renderer/stores/configuration/configuration-provider.tsx";

export const CONFIGURATION_FORM_DOM_ID = "configuration-form";

const pinnacleOptions = [
  {
    label: "Normal",
    value: 11,
  },
  {
    label: "Hard",
    value: 23,
  },
  {
    label: "Nightmare",
    value: 40,
  },
] as const;

const adventureDifficultyOptions = [
  { label: ADVENTURE_DIFFICULTY_LABELS.EASY, value: "EASY" },
  { label: ADVENTURE_DIFFICULTY_LABELS.MEDIUM, value: "MEDIUM" },
  { label: ADVENTURE_DIFFICULTY_LABELS.HARD, value: "HARD" },
] as const;

type ConfigurationEditorFormFieldsProps = {
  readonly dungeonOptions: ReadonlyArray<DungeonOption>;
  readonly eventTypes: ReadonlyArray<RequirementEventType>;
  readonly form: ConfigurationFormApi;
  readonly getSaveState: ConfigurationSaveStateResolver;
};

export function ConfigurationEditorFormFields({
  dungeonOptions,
  eventTypes,
  form,
  getSaveState,
}: ConfigurationEditorFormFieldsProps) {
  const selectedConfigurationId = useSelectedConfigurationId();

  return (
    <form
      className="grid gap-8"
      id={CONFIGURATION_FORM_DOM_ID}
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();

        const persistenceState = getConfigurationPersistenceState({
          saveState: resolveConfigurationSaveState(
            form.state.values,
            getSaveState,
          ),
          selectedConfigurationId,
        });

        if (persistenceState.updateConfigurationId === null) {
          return;
        }

        form.handleSubmit({
          configurationId: persistenceState.updateConfigurationId,
          type: "UPDATE",
        });
      }}
    >
      <form.Subscribe selector={selectConfigurationEditorFormState}>
        {(state) => {
          const persistenceState = getConfigurationPersistenceState({
            saveState: resolveConfigurationSaveState(
              state.values,
              getSaveState,
            ),
            selectedConfigurationId,
          });

          const shouldWarn =
            hasUnsavedChanges(state) &&
            persistenceState.shouldWarnAboutOverwrite;

          return (
            <div
              className="grid gap-8 rounded-xl border-2 border-border p-4 transition-colors data-[warning=true]:border-warning/70"
              data-warning={shouldWarn}
            >
              <div className="grid gap-4">
                <div className="w-full max-w-lg">
                  <form.AppField name="label">
                    {(field) => {
                      return (
                        <field.TextField
                          label="Configuration label"
                          placeholder="My configuration"
                        />
                      );
                    }}
                  </form.AppField>
                </div>
                <div className="grid justify-start gap-4 md:grid-cols-[minmax(20rem,32rem)_10rem_10rem_10rem]">
                  <form.AppField name="dungeonId">
                    {(field) => {
                      const isInvalid =
                        field.state.meta.isBlurred && !field.state.meta.isValid;

                      return (
                        <Field data-invalid={isInvalid}>
                          <FieldLabel htmlFor={field.name}>Dungeon</FieldLabel>
                          <NativeSelect
                            aria-invalid={isInvalid}
                            id={field.name}
                            name={field.name}
                            onBlur={field.handleBlur}
                            onChange={(event) => {
                              const dungeonId = event.target.value;

                              field.handleChange(dungeonId);

                              if (
                                dungeonId === "30" &&
                                state.values.dungeonLevel === undefined
                              ) {
                                form.setFieldValue(
                                  "dungeonLevel",
                                  pinnacleOptions[0].value,
                                );
                              }
                            }}
                            value={field.state.value}
                          >
                            <NativeSelectOption disabled value="">
                              Select a dungeon
                            </NativeSelectOption>
                            {dungeonOptions.map((dungeon) => {
                              return (
                                <NativeSelectOption
                                  key={dungeon.key}
                                  value={dungeon.key}
                                >
                                  {dungeon.label}
                                </NativeSelectOption>
                              );
                            })}
                          </NativeSelect>
                          {isInvalid ? (
                            <FieldError errors={field.state.meta.errors} />
                          ) : null}
                        </Field>
                      );
                    }}
                  </form.AppField>
                  <form.AppField name="dungeonCategory">
                    {(field) => {
                      return (
                        <Field>
                          <FieldLabel htmlFor={field.name}>Category</FieldLabel>
                          <NativeSelect
                            id={field.name}
                            name={field.name}
                            onChange={(event) => {
                              const category = event.target.value as
                                | "ADVENTURE"
                                | "ETERNAL";

                              field.handleChange(category);
                              form.setFieldValue(
                                "adventureDifficulty",
                                category === "ADVENTURE" ? "HARD" : undefined,
                              );
                              form.setFieldValue(
                                "dungeonLevel",
                                category === "ADVENTURE"
                                  ? ADVENTURE_DUNGEON_LEVEL
                                  : state.values.dungeonId === "30"
                                    ? pinnacleOptions[0].value
                                    : undefined,
                              );
                            }}
                            value={field.state.value ?? "ETERNAL"}
                          >
                            <NativeSelectOption value="ETERNAL">
                              Eternal
                            </NativeSelectOption>
                            <NativeSelectOption value="ADVENTURE">
                              Adventure
                            </NativeSelectOption>
                          </NativeSelect>
                        </Field>
                      );
                    }}
                  </form.AppField>
                  {state.values.dungeonCategory === "ADVENTURE" ? (
                    <form.AppField name="adventureDifficulty">
                      {(field) => {
                        return (
                          <Field>
                            <FieldLabel htmlFor={field.name}>
                              Difficulty
                            </FieldLabel>
                            <NativeSelect
                              id={field.name}
                              name={field.name}
                              onChange={(event) => {
                                field.handleChange(
                                  event.target.value as
                                    | "EASY"
                                    | "MEDIUM"
                                    | "HARD",
                                );
                              }}
                              value={field.state.value ?? "HARD"}
                            >
                              {adventureDifficultyOptions.map((option) => {
                                return (
                                  <NativeSelectOption
                                    key={option.value}
                                    value={option.value}
                                  >
                                    {option.label}
                                  </NativeSelectOption>
                                );
                              })}
                            </NativeSelect>
                          </Field>
                        );
                      }}
                    </form.AppField>
                  ) : null}
                  {state.values.dungeonCategory !== "ADVENTURE" ? (
                    <form.AppField name="dungeonLevel">
                      {(field) => {
                        const isPinnacleDungeon =
                          state.values.dungeonId === "30";

                        if (!isPinnacleDungeon) {
                          return (
                            <field.NumberField label="Eternal level" min={1} />
                          );
                        }

                        const isInvalid =
                          field.state.meta.isBlurred &&
                          !field.state.meta.isValid;

                        return (
                          <Field data-invalid={isInvalid}>
                            <FieldLabel htmlFor={field.name}>
                              Eternal level
                            </FieldLabel>
                            <NativeSelect
                              aria-invalid={isInvalid}
                              id={field.name}
                              name={field.name}
                              onBlur={field.handleBlur}
                              onChange={(event) => {
                                field.handleChange(Number(event.target.value));
                              }}
                              value={field.state.value}
                            >
                              {pinnacleOptions.map((option) => {
                                return (
                                  <NativeSelectOption
                                    key={option.value}
                                    value={option.value}
                                  >
                                    {option.label}
                                  </NativeSelectOption>
                                );
                              })}
                            </NativeSelect>
                            {isInvalid ? (
                              <FieldError errors={field.state.meta.errors} />
                            ) : null}
                          </Field>
                        );
                      }}
                    </form.AppField>
                  ) : null}
                </div>
              </div>
              <form.AppField mode="array" name="milestones">
                {(milestonesField) => {
                  return (
                    <section className="grid grid-cols-[repeat(auto-fit,minmax(22rem,28rem))] justify-start gap-4">
                      {milestonesField.state.value.map(
                        (milestone, milestoneIndex) => {
                          return (
                            <MilestoneEditor
                              eventTypes={eventTypes}
                              form={form}
                              key={milestone.id}
                              milestoneIndex={milestoneIndex}
                              onRemove={() => {
                                milestonesField.removeValue(milestoneIndex);
                              }}
                            />
                          );
                        },
                      )}
                      <Button
                        className="h-auto min-h-64 w-full"
                        onClick={() => {
                          milestonesField.pushValue(
                            createMilestoneEditorValue(),
                          );
                        }}
                        type="button"
                        variant="dashed"
                      >
                        <PlusIcon />
                        Add milestone
                      </Button>
                    </section>
                  );
                }}
              </form.AppField>
            </div>
          );
        }}
      </form.Subscribe>
    </form>
  );
}

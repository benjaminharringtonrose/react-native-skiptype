import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Button, ScrollView, View } from 'react-native';
import { Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, SwitchField, TextField } from './fields';
import { emptyVisit, type Visit, visitSchema, workLabels } from './schema';

export function VisitScreen({ onSave }: { onSave: (visit: Visit) => Promise<void> }) {
  const form = useForm<Visit>({
    defaultValues: emptyVisit,
    resolver: zodResolver(visitSchema),
  });
  const { control, formState, handleSubmit } = form;

  const skiptype = useSkiptype({
    schema: visitSchema,
    form,
    fields: { work: { label: 'Work done', optionLabels: workLabels } },
    instructions: 'A heating engineer describes a visit.',
  });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ gap: 20, padding: 20 }}>
        <Controller
          control={control}
          name="customer"
          render={({ field, fieldState }) => (
            <TextField
              label="Customer"
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="work"
          render={({ field, fieldState }) => (
            <ChoicesField
              label="Work done"
              options={workLabels}
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="hours"
          render={({ field, fieldState }) => (
            <NumberField
              label="Hours"
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="safeToUse"
          render={({ field }) => (
            <SwitchField label="Safe to use" value={field.value} onChange={field.onChange} />
          )}
        />
        <Controller
          control={control}
          name="nextVisit"
          render={({ field, fieldState }) => (
            <TextField
              label="Next visit"
              value={field.value}
              onChange={(text) => field.onChange(text || undefined)}
              error={fieldState.error?.message}
            />
          )}
        />
        <Button
          title="Save"
          disabled={formState.isSubmitting}
          onPress={() => handleSubmit(onSave)()}
        />
      </ScrollView>

      <View style={{ paddingHorizontal: 12, paddingBottom: 28 }}>
        <Skiptype controller={skiptype} />
      </View>
    </View>
  );
}

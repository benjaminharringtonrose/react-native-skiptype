import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Button, ScrollView, View } from 'react-native';
import { Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, SwitchField, TextField } from './fields';
import { emptyProfile, interestLabels, type Profile, profileSchema } from './schema';

export function ProfileScreen({ onSave }: { onSave: (profile: Profile) => Promise<void> }) {
  const form = useForm<Profile>({
    defaultValues: emptyProfile,
    resolver: zodResolver(profileSchema),
  });
  const { control, formState, handleSubmit } = form;

  const skiptype = useSkiptype({
    schema: profileSchema,
    form,
    fields: { interests: { label: 'Interests', optionLabels: interestLabels } },
    instructions: 'Someone is signing up and describes themselves.',
  });

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ gap: 20, padding: 20 }}>
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <TextField
              label="Name"
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="interests"
          render={({ field, fieldState }) => (
            <ChoicesField
              label="Interests"
              options={interestLabels}
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="age"
          render={({ field, fieldState }) => (
            <NumberField
              label="Age"
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="newsletter"
          render={({ field }) => (
            <SwitchField label="Newsletter" value={field.value} onChange={field.onChange} />
          )}
        />
        <Controller
          control={control}
          name="startDate"
          render={({ field, fieldState }) => (
            <TextField
              label="Start date"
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

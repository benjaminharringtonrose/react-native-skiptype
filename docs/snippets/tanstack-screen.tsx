import { useForm } from '@tanstack/react-form';
import { Button, View } from 'react-native';
import { fromTanStack, Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, SwitchField, TextField } from './fields';
import { emptyProfile, interestLabels, type Profile, profileSchema } from './schema';

export function TanStackScreen({ onSave }: { onSave: (profile: Profile) => Promise<void> }) {
  const form = useForm({
    defaultValues: emptyProfile,
    validators: { onSubmit: profileSchema },
    onSubmit: ({ value }) => onSave(value),
  });
  const skiptype = useSkiptype({ schema: profileSchema, form: fromTanStack(form) });

  return (
    <View style={{ gap: 20, padding: 20 }}>
      <form.Field name="name">
        {(field) => (
          <TextField
            label="Name"
            value={field.state.value}
            onChange={field.handleChange}
            error={field.state.meta.errors[0]?.message}
          />
        )}
      </form.Field>
      <form.Field name="interests">
        {(field) => (
          <ChoicesField
            label="Interests"
            options={interestLabels}
            value={field.state.value}
            onChange={field.handleChange}
            error={field.state.meta.errors[0]?.message}
          />
        )}
      </form.Field>
      <form.Field name="age">
        {(field) => (
          <NumberField label="Age" value={field.state.value} onChange={field.handleChange} />
        )}
      </form.Field>
      <form.Field name="newsletter">
        {(field) => (
          <SwitchField label="Newsletter" value={field.state.value} onChange={field.handleChange} />
        )}
      </form.Field>
      <Button title="Save" onPress={() => form.handleSubmit()} />
      <Skiptype controller={skiptype} />
    </View>
  );
}

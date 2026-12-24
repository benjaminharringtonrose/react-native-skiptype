import { useForm } from '@tanstack/react-form';
import { Button, View } from 'react-native';
import { fromTanStack, Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, SwitchField, TextField } from './fields';
import { emptyVisit, type Visit, visitSchema, workLabels } from './schema';

export function TanStackScreen({ onSave }: { onSave: (visit: Visit) => Promise<void> }) {
  const form = useForm({
    defaultValues: emptyVisit,
    validators: { onSubmit: visitSchema },
    onSubmit: ({ value }) => onSave(value),
  });
  const skiptype = useSkiptype({ schema: visitSchema, form: fromTanStack(form) });

  return (
    <View style={{ gap: 20, padding: 20 }}>
      <form.Field name="customer">
        {(field) => (
          <TextField
            label="Customer"
            value={field.state.value}
            onChange={field.handleChange}
            error={field.state.meta.errors[0]?.message}
          />
        )}
      </form.Field>
      <form.Field name="work">
        {(field) => (
          <ChoicesField
            label="Work"
            options={workLabels}
            value={field.state.value}
            onChange={field.handleChange}
            error={field.state.meta.errors[0]?.message}
          />
        )}
      </form.Field>
      <form.Field name="hours">
        {(field) => (
          <NumberField label="Hours" value={field.state.value} onChange={field.handleChange} />
        )}
      </form.Field>
      <form.Field name="safeToUse">
        {(field) => (
          <SwitchField
            label="Safe to use"
            value={field.state.value}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
      <Button title="Save" onPress={() => form.handleSubmit()} />
      <Skiptype controller={skiptype} />
    </View>
  );
}

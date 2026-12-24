import { type JSX, useState } from 'react';
import { Controller, type ControllerRenderProps, useForm } from 'react-hook-form';
import { FIELD_OVERRIDES, INSTRUCTIONS, type Profile, profileSchema } from '../schema';
import { Card, ChoiceRow, NumberRow, Screen, SwitchRow, Tabs, TextRow, toggle } from './parts';
import { TRY } from './schemas';
import { useExample } from './use-example';

const DEFAULTS: Partial<Profile> = { firstName: '', lastName: '', interests: [] };

/** React Hook Form, with and without checking the answers first. */
export function ProfileScreen(): JSX.Element {
  const [review, setReview] = useState(false);
  const form = useForm<Profile>({ defaultValues: DEFAULTS });
  const skiptype = useExample({
    schema: profileSchema,
    form,
    review,
    fields: FIELD_OVERRIDES,
    instructions: INSTRUCTIONS,
  });

  const field = <K extends keyof Profile>(
    name: K,
    render: (field: ControllerRenderProps<Profile, K>) => JSX.Element,
  ) => <Controller control={form.control} name={name} render={(props) => render(props.field)} />;

  return (
    <Screen
      controller={skiptype}
      about="Uses React Hook Form. Fill the form at once, or check the answers first."
      say={TRY.profile}
      onClear={() => form.reset()}
    >
      <Tabs
        options={[
          [false, 'Fill at once'],
          [true, 'Check first'],
        ]}
        value={review}
        onChange={(next) => {
          skiptype.reset();
          form.reset();
          setReview(next);
        }}
      />
      <Card>
        {field('firstName', (props) => (
          <TextRow label="First name" {...props} />
        ))}
        {field('lastName', (props) => (
          <TextRow label="Last name" {...props} />
        ))}
        {field('email', (props) => (
          <TextRow label="Email" keyboard="email-address" {...props} />
        ))}
        {field('phone', (props) => (
          <TextRow label="Phone" keyboard="phone-pad" {...props} />
        ))}
        {field('age', (props) => (
          <NumberRow label="Age" {...props} />
        ))}
        {field('city', (props) => (
          <TextRow label="City" {...props} />
        ))}
      </Card>
      <Card>
        {field('interests', ({ value, onChange }) => (
          <ChoiceRow
            label="Interests"
            options={profileSchema.shape.interests.element.options}
            value={value}
            onToggle={(option, on) => onChange(toggle(value, option, on))}
          />
        ))}
        {field('newsletter', (props) => (
          <SwitchRow label="Newsletter" {...props} />
        ))}
        {field('startDate', (props) => (
          <TextRow label="Start date" placeholder="YYYY-MM-DD" {...props} />
        ))}
        {field('notes', (props) => (
          <TextRow label="Notes" {...props} />
        ))}
      </Card>
    </Screen>
  );
}

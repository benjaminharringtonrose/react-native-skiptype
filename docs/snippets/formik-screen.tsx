import { useFormik } from 'formik';
import { Button, View } from 'react-native';
import { fromFormik, Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, SwitchField, TextField } from './fields';
import { emptyProfile, interestLabels, type Profile, profileSchema } from './schema';

export function FormikScreen({ onSave }: { onSave: (profile: Profile) => Promise<void> }) {
  const formik = useFormik<Profile>({ initialValues: emptyProfile, onSubmit: onSave });
  const skiptype = useSkiptype({ schema: profileSchema, form: fromFormik(formik) });
  const { values, setFieldValue } = formik;

  return (
    <View style={{ gap: 20, padding: 20 }}>
      <TextField
        label="Name"
        value={values.name}
        onChange={(name) => setFieldValue('name', name)}
      />
      <ChoicesField
        label="Interests"
        options={interestLabels}
        value={values.interests}
        onChange={(interests) => setFieldValue('interests', interests)}
      />
      <NumberField label="Age" value={values.age} onChange={(age) => setFieldValue('age', age)} />
      <SwitchField
        label="Newsletter"
        value={values.newsletter}
        onChange={(newsletter) => setFieldValue('newsletter', newsletter)}
      />
      <Button title="Save" onPress={() => formik.handleSubmit()} />
      <Skiptype controller={skiptype} />
    </View>
  );
}

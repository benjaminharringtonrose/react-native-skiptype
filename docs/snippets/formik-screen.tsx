import { useFormik } from 'formik';
import { Button, View } from 'react-native';
import { fromFormik, Skiptype, useSkiptype } from 'react-native-skiptype';
import { ChoicesField, NumberField, SwitchField, TextField } from './fields';
import { emptyVisit, type Visit, visitSchema, workLabels } from './schema';

export function FormikScreen({ onSave }: { onSave: (visit: Visit) => Promise<void> }) {
  const formik = useFormik<Visit>({ initialValues: emptyVisit, onSubmit: onSave });
  const skiptype = useSkiptype({ schema: visitSchema, form: fromFormik(formik) });
  const { values, setFieldValue } = formik;

  return (
    <View style={{ gap: 20, padding: 20 }}>
      <TextField
        label="Customer"
        value={values.customer}
        onChange={(customer) => setFieldValue('customer', customer)}
      />
      <ChoicesField
        label="Work"
        options={workLabels}
        value={values.work}
        onChange={(work) => setFieldValue('work', work)}
      />
      <NumberField
        label="Hours"
        value={values.hours}
        onChange={(hours) => setFieldValue('hours', hours)}
      />
      <SwitchField
        label="Safe to use"
        value={values.safeToUse}
        onChange={(safeToUse) => setFieldValue('safeToUse', safeToUse)}
      />
      <Button title="Save" onPress={() => formik.handleSubmit()} />
      <Skiptype controller={skiptype} />
    </View>
  );
}

import { setPath } from './paths';
import type { FormAdapter } from './types';

/** Use a plain `useState` object as the form. */
export function fromState<T extends object>(
  values: T,
  setValues: (update: (previous: T) => T) => void,
): FormAdapter {
  return {
    getValues: () => values,
    setValue: (path: string, value: unknown) =>
      setValues((previous) => setPath(previous, path, value)),
  };
}

/** Use the result of Formik's `useFormik` or `useFormikContext`. */
export function fromFormik(formik: {
  readonly values: unknown;
  setFieldValue(path: string, value: unknown): unknown;
}): FormAdapter {
  return {
    getValues: () => formik.values,
    setValue: (path: string, value: unknown) => void formik.setFieldValue(path, value),
  };
}

/** Use a form from TanStack Form's `useForm`. */
export function fromTanStack(form: {
  readonly state: { readonly values: unknown };
  // biome-ignore lint/suspicious/noExplicitAny: TanStack's paths are deeply typed literals.
  setFieldValue(path: any, value: any): unknown;
}): FormAdapter {
  return {
    getValues: () => form.state.values,
    setValue: (path: string, value: unknown) => void form.setFieldValue(path, value),
  };
}

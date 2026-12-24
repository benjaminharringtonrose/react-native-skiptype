---
name: add-field-type
description: Add or change a type of form field that Skiptype can fill, such as a duration, phone number or date range. Use when a schema type is skipped, or when a value is converted, shown or edited wrongly.
---

# Add a field type

A type crosses the whole library. Miss one place and it fails without an error.

1. `src/core/types.ts`: add it to `FieldType`.
2. `src/core/fields.ts`: recognize it in `typeOf`. Zod sometimes describes a type only by a pattern.
3. `src/core/values.ts`: convert it in `coerce`. Return `undefined` if it doesn't fit. If the form
   holds something other than text, a number or a boolean, extend `toFormValue` and `fromFormValue`
   too, or undo and "Replaces your answer" break.
4. `src/core/prompt.ts`: say how to write it in `SYSTEM_PROMPT`. Values travel as text.
5. `src/server.ts`: add it to `TYPES`, or the handler refuses the request.
6. `src/ui/review.tsx`: make sure `Editor` can edit it.
7. `src/engines/keyword.ts`: add a rule if a simple one exists.
8. Tests in `fields`, `values`, `reply` and `ui`, and a row in the table in `docs/guide/forms.md`.

Older servers refuse unknown types, so mention in the changeset that servers update first.

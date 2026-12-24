import { type JSX, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatValue,
  fromState,
  SkiptypeBar,
  type SkiptypeController,
  useSkiptypeState,
  useSuggestion,
} from 'react-native-skiptype';
import type { z } from 'zod';
import { usePalette } from '../theme';
import { Card, ChoiceRow, NumberRow, Screen, SwitchRow, styles as shared, TextRow } from './parts';
import { expenseSchema, TRY } from './schemas';
import { useExample } from './use-example';

type Expense = Partial<z.infer<typeof expenseSchema>>;

/** Answers appear under their fields to be checked, with no sheet. */
export function ExpenseScreen(): JSX.Element {
  const [expense, setExpense] = useState<Expense>({});
  const skiptype = useExample({
    schema: expenseSchema,
    form: fromState(expense, setExpense),
    review: true,
  });

  return (
    <Screen
      controller={skiptype}
      about="Has its own way to check answers: each appears under its field, and nothing opens."
      say={TRY.expense}
      onClear={() => setExpense({})}
      bar={
        <View style={styles.bar}>
          <UseAnswers controller={skiptype} />
          <SkiptypeBar controller={skiptype} />
        </View>
      }
    >
      <Card>
        <TextRow
          label="Merchant"
          value={expense.merchant}
          onChange={(merchant) => setExpense({ ...expense, merchant })}
        />
        <Heard controller={skiptype} path="merchant" />
        <NumberRow
          label="Amount"
          value={expense.amount}
          onChange={(amount) => setExpense({ ...expense, amount })}
        />
        <Heard controller={skiptype} path="amount" />
        <TextRow
          label="Date"
          placeholder="YYYY-MM-DD"
          value={expense.date}
          onChange={(date) => setExpense({ ...expense, date })}
        />
        <Heard controller={skiptype} path="date" />
      </Card>
      <Card>
        <ChoiceRow
          label="Category"
          options={expenseSchema.shape.category.unwrap().options}
          value={expense.category}
          onToggle={(option, on) => setExpense({ ...expense, category: on ? option : undefined })}
        />
        <Heard controller={skiptype} path="category" />
        <SwitchRow
          label="Billable"
          value={expense.billable}
          onChange={(billable) => setExpense({ ...expense, billable })}
        />
        <Heard controller={skiptype} path="billable" />
        <TextRow
          label="Description"
          value={expense.description}
          onChange={(description) => setExpense({ ...expense, description })}
        />
        <Heard controller={skiptype} path="description" />
      </Card>
    </Screen>
  );
}

/** What was heard for one field. Only this renders when that changes. */
function Heard({
  controller,
  path,
}: {
  controller: SkiptypeController;
  path: string;
}): JSX.Element | null {
  const theme = usePalette();
  const suggestion = useSuggestion(controller, path);
  const applied = useSkiptypeState(controller, (state) => state.status === 'applied');
  if (!suggestion || applied) return null;
  const { field, value, evidence, included, issue } = suggestion;
  const answer = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : formatValue(value, field);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={`Use ${answer} for ${field.label}`}
      accessibilityState={{ checked: included }}
      onPress={() => controller.include(path, !included)}
      style={[
        styles.heard,
        { backgroundColor: theme.sunken, borderColor: included ? theme.accent : 'transparent' },
      ]}
    >
      <Text style={[styles.answer, { color: theme.text }]}>{answer}</Text>
      <Text style={[styles.quote, { color: theme.muted }]}>
        {issue ?? (evidence ? `You said “${evidence.quote}”` : 'Tap to use')}
      </Text>
    </Pressable>
  );
}

function UseAnswers({ controller }: { controller: SkiptypeController }): JSX.Element | null {
  const theme = usePalette();
  const count = useSkiptypeState(controller, ({ status, paths, suggestions }) =>
    status === 'review' ? paths.filter((path) => suggestions[path]?.included).length : 0,
  );
  if (count === 0) return null;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => controller.apply()}
      style={({ pressed }) => [
        styles.use,
        { backgroundColor: theme.accent, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={[shared.chipText, { color: theme.onAccent }]}>
        {count === 1 ? 'Use 1 answer' : `Use ${count} answers`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { gap: 8 },
  heard: {
    borderWidth: 2,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginVertical: 8,
  },
  answer: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  quote: { fontSize: 14, lineHeight: 20 },
  use: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
});

import { type JSX, useState } from 'react';
import { fromState } from 'react-native-skiptype';
import type { z } from 'zod';
import { Card, ChoiceRow, ListRow, NumberRow, Screen, SwitchRow, TextRow, toggle } from './parts';
import { TRY, visitSchema } from './schemas';
import { useExample } from './use-example';

type Visit = Omit<z.infer<typeof visitSchema>, 'reason'> & { reason?: string };
const EMPTY: Visit = { symptoms: [], medicines: [], allergies: [] };

/** Asks for a check only when something looks off. */
export function VisitScreen(): JSX.Element {
  const [visit, setVisit] = useState(EMPTY);
  const skiptype = useExample({
    schema: visitSchema,
    form: fromState(visit, setVisit),
    review: 'flagged',
  });

  return (
    <Screen
      controller={skiptype}
      about="Fills the form at once, and asks you to check only when something looks off."
      say={TRY.visit}
      onClear={() => setVisit(EMPTY)}
    >
      <Card>
        <TextRow
          label="Reason for visit"
          value={visit.reason}
          onChange={(reason) => setVisit({ ...visit, reason })}
        />
        <ChoiceRow
          label="Symptoms"
          options={visitSchema.shape.symptoms.element.options}
          value={visit.symptoms}
          onToggle={(option, on) =>
            setVisit({ ...visit, symptoms: toggle(visit.symptoms, option, on) })
          }
        />
        <TextRow
          label="Started on"
          placeholder="YYYY-MM-DD"
          value={visit.since}
          onChange={(since) => setVisit({ ...visit, since })}
        />
        <NumberRow
          label="Pain level"
          value={visit.pain}
          onChange={(pain) => setVisit({ ...visit, pain })}
        />
        <NumberRow
          label="Temperature"
          value={visit.temperature}
          onChange={(temperature) => setVisit({ ...visit, temperature })}
        />
      </Card>
      <Card>
        <ListRow
          label="Medicines"
          value={visit.medicines}
          onChange={(medicines) => setVisit({ ...visit, medicines })}
        />
        <ListRow
          label="Allergies"
          value={visit.allergies}
          onChange={(allergies) => setVisit({ ...visit, allergies })}
        />
        <SwitchRow
          label="Smoker"
          value={visit.smoker}
          onChange={(smoker) => setVisit({ ...visit, smoker })}
        />
      </Card>
    </Screen>
  );
}

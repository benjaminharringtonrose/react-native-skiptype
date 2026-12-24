import { type JSX, useState } from 'react';
import { fromState } from 'react-native-skiptype';
import type { z } from 'zod';
import { Card, ChoiceRow, ListRow, NumberRow, Screen, SwitchRow, Tabs, TextRow } from './parts';
import { jobSchema, TRY } from './schemas';
import { useExample } from './use-example';

type Application = Omit<z.infer<typeof jobSchema>, 'fullName'> & { fullName?: string };
const EMPTY: Application = { skills: [] };

/** One form over three steps. Speaking on any step can fill all of them. */
export function JobScreen(): JSX.Element {
  const [step, setStep] = useState(1);
  const [job, setJob] = useState(EMPTY);
  // Above the steps, so nothing is lost when the step changes.
  const skiptype = useExample({ schema: jobSchema, form: fromState(job, setJob) });

  return (
    <Screen
      controller={skiptype}
      about="One form over three steps. Whatever step you’re on, speaking fills them all."
      say={TRY.job}
      onClear={() => setJob(EMPTY)}
    >
      <Tabs
        options={[
          [1, 'You'],
          [2, 'Experience'],
          [3, 'The job'],
        ]}
        value={step}
        onChange={setStep}
      />
      {step === 1 && (
        <Card>
          <TextRow
            label="Full name"
            value={job.fullName}
            onChange={(fullName) => setJob({ ...job, fullName })}
          />
          <TextRow
            label="Email"
            keyboard="email-address"
            value={job.email}
            onChange={(email) => setJob({ ...job, email })}
          />
          <TextRow
            label="Phone"
            keyboard="phone-pad"
            value={job.phone}
            onChange={(phone) => setJob({ ...job, phone })}
          />
          <TextRow
            label="Website"
            keyboard="url"
            value={job.website}
            onChange={(website) => setJob({ ...job, website })}
          />
        </Card>
      )}
      {step === 2 && (
        <Card>
          <NumberRow
            label="Years of experience"
            value={job.experience}
            onChange={(experience) => setJob({ ...job, experience })}
          />
          <ListRow
            label="Skills"
            value={job.skills}
            onChange={(skills) => setJob({ ...job, skills })}
          />
        </Card>
      )}
      {step === 3 && (
        <Card>
          <ChoiceRow
            label="Role"
            options={jobSchema.shape.role.unwrap().options}
            value={job.role}
            onToggle={(option, on) => setJob({ ...job, role: on ? option : undefined })}
          />
          <NumberRow
            label="Expected salary"
            value={job.salary}
            onChange={(salary) => setJob({ ...job, salary })}
          />
          <SwitchRow
            label="Remote work"
            value={job.remote}
            onChange={(remote) => setJob({ ...job, remote })}
          />
          <TextRow
            label="Start date"
            placeholder="YYYY-MM-DD"
            value={job.startDate}
            onChange={(startDate) => setJob({ ...job, startDate })}
          />
        </Card>
      )}
    </Screen>
  );
}

import type { FieldOverrides } from 'react-native-skiptype';
import { z } from 'zod';

/** One schema validates the form and tells Skiptype what to listen for. */
export const visitSchema = z.object({
  customer: z.string().min(1, 'Who is it for?'),
  make: z.string().min(1, 'Which make?'),
  model: z.string().optional(),
  serialNumber: z.string().optional().describe('Letters and digits, often spelled out'),
  work: z.array(z.enum(['service', 'repair', 'flue_check', 'part_replaced'])),
  pressure: z.number().min(0).max(4, 'Over 4 bar can’t be right').optional().describe('In bar'),
  hours: z.number().min(0).max(24).optional().describe('Time on site'),
  safeToUse: z.boolean().optional(),
  nextVisit: z.iso.date().optional(),
  notes: z.string().optional(),
});

export type Visit = z.infer<typeof visitSchema>;

export const WORK_LABELS: Record<Visit['work'][number], string> = {
  service: 'Service',
  repair: 'Repair',
  flue_check: 'Flue check',
  part_replaced: 'Part replaced',
};

/** What the engine is told on top of the schema. "How it works" shows the same. */
export const FIELD_OVERRIDES: FieldOverrides = {
  work: { label: 'Work done', optionLabels: WORK_LABELS },
};
export const INSTRUCTIONS = 'A heating engineer describes a visit to service a boiler.';

import { z } from 'zod';

export const visitSchema = z.object({
  customer: z.string().min(1, 'Who is it for?'),
  work: z.array(z.enum(['service', 'repair', 'flue_check'])).min(1, 'What did you do?'),
  hours: z.number().positive().max(24).optional().describe('Time on site'),
  safeToUse: z.boolean().optional(),
  nextVisit: z.iso.date().optional(),
});

export type Visit = z.infer<typeof visitSchema>;

export const workLabels: Record<Visit['work'][number], string> = {
  service: 'Service',
  repair: 'Repair',
  flue_check: 'Flue check',
};

/** An empty form. Unanswered fields are left out, not set to `false` or `0`. */
export const emptyVisit: Visit = { customer: '', work: [] };

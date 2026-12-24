import { z } from 'zod';

export const profileSchema = z.object({
  name: z.string().min(1, 'What’s your name?'),
  interests: z.array(z.enum(['music', 'sport', 'live_events'])).min(1, 'Pick at least one'),
  age: z.int().min(18, 'You must be 18 or over').max(120).optional(),
  newsletter: z.boolean().optional().describe('Wants news by email'),
  startDate: z.iso.date().optional(),
});

export type Profile = z.infer<typeof profileSchema>;

export const interestLabels: Record<Profile['interests'][number], string> = {
  music: 'Music',
  sport: 'Sport',
  live_events: 'Live events',
};

/** An empty form. Unanswered fields are left out, not set to `false` or `0`. */
export const emptyProfile: Profile = { name: '', interests: [] };

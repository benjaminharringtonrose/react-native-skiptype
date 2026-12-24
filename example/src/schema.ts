import type { FieldOverrides } from 'react-native-skiptype';
import { z } from 'zod';

/** One schema validates the form and tells Skiptype what to listen for. */
export const profileSchema = z.object({
  firstName: z.string().min(1, 'What’s your first name?'),
  lastName: z.string().min(1, 'What’s your last name?'),
  email: z.email('That doesn’t look like an email address').optional(),
  phone: z.string().optional().describe('Digits, often said one by one'),
  age: z.int().min(18, 'You must be 18 or over').max(120).optional().describe('In years'),
  city: z.string().optional().describe('Where they live now'),
  interests: z.array(z.enum(['music', 'sport', 'travel', 'food', 'live_events'])),
  newsletter: z.boolean().optional().describe('Wants news by email'),
  startDate: z.iso.date().optional(),
  about: z.string().optional().describe('Anything else they say about themselves'),
});

export type Profile = z.infer<typeof profileSchema>;

export const INTEREST_LABELS: Record<Profile['interests'][number], string> = {
  music: 'Music',
  sport: 'Sport',
  travel: 'Travel',
  food: 'Food',
  live_events: 'Live events',
};

/** What the engine is told on top of the schema. "How it works" shows the same. */
export const FIELD_OVERRIDES: FieldOverrides = {
  interests: { optionLabels: INTEREST_LABELS },
  about: { label: 'About you' },
};
export const INSTRUCTIONS = 'Someone is signing up and describes themselves.';

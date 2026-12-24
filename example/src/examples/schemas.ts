import { z } from 'zod';

/** Kept apart from the screens, so that the library's tests can read them too. */

export const tableSchema = z.object({
  name: z.string().min(1, 'Whose name is it under?'),
  guests: z.int().min(1).max(12, 'We seat up to 12 people').optional(),
  // The hint makes it a day ahead, so "April 3rd" needs no year.
  date: z.iso.date().optional().describe('The day of the reservation'),
  time: z.iso.time({ precision: -1 }).optional(),
  seating: z.enum(['indoors', 'outdoors', 'bar']).optional(),
  occasion: z.enum(['birthday', 'anniversary', 'business']).optional(),
  highChair: z.boolean().optional(),
  requests: z.string().optional().describe('Anything the restaurant should know'),
});

export const pizzaSchema = z.object({
  size: z.enum(['small', 'medium', 'large', 'extra_large']).optional(),
  crust: z.enum(['thin', 'classic', 'stuffed']).optional(),
  toppings: z.array(z.enum(['mushrooms', 'olives', 'onions', 'peppers', 'ham', 'extra_cheese'])),
  quantity: z.int().min(1).max(10, 'Up to 10 at a time').optional(),
  address: z.object({
    street: z.string().optional(),
    city: z.string().optional(),
    postcode: z.string().optional(),
  }),
  payment: z.enum(['cash', 'card']).optional(),
  cardNumber: z.string().optional(),
  leaveAtDoor: z.boolean().optional(),
});

export const expenseSchema = z.object({
  merchant: z.string().min(1, 'Who was paid?').describe('The shop or company'),
  amount: z.number().positive().optional().describe('The total, in dollars'),
  category: z.enum(['meals', 'travel', 'hotel', 'supplies', 'software']).optional(),
  date: z.iso.date().optional(),
  billable: z.boolean().optional().describe('The client pays for it'),
  description: z.string().optional(),
});

export const visitSchema = z.object({
  reason: z.string().min(1, 'What brings you in?').meta({ title: 'Reason for visit' }),
  symptoms: z.array(z.enum(['fever', 'cough', 'headache', 'nausea', 'tiredness'])),
  pain: z
    .int()
    .min(0)
    .max(10, 'Between 0 and 10, please')
    .optional()
    .meta({ title: 'Pain level' })
    .describe('From 0 to 10'),
  temperature: z.number().min(90).max(110).optional().describe('In Fahrenheit'),
  since: z.iso.date().optional().meta({ title: 'Started on' }),
  medicines: z.array(z.string()),
  allergies: z.array(z.string()),
  smoker: z.boolean().optional(),
});

export const jobSchema = z.object({
  fullName: z.string().min(1, 'What’s your name?'),
  email: z.email('That doesn’t look like an email address').optional(),
  phone: z.string().optional(),
  role: z.enum(['designer', 'developer', 'manager', 'support']).optional(),
  experience: z.int().min(0).max(60).optional().meta({ title: 'Years of experience' }),
  salary: z.int().min(0).optional().meta({ title: 'Expected salary' }).describe('Per year'),
  remote: z.boolean().optional().meta({ title: 'Remote work' }),
  skills: z.array(z.string()),
  startDate: z.iso.date().optional(),
  website: z.url().optional(),
});

/** What each form suggests saying. The library's tests check that both sentences work, in order. */
export const TRY = {
  profile: [
    'My first name is Ann, my last name is Lee, I’m 34 years old, and I like music and travel.',
    'Change the city to Austin, and add food.',
  ],
  table: [
    'My name is Ann Lee, 4 guests, tomorrow at 7 pm, outdoors, and we need a high chair.',
    'Make that 6 guests, at quarter past 8 pm, and no high chair.',
  ],
  pizza: [
    'Extra large with olives and ham. Quantity is 2. The street is 12 Main Street. The city is Austin.',
    'Take off the ham, add onions, and leave it at the door.',
  ],
  expense: [
    'The merchant is Corner Cafe, the amount is 23 dollars and 50 cents, meals, yesterday, billable.',
    'The amount is 32, and it’s not billable.',
  ],
  visit: [
    'I have a fever and a cough. It started three days ago. Pain level is 6. Allergies are penicillin and nuts.',
    'The pain level is 11.',
  ],
  job: [
    'My name is Ann Lee, and I’m a designer with 7 years of experience. My skills are Figma and TypeScript.',
    'Add public speaking to my skills, and I want to work remotely.',
  ],
} as const;

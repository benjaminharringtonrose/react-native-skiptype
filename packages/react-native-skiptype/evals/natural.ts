import type { Case } from './cases';

export interface NaturalCase extends Case {
  /** One of the example app's forms. */
  readonly form: 'profile' | 'table' | 'pizza' | 'expense' | 'visit' | 'job';
}

/** Thursday, December 24, 2026. */
export const TODAY: string = '2026-12-24';

const say = (
  form: NaturalCase['form'],
  said: string,
  expected: Case['expected'],
  values?: Case['values'],
): NaturalCase => ({ form, said, expected, ...(values && { values }) });

/**
 * The way people really talk, mostly without naming the fields. Written before the engines
 * were tuned on them. Only the even ones were used for tuning, so score the odd ones apart.
 */
export const natural: readonly NaturalCase[] = [
  say('profile', 'Hi, I’m Maria Santos, I live in Denver and I’m 29.', {
    firstName: 'Maria',
    lastName: 'Santos',
    city: 'Denver',
    age: 29,
  }),
  say('profile', 'I’m Kevin, I just turned 41, and I love cooking and eating good food.', {
    firstName: 'Kevin',
    age: 41,
    interests: ['food'],
  }),
  say('profile', 'We moved to Seattle last year. Please don’t send me any emails.', {
    city: 'Seattle',
    newsletter: false,
  }),
  say('profile', 'You can reach me at 555 010 0199, and yeah, sign me up for the newsletter.', {
    phone: '555 010 0199',
    newsletter: true,
  }),
  say('profile', 'I can start tomorrow. I’m really into concerts and travel.', {
    startDate: '2026-12-25',
    interests: ['travel'],
  }),
  say('profile', 'My brother lives in Boston, but I’m in Portland.', { city: 'Portland' }),
  say('profile', 'Let me think about it, I’m not sure what to put here.', {}),
  say('table', 'Hi, could I get a table for five tomorrow at 8 pm? It’s under Patel.', {
    name: 'Patel',
    guests: 5,
    date: '2026-12-25',
    time: '20:00',
  }),
  say('table', 'There will be six of us, and we’d like to sit outside.', {
    guests: 6,
    seating: 'outdoors',
  }),
  say('table', 'It’s my wife’s birthday, so a quiet corner would be lovely.', {
    occasion: 'birthday',
    requests: 'a quiet corner',
  }),
  say('table', 'Just the two of us, today at 7:30 pm, at the bar is fine.', {
    guests: 2,
    date: '2026-12-24',
    time: '19:30',
    seating: 'bar',
  }),
  say('table', 'We’re bringing a baby, so we’ll need a high chair. The name is Olsen.', {
    name: 'Olsen',
    highChair: true,
  }),
  say('table', 'Do you guys have parking?', {}),
  say('pizza', 'Can I get two large pizzas with mushrooms and extra cheese?', {
    size: 'large',
    quantity: 2,
    toppings: ['mushrooms', 'extra_cheese'],
  }),
  say('pizza', 'I’ll take a small one, thin crust, just onions, and I’ll pay cash.', {
    size: 'small',
    crust: 'thin',
    toppings: ['onions'],
    payment: 'cash',
  }),
  say('pizza', 'Deliver it to 48 Oak Avenue in Madison, and just leave it at the door.', {
    'address.street': '48 Oak Avenue',
    'address.city': 'Madison',
    leaveAtDoor: true,
  }),
  say(
    'pizza',
    'Actually, skip the ham and give me peppers.',
    { toppings: ['peppers'] },
    {
      toppings: ['ham'],
    },
  ),
  say('pizza', 'We’re at 9 Pine Street, Dover, 19901.', {
    'address.street': '9 Pine Street',
    'address.city': 'Dover',
    'address.postcode': '19901',
  }),
  say('pizza', 'Give me a second, I’m asking the kids what they want.', {}),
  say('expense', 'I spent 42 dollars on lunch at Rosie’s Diner yesterday.', {
    merchant: 'Rosie’s Diner',
    amount: 42,
    category: 'meals',
    date: '2026-12-23',
  }),
  say('expense', 'Taxi to the airport, 38 bucks, the client is paying for it.', {
    amount: 38,
    category: 'travel',
    billable: true,
  }),
  say('expense', 'Bought printer paper at Office Barn for 19 dollars and 99 cents today.', {
    merchant: 'Office Barn',
    amount: 19.99,
    category: 'supplies',
    date: '2026-12-24',
  }),
  say('expense', 'Two nights at the Harbor Hotel, 310 dollars, and don’t bill the client.', {
    merchant: 'Harbor Hotel',
    amount: 310,
    category: 'hotel',
    billable: false,
  }),
  say('expense', 'I lost the receipt, so I don’t know how much it was.', {}),
  say('visit', 'I’ve been coughing for a while and my head hurts, about a 7 out of 10.', {
    symptoms: ['cough', 'headache'],
    pain: 7,
  }),
  say('visit', 'I feel sick to my stomach and really tired. It started two days ago.', {
    symptoms: ['nausea', 'tiredness'],
    since: '2026-12-22',
  }),
  say('visit', 'My temperature was 101.5 this morning. I take ibuprofen.', {
    temperature: 101.5,
    medicines: ['ibuprofen'],
  }),
  say('visit', 'I’m allergic to peanuts and I don’t smoke.', {
    allergies: ['peanuts'],
    smoker: false,
  }),
  say('visit', 'I quit smoking a while ago, and my son has a fever.', {}),
  say('visit', 'I’m here because my knee hurts when I run.', {
    reason: 'my knee hurts when I run',
  }),
  say('job', 'I’m Dana Fox, I’ve been a developer for 12 years.', {
    fullName: 'Dana Fox',
    role: 'developer',
    experience: 12,
  }),
  say('job', 'I’m looking for around 90 thousand a year, and I’d rather work from home.', {
    salary: 90000,
    remote: true,
  }),
  say('job', 'I know Python and SQL pretty well.', { skills: ['Python', 'SQL'] }),
  say('job', 'I manage a team of 8, and I can start in two weeks.', {
    role: 'manager',
    startDate: '2027-01-07',
  }),
  say('job', 'I need to be in the office, remote doesn’t work for me.', { remote: false }),
  say('job', 'My last company had 200 people and paid badly.', {}),
];

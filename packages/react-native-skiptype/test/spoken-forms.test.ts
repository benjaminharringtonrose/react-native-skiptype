import { z } from 'zod';
import {
  createKeywordEngine,
  createSkiptype,
  type Engine,
  getFields,
  type RawExtraction,
} from '../src/core';
import type { SkiptypeOptions } from '../src/core/controller';
import { toIsoDate } from '../src/core/values';
import { createMockEngine, createMockForm, createMockVoice, speak } from '../src/testing';

/** What ends up in an empty form, from the microphone to `setValue`. */
async function fill(schema: SkiptypeOptions['schema'], said: string, reply?: RawExtraction) {
  const voice = createMockVoice();
  const form = createMockForm({});
  const engine: Engine = reply ? createMockEngine(reply) : createKeywordEngine();
  await speak(createSkiptype({ schema, form, voice, engine }), voice, said);
  return form.values;
}

type Cases = ReadonlyArray<readonly [said: string, written: Record<string, unknown>]>;
const form = (name: string, schema: z.ZodType, cases: Cases) =>
  describe(name, () => {
    it.each(cases)('%s', async (said, written) => {
      expect(await fill(schema as SkiptypeOptions['schema'], said)).toEqual(written);
    });
  });

const text = z.string().optional();
const number = z.number().optional();
const yes = z.boolean().optional();

form('sign-up: names', z.object({ firstName: text, lastName: text, city: text, company: text }), [
  ['First name is, let me think, Tom', { firstName: 'Tom' }],
  ['My first name is uh Ann', { firstName: 'Ann' }],
  ['First name is Ann, um, last name is Lee, thanks', { firstName: 'Ann', lastName: 'Lee' }],
  ['last name is lee please', { lastName: 'lee' }],
  ['First name is Tom, no wait, Tim', { firstName: 'Tim' }],
  ['first name is tom no sorry tim', { firstName: 'tim' }],
  ['First name is Tom, I mean Tim, last name is Lee.', { firstName: 'Tim', lastName: 'Lee' }],
  ['The first name was Tom, sorry, not Tom, it was Tim.', { firstName: 'Tim' }],
  ['Last name is Smyth, spelled S M Y T H', { lastName: 'Smyth' }],
  ['last name is smith spelled s m y t h', { lastName: 'smyth' }],
  ['Last name is Smith, that’s S-M-Y-T-H.', { lastName: 'Smyth' }],
  ['First name is not Ann', {}],
  ['My first name isn’t Ann', {}],
  ['Last name is I don’t know', {}],
  ['The company is, I’m not sure', {}],
  ['Company is none of your business', {}],
  ['The city is St. Louis.', { city: 'St. Louis' }],
  ['Last name is St. John, city is Ft. Worth', { lastName: 'St. John', city: 'Ft. Worth' }],
  ['City is Austin and I work at a company called Acme.', { city: 'Austin', company: 'Acme' }],
  ['My city is Austin and my company is Acme.', { city: 'Austin', company: 'Acme' }],
  ['Company is Johnson and Sons.', { company: 'Johnson and Sons' }],
  ['What is the city?', {}],
  ['First name is Zoë, last name is O’Neil-Núñez', { firstName: 'Zoë', lastName: 'O’Neil-Núñez' }],
]);

form('a name next to other names', z.object({ name: text, companyName: text, petName: text }), [
  ['The company name is Acme', { companyName: 'Acme' }],
  ['Company name is Acme and my name is Ann', { companyName: 'Acme', name: 'Ann' }],
  ['My name is Ann. My pet name is Rex.', { name: 'Ann', petName: 'Rex' }],
]);

form(
  'sign-up: contact details',
  z.object({
    email: z.email().optional(),
    phone: text,
    website: z.url().optional(),
    zipCode: text,
    age: z.int().min(18).max(120).optional(),
  }),
  [
    ['Phone is 555-010-0199', { phone: '555-010-0199' }],
    ['My phone number is 555 010 0199.', { phone: '555 010 0199' }],
    ['phone is five five five oh one zero oh one nine nine', { phone: '5550100199' }],
    ['Phone is double five five, zero one zero, zero one double nine', { phone: '5550100199' }],
    ['phone 555 010 0199 age 34', { phone: '555 010 0199', age: 34 }],
    ['Phone (555) 010-0199.', { phone: '(555) 010-0199' }],
    ['Phone is 555, 010, 0199', { phone: '555 010 0199' }],
    ['Phone is plus four four seven seven double zero nine hundred', {}],
    ['Phone is +44 7700 900123.', { phone: '+44 7700 900123' }],
    ['Zip code is 02134', { zipCode: '02134' }],
    ['zip code is oh two one three four', { zipCode: '02134' }],
    ['website is big hotel dot com', { website: 'https://bighotel.com' }],
    ['My website is example dot com', { website: 'https://example.com' }],
    ['Website is www.example.com', { website: 'https://www.example.com' }],
    ['Website is https://example.com/about.', { website: 'https://example.com/about' }],
    ['My email is down at 5.30', {}],
    ['I’m thirty-four, my age is thirty four', { age: 34 }],
    ['age is 34 no 35', { age: 35 }],
    ['My age is 34, sorry, 35.', { age: 35 }],
    ['age is seventeen', {}],
    ['My age is none of your business', {}],
  ],
);

form(
  'consent',
  z.object({ newsletter: yes, smsUpdates: yes, over18: yes.meta({ title: 'Over 18' }) }),
  [
    ['Yes to the newsletter', { newsletter: true }],
    ['I don’t want the newsletter', { newsletter: false }],
    ['I do not want to get the newsletter', { newsletter: false }],
    ['Please don’t ever send me the newsletter.', { newsletter: false }],
    ['Newsletter, no thanks', { newsletter: false }],
    ['Newsletter: no.', { newsletter: false }],
    ['newsletter is off', { newsletter: false }],
    ['I’d rather not have the newsletter', { newsletter: false }],
    ['Newsletter yes, SMS updates no', { newsletter: true, smsUpdates: false }],
    ['No newsletter, but I want the SMS updates', { newsletter: false, smsUpdates: true }],
    ['I don’t live here. Send me the newsletter.', { newsletter: true }],
    ['I hate the newsletter', { newsletter: false }],
    ['Can you send me the newsletter?', { newsletter: true }],
    ['The newsletter is broken', {}],
    ['newsletter no sms updates yes', { smsUpdates: true }],
    ['I want the newsletter, no SMS updates', { newsletter: true, smsUpdates: false }],
    ['What is the newsletter about?', {}],
    ['I’m not sure about the newsletter', {}],
  ],
);

form(
  'checkout',
  z.object({
    quantity: z.int().optional(),
    price: number,
    discount: number,
    size: z.enum(['S', 'M', 'L', 'XL']).optional(),
    color: z.enum(['black', 'white', 'grey']).optional(),
    address: text,
  }),
  [
    ['Price is 1,250', { price: 1250 }],
    ['Price is $1,250.50.', { price: 1250.5 }],
    ['The price is two thousand five hundred', { price: 2500 }],
    ['price is one hundred and twenty', { price: 120 }],
    ['price is 2 million', { price: 2_000_000 }],
    ['price is 5k', { price: 5000 }],
    ['price is 3 point 5', { price: 3.5 }],
    ['price is three point two five', { price: 3.25 }],
    ['Price is .5', { price: 0.5 }],
    ['Price is 42 dollars and 50 cents', { price: 42.5 }],
    ['price is two and a half thousand', { price: 2500 }],
    ['price is one million two hundred thousand', { price: 1_200_000 }],
    ['price is twenty four hundred', { price: 2400 }],
    ['Price is 10 to 12', {}],
    ['Price is ten or twelve', {}],
    ['Quantity is a dozen', { quantity: 12 }],
    ['Quantity is 2.5', {}],
    ['Discount is ten percent', { discount: 10 }],
    ['Discount is 1/2', {}],
    ['Size is M', { size: 'M' }],
    ['It’s a large box, I’m sure, and I’ll take it in size L', { size: 'L' }],
    ['I like it, but not in black. Color is white.', { color: 'white' }],
    ['Not black', {}],
    ['black, no, white', { color: 'white' }],
    ['address is 12 Main Street, Apt 4, Austin.', { address: '12 Main Street, Apt 4, Austin' }],
    ['Address is 12 Main St. Apt 4', { address: '12 Main St. Apt 4' }],
    ['Address is 12 Main Street, quantity is 2', { address: '12 Main Street', quantity: 2 }],
  ],
);

form(
  'shipping and billing',
  z.object({
    shipping: z.object({ city: text, state: z.enum(['IN', 'OR', 'TX', 'ME', 'HI']).optional() }),
    billing: z.object({ city: text, state: z.enum(['IN', 'OR', 'TX', 'ME', 'HI']).optional() }),
  }),
  [
    [
      'Shipping city is Austin, billing city is Boston',
      { shipping: { city: 'Austin' }, billing: { city: 'Boston' } },
    ],
    ['Hi, it’s me, I live in Austin or near it', {}],
    [
      'Shipping state is TX and billing state is OR',
      { shipping: { state: 'TX' }, billing: { state: 'OR' } },
    ],
  ],
);

form(
  'booking',
  z.object({
    guests: z.int().optional(),
    nights: z.int().optional(),
    checkIn: z.iso.date().optional(),
    checkOut: z.iso.date().optional(),
    startTime: z.iso.time({ precision: -1 }).optional(),
    endTime: z.iso.time({ precision: -1 }).optional(),
  }),
  [
    ['2 guests 3 nights', { guests: 2, nights: 3 }],
    ['guests 2 nights 3', { guests: 2, nights: 3 }],
    ['Two guests for three nights', { guests: 2, nights: 3 }],
    ['3 nights for the guests', { nights: 3 }],
    [
      'Check in is 2026-03-01, check out is 2026-03-04',
      { checkIn: '2026-03-01', checkOut: '2026-03-04' },
    ],
    [
      'Check in is March 1st 2026, check out is 4 March 2026',
      { checkIn: '2026-03-01', checkOut: '2026-03-04' },
    ],
    ['check in is the 1st of March 2026', { checkIn: '2026-03-01' }],
    ['Check in is February 30 2026', {}],
    ['Check in is 03/04/2026', {}],
    ['Start time is 9:30 p.m.', { startTime: '21:30' }],
    ['Start time is 9 a.m., end time is 5 p.m.', { startTime: '09:00', endTime: '17:00' }],
    ['start time is 9 am end time is 5:15 pm', { startTime: '09:00', endTime: '17:15' }],
    ['Start time is 9 or 10 am', {}],
    ['Start time is noon', { startTime: '12:00' }],
    ['start time is 12 am', { startTime: '00:00' }],
    ['Start time is 7 in the evening', { startTime: '19:00' }],
  ],
);

form(
  'support ticket',
  z.object({
    priority: z.enum(['low', 'medium', 'high']).optional(),
    severity: z.enum(['low', 'medium', 'high']).optional(),
    device: z.enum(['phone', 'other']).optional(),
    tags: z.array(z.enum(['login', 'billing', 'crash'])).optional(),
    details: text,
  }),
  [
    ['Priority is low, severity is high', { priority: 'low', severity: 'high' }],
    ['severity high priority low', { severity: 'high', priority: 'low' }],
    ['High priority and low severity', { priority: 'high', severity: 'low' }],
    ['It’s billing, not login', { tags: ['billing'] }],
    ['I don’t have a crash, just a login problem', { tags: ['login'] }],
    ['Everything except billing and login', {}],
    ['Details are it crashed. Then it came back.', { details: 'it crashed' }],
  ],
);

form(
  'health',
  z.object({ smoker: yes, symptoms: z.array(z.enum(['fever', 'cough'])).optional() }),
  [
    ['Not a smoker', { smoker: false }],
    ['She’s a non-smoker', { smoker: false }],
    ['I used to be a smoker', {}],
    ['I have a cough, no fever', { symptoms: ['cough'] }],
    ['cough no fever', { symptoms: ['cough'] }],
  ],
);

form(
  'medical and measurements',
  z.object({
    weight: number,
    height: number,
    temperature: number,
    children: z.int().optional(),
    birthYear: z.int().optional(),
    rating: z.int().optional(),
    allergies: z.array(z.string()).optional(),
  }),
  [
    ['Weight is one hundred fifty pounds', { weight: 150 }],
    ['Weight is one fifty', {}],
    ['Height is 5 foot 11', {}],
    ['Height is 5 feet 11 inches', {}],
    ['Height is 6\'2"', {}],
    ['Temperature is minus five', { temperature: -5 }],
    ['Temperature is -5', { temperature: -5 }],
    ['Temperature is 98.6 degrees', { temperature: 98.6 }],
    ['Birth year is nineteen ninety', { birthYear: 1990 }],
    ['birth year is nineteen eighty four', { birthYear: 1984 }],
    ['birth year is two thousand and four', { birthYear: 2004 }],
    ['Birth year is twenty oh one', { birthYear: 2001 }],
    ['I have no children', {}],
    ['No one is with the children', {}],
    ['Rating is 4 out of 5', { rating: 4 }],
    ['I give it a 4 out of 5 rating', { rating: 4 }],
    ['Weight is two and a half', { weight: 2.5 }],
    ['Allergies are nuts, milk and eggs', { allergies: ['nuts', 'milk', 'eggs'] }],
    ['Allergies are nuts, and, um, eggs', { allergies: ['nuts', 'eggs'] }],
  ],
);

form(
  'without punctuation, as browsers write it',
  z.object({
    firstName: text,
    lastName: text,
    email: z.email().optional(),
    phone: text,
    age: z.int().optional(),
    size: z.enum(['Small', 'Large', 'Extra large']).optional(),
    quantity: z.int().optional(),
    price: number,
    time: z.iso.time({ precision: -1 }).optional(),
    couponCode: text,
    billingAddress: text,
  }),
  [
    ['my name is ann lee', { firstName: 'ann', lastName: 'lee' }],
    ['My name’s Ann Lee, and my age is 34', { firstName: 'Ann', lastName: 'Lee', age: 34 }],
    ['my name is ann and my age is 34', { firstName: 'ann', age: 34 }],
    ['my name is ann lee my age is 34', { firstName: 'ann', lastName: 'lee', age: 34 }],
    // Where does the last name start?
    ['my name is mary ann lee', {}],
    ['my name is not ann', {}],
    ['My name is hard to spell', {}],
    ['i was born in 1990 age is 34', { age: 34 }],
    ['age is 18 or older', {}],
    ['age is forty something', {}],
    ['size extra large', { size: 'Extra large' }],
    ['extra large, no, small', { size: 'Small' }],
    ['quantity is not 3 it is 4', { quantity: 4 }],
    ['quantity is 3 not 4', { quantity: 3 }],
    ['quantity is not 3', {}],
    ['price is 20 cents', {}],
    ['time is quarter past 5 pm', { time: '17:15' }],
    ['time is half past nine am', { time: '09:30' }],
    ['time is quarter to 12 pm', { time: '11:45' }],
    ['time is ten to 5 pm', {}],
    ['time is 5 30 pm', { time: '17:30' }],
    ['time is nine fifteen am', { time: '09:15' }],
    ['time is after 5 pm', {}],
    [
      'my email is not ann at example dot com it is lee at example dot com',
      { email: 'lee@example.com' },
    ],
    ['phone number is area code 555 010 0199', { phone: '555 010 0199' }],
    ['coupon code is S A V E 2 0', { couponCode: 'SAVE20' }],
    ['billing address is the same as shipping', {}],
  ],
);

describe('what a model sends back', () => {
  const schema = z.object({
    name: text,
    email: z.email().optional(),
    website: z.url().optional(),
    amount: number,
    agree: yes,
    time: z.iso.time().optional(),
    likes: z.array(z.enum(['music', 'live_events', 'food'])).optional(),
    plan: z.enum(['Food & drink', 'Café', 'None']).optional(),
  });
  type Reply = readonly [string, unknown, string, unknown];
  it.each<Reply>([
    // Placeholders for "nothing said" are not answers.
    ['name', 'null', 'my name', undefined],
    ['name', 'N/A', 'my name', undefined],
    ['name', 'Not specified', 'my name', undefined],
    ['name', 'unknown', 'my name', undefined],
    ['name', 'None', 'my name is None', 'None'],
    ['name', 'I don’t know', 'I don’t know', undefined],
    // Numbers that only look finished.
    ['amount', '2 million', 'two million', 2_000_000],
    ['amount', '5k', '5k', 5000],
    ['amount', '1.5M', 'one and a half million', undefined],
    ['amount', '3 dozen', 'three dozen', 36],
    ['amount', '1.250,50', '1.250,50', undefined],
    ['amount', '−5', 'minus five', -5],
    ['amount', '50%', 'fifty percent', 50],
    // An address can't have spaces, and a site needs its scheme.
    ['email', 'ann lee@example.com', 'ann lee@example.com', 'annlee@example.com'],
    ['email', 'ann at example dot com', 'ann at example.com', 'ann@example.com'],
    ['email', 'ann@example.com.', 'ann@example.com', 'ann@example.com'],
    ['website', 'example.com', 'example.com', 'https://example.com'],
    // Spelled another way, but the same.
    ['time', '9:30', 'half past nine', '09:30'],
    ['time', '9:30 PM', 'nine thirty pm', '21:30'],
    ['likes', 'music, food', 'music, food', ['music', 'food']],
    ['likes', ['Live Events.'], 'live events', ['live_events']],
    ['plan', 'food and drink', 'food and drink', 'Food & drink'],
    ['plan', 'cafe', 'cafe', 'Café'],
    ['plan', 'None', 'none', 'None'],
    ['agree', 'Yes.', 'yes', true],
  ])('%s: %s, from “%s”', async (path, value, quote, written) => {
    const reply = { [path]: { value, quote } } as RawExtraction;
    expect((await fill(schema, `So, ${quote}, okay`, reply))[path]).toEqual(written);
  });

  it.each([
    ['私は東京に住んでいます', '東京'],
    ['我住在北京', '北京'],
    ['ฉันอยู่กรุงเทพ', 'กรุงเทพ'],
    ['나는 서울에 살아요', '서울'],
    ['Me llamo José', 'Jose\u0301'],
    ['me llamo Jose', 'José'],
    ['Straße is my street', 'strasse'],
    ['This is Ann Lee’s form', 'Ann Lee'],
    ['Ankara’da yaşıyorum', 'Ankara'],
  ])('finds the words in “%s”', async (said, value) => {
    expect(await fill(schema, said, { name: { value, quote: value } })).toEqual({ name: value });
  });

  it('finds digits that were grouped differently', async () => {
    const reply = { name: { value: '5550100199', quote: '5550100199' } };
    expect(await fill(schema, 'It’s 555-010-0199', reply)).toEqual({ name: '5550100199' });
    const amount = { amount: { value: 1250, quote: '1250' } };
    expect(await fill(schema, 'It’s 1,250', amount)).toEqual({ amount: 1250 });
  });
});

form(
  'labels that look like everyday words',
  z.object({
    age: z.int().optional(),
    notes: text,
    hobbies: text,
    services: z.array(z.enum(['cleaning', 'repairs'])).optional(),
  }),
  [
    ['age is not 3 it is 4', { age: 4 }],
    ['I am not sure about that', {}],
    ['note: ring the bell', { notes: 'ring the bell' }],
    ['my hobby is chess', { hobbies: 'chess' }],
    ['I need a repair', { services: ['repairs'] }],
  ],
);

/** Relative to today, as `toIsoDate` in `core/values.ts` writes it. */
const day = (offset: number): string => {
  const now = new Date();
  return toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset));
};
form(
  'days and times, in the ways people correct themselves',
  z.object({ date: z.iso.date().optional(), time: z.iso.time({ precision: -1 }).optional() }),
  [
    ['the day after tomorrow at 7 pm', { date: day(2), time: '19:00' }],
    ['date was the day before yesterday', { date: day(-2) }],
    ['date is in two weeks', { date: day(14) }],
    ['three days from now', { date: day(3) }],
    ['it was three days ago', { date: day(-3) }],
    ['date is a week ago', { date: day(-7) }],
    ['date is a week from today', { date: day(7) }],
    ['tonight at 8 pm', { date: day(0), time: '20:00' }],
    ['date is tomorrow, no, today', { date: day(0) }],
    ['date is not tomorrow', {}],
    ['date is tomorrow or Friday', {}],
    ['time is 7 pm, no, 8 pm', { time: '20:00' }],
    ['time is 7 pm, not 8 pm', { time: '19:00' }],
    ['time is 7 30 pm or 8 pm', {}],
  ],
);

form(
  'ages, without the word',
  z.object({
    age: z.int().optional(),
    name: text,
    guests: z.int().optional(),
    date: z.iso.date().optional(),
  }),
  [
    ['I’m 34 years old', { age: 34 }],
    ['i am thirty four years old', { age: 34 }],
    ['My son is 5 years old', {}],
    ['I’m 5 minutes away', {}],
    ['name is ann lee 4 guests tomorrow', { name: 'ann lee', guests: 4, date: day(1) }],
    ['name is ann lee tomorrow', { name: 'ann lee', date: day(1) }],
  ],
);

form(
  'jobs, bookings and expenses',
  z.object({
    fullName: text,
    website: z.url().optional(),
    city: text,
    requests: text,
    reason: text.meta({ title: 'Reason for visit' }),
    guests: z.int().optional(),
    amount: number,
    experience: z.int().optional().meta({ title: 'Years of experience' }),
    remote: yes.meta({ title: 'Remote work' }),
    detector: yes.meta({ title: 'Detector works' }),
    item: text,
    seating: z.enum(['indoors', 'outdoors', 'bar']).optional(),
    allergies: z.array(z.string()).optional(),
  }),
  [
    ['My name is Ann Lee', { fullName: 'Ann Lee' }],
    ['name is Lee for 4 guests', { fullName: 'Lee', guests: 4 }],
    ['I am 30 years old', {}],
    ['I’ve worked there for 5 years', {}],
    ['7 years of experience', { experience: 7 }],
    ['the detector doesn’t work', { detector: false }],
    ['item is iPhone 17 guests is 1', { item: 'iPhone 17', guests: 1 }],
    ['I want to work remotely', { remote: true }],
    ['website is example.com slash ann', { website: 'https://example.com/ann' }],
    ['change the city to Boston', { city: 'Boston' }],
    ['amount is 23 dollars 50', { amount: 23.5 }],
    ['amount is 23 dollars and 50 cents', { amount: 23.5 }],
    ['amount is 23 dollars 2 coffees', { amount: 23 }],
    ['amount is 45 dollars, sorry, 54 dollars', { amount: 54 }],
    ['amount is 45 plus 5 tip', {}],
    ['amount is 3 times 15', {}],
    ['amount is 1.250,99', {}],
    ['outdoors, or indoors if it rains', {}],
    ['indoors or something', { seating: 'indoors' }],
    ['allergies: none', {}],
    ['allergies are nuts and eggs', { allergies: ['nuts', 'eggs'] }],
    [
      'requests: a table by the window, and one of us is allergic to nuts',
      { requests: 'a table by the window, and one of us is allergic to nuts' },
    ],
    ['reason is my knee hurts', { reason: 'my knee hurts' }],
  ],
);

form(
  'medical, developer and loan forms',
  z.object({
    bloodType: z.enum(['A+', 'A-', 'B+', 'O+', 'O-']).optional(),
    smoker: yes,
    symptoms: text,
    languages: z.array(z.enum(['C', 'C++', 'C#', 'Go', 'Java'])).optional(),
    price: number,
    visits: z.enum(['weekly', 'never']).optional(),
    comments: text,
  }),
  [
    ['Blood type is A negative', { bloodType: 'A-' }],
    ['blood type is o plus', { bloodType: 'O+' }],
    ['My blood type is A+, thanks', { bloodType: 'A+' }],
    ['Blood type is A', {}],
    ['Blood type is B negative', {}],
    ['Blood type is A+, not a smoker', { bloodType: 'A+', smoker: false }],
    ['Symptoms are a cough and a fever', { symptoms: 'a cough and a fever' }],
    ['Languages are C sharp and Go', { languages: ['C#', 'Go'] }],
    ['I know C and Java', { languages: ['C', 'Java'] }],
    ['I know C++', { languages: ['C++'] }],
    ['I go to work', {}],
    ['Price is 12 grand', { price: 12000 }],
    ['Price is two hundred k', { price: 200000 }],
    ['Comments are never had a problem', { comments: 'never had a problem' }],
    ['I visit weekly', { visits: 'weekly' }],
  ],
);

form(
  'answers without punctuation',
  z.object({
    firstName: text,
    lastName: text,
    city: text,
    item: text,
    newsletter: yes,
    giftWrap: yes,
    colors: z.array(z.enum(['red', 'blue'])).optional(),
    size: z.enum(['large', 'extra_large']).optional(),
    pickUpTime: z.iso.time({ precision: -1 }).optional(),
    payment: z.enum(['cash', 'card']).optional(),
  }),
  [
    ['first name ann last name lee', { firstName: 'ann', lastName: 'lee' }],
    ['first name is ann last name’s lee', { firstName: 'ann', lastName: 'lee' }],
    ['my last name changed', {}],
    ['the item is a blue shirt', { item: 'a blue shirt' }],
    ['first name is Ann and send me the newsletter', { firstName: 'Ann', newsletter: true }],
    ['my city is St. Louis I don’t want the newsletter', { city: 'St. Louis', newsletter: false }],
    ['no gift wrap extra large', { giftWrap: false, size: 'extra_large' }],
    ['red but no blue gift wrap it', { colors: ['red'], giftWrap: true }],
    ['item is lamp pay by card', { item: 'lamp', payment: 'card' }],
    ['item is lamp at half past two pm', { item: 'lamp', pickUpTime: '14:30' }],
    ['item is the Big Red Box', { item: 'the Big Red Box' }],
    ['City is Rome. Actually, make that Milan.', { city: 'Milan' }],
    ['City is Rome. No, two bags.', { city: 'Rome' }],
  ],
);

it('reads parts of an address like any other field', async () => {
  const schema = z.object({ address: z.object({ city: text, zip: text }) });
  expect(await fill(schema, 'City is Rome, no, Milan. Zip is oh two one three nine.')).toEqual({
    address: { city: 'Milan', zip: '02139' },
  });
});

it('stays fast on long and repetitive speech', async () => {
  const schema = z.object({
    name: text,
    phone: text,
    age: z.int().optional(),
    agree: yes,
    start: z.iso.time().optional(),
    color: z.array(z.enum(['red', 'a'])).optional(),
  });
  const parts = [' ', 'a ', 'sorry, ', 'no ', 'one ', 'name is ', 'um ', 'a.', 'a dot ', '9 '];
  parts.push(
    'minus ',
    'age ',
    'agree ',
    'hundred ',
    'and ',
    'it’s ',
    'spelled a ',
    'red ',
    'a@',
    'phone is ',
    '! ',
    '!',
  );
  for (const part of parts) {
    const said = `name is ${part.repeat(Math.floor(5000 / part.length))}b`;
    const started = performance.now();
    await fill(schema, said);
    expect(performance.now() - started).toBeLessThan(1500);
  }
});

describe('reading the form', () => {
  it('tells fields with the same name apart', () => {
    const address = z.object({ city: z.string(), zip: z.string().meta({ title: 'ZIP' }) });
    const fields = getFields(z.object({ name: z.string(), home: address, work: address }));
    expect(fields.map((field) => field.label)).toEqual([
      'Name',
      'Home city',
      'Home ZIP',
      'Work city',
      'Work ZIP',
    ]);
  });

  it('never listens for a password unless asked to', () => {
    const schema = z.object({
      email: z.string(),
      password: z.string(),
      confirmPassword: z.string(),
      card: z.object({ cvv: z.string(), cvc: z.string(), securityCode: z.string() }),
    });
    expect(getFields(schema).map((field) => field.path)).toEqual(['email']);
    const asked = getFields(schema, { password: { label: 'Password' } });
    expect(asked.map((field) => field.path)).toEqual(['email', 'password']);
  });
});

describe('dates without a year', () => {
  const fields = getFields(
    z.object({
      departure: z.iso.date().optional().meta({ title: 'Departure date' }),
      returning: z.iso.date().optional().meta({ title: 'Return date' }),
      dateOfBirth: z.iso.date().optional(),
      guests: z.int().optional(),
    }),
  );
  const read = async (text: string, only = fields, today = '2026-06-15') => {
    const raw = await createKeywordEngine().extract(
      { fields: only, inputs: [{ id: 's', text }], values: {}, today },
      { signal: new AbortController().signal, onPartial() {} },
    );
    return Object.fromEntries(Object.entries(raw).map(([path, { value }]) => [path, value]));
  };

  it.each<[string, Record<string, unknown>]>([
    ['Departure date is April 3rd', { departure: '2027-04-03' }],
    ['Departure is September 3', { departure: '2026-09-03' }],
    ['departure is the 3rd of september', { departure: '2026-09-03' }],
    ['Departure is June 15th', { departure: '2026-06-15' }],
    ['Departure date is April 3rd, 2028', { departure: '2028-04-03' }],
    ['Departure date is July 3rd next year', { departure: '2027-07-03' }],
    ['Departure is July 3rd, no, July 4th', { departure: '2026-07-04' }],
    [
      'Departure is July 3rd, and the return is July 10th',
      { departure: '2026-07-03', returning: '2026-07-10' },
    ],
    ['Departure is July 3rd, 4 guests', { departure: '2026-07-03', guests: 4 }],
    ['Departure is July 3rd, 26', {}],
    ['Departure is July 3rd at 7 pm', { departure: '2026-07-03' }],
    // Birthdays are in the past, and nobody said which year.
    ['Date of birth is April 3rd', {}],
    ['My date of birth is April 3rd 1990', { dateOfBirth: '1990-04-03' }],
    // Not one certain day.
    ['Departure is July 3rd or 4th', {}],
    ['Departure is the 3rd or 4th of July', {}],
    ['Departure is July 3rd to 10th', {}],
    ['Departure is July 3-10', {}],
    ['Departure is after July 3rd', {}],
    ['Departure is not July 3rd', {}],
    ['Departure is June 31st', {}],
    ['Departure is February 29th', {}],
    ['The departure was April 3rd', {}],
    ['Departure is 3/4', {}],
  ])('%s', async (said, expected) => {
    expect(await read(said)).toEqual(expected);
  });

  it.each<[label: string, hint: string | undefined, filled: boolean]>([
    ['Start date', undefined, true],
    ['Check-in', undefined, true],
    ['Date', 'The day of the reservation', true],
    ['Next visit', undefined, true],
    ['Expiry date', undefined, true],
    ['Date', undefined, false],
    ['Last visit', undefined, false],
    ['Date of accident', undefined, false],
    ['Purchase date', undefined, false],
    ['Birthday', undefined, false],
    ['Started on', undefined, false],
  ])('%s (%s): %s', async (label, hint, filled) => {
    const field = { path: 'when', type: 'date' as const, label, ...(hint && { hint }) };
    const found = await read(`${label} is September 3rd`, [field]);
    expect(found).toEqual(filled ? { when: '2026-09-03' } : {});
    // With a year, it's certain for any field.
    expect(await read(`${label} is September 3rd, 2025`, [field])).toEqual({ when: '2025-09-03' });
  });

  it('is marked as a guess, so that a review shows it', async () => {
    const raw = await createKeywordEngine().extract(
      {
        fields,
        inputs: [{ id: 's', text: 'Departure is July 3rd' }],
        values: {},
        today: '2026-06-15',
      },
      { signal: new AbortController().signal, onPartial() {} },
    );
    expect(raw.departure).toMatchObject({ quote: 'July 3rd', sure: false });
  });
});

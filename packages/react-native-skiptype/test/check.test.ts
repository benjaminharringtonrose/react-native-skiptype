import type { Field, RawSuggestion } from '../src/core';
import { checkAnswers } from '../src/engines/check';

const FIELDS: Field[] = [
  { path: 'name', type: 'string', label: 'Name' },
  { path: 'notes', type: 'string', label: 'Notes' },
  { path: 'hours', type: 'number', label: 'Hours' },
  { path: 'date', type: 'date', label: 'Date' },
  { path: 'time', type: 'time', label: 'Time' },
  { path: 'remote', type: 'boolean', label: 'Remote work' },
  { path: 'topic', type: 'enum', label: 'Category', options: ['meals', 'travel'] },
  { path: 'likes', type: 'enum[]', label: 'Interests', options: ['music', 'food'] },
  { path: 'skills', type: 'string[]', label: 'Skills' },
];

const check = (
  text: string,
  path: string,
  answer: RawSuggestion,
  values: Record<string, unknown> = {},
  known: Record<string, RawSuggestion> = {},
) =>
  checkAnswers({ [path]: answer }, known, {
    fields: FIELDS,
    inputs: [{ id: 's', text }],
    values,
    today: '2026-01-31',
  })[path]?.value;

it.each<[string, string, string, unknown, unknown]>([
  ['It’s under Patel, please.', 'name', 'under Patel', 'Patel', 'Patel'],
  ['I was there for forty five minutes.', 'hours', 'forty five minutes', 0.75, 0.75],
  ['Lunch cost a bit.', 'topic', 'Lunch', 'meals', 'meals'],
  ['I’d rather work from home.', 'remote', 'work from home', true, true],
  ['I can’t work from home.', 'remote', 'work from home', false, false],
  ['I’m into concerts, mostly.', 'likes', 'concerts', ['music'], ['music']],
  [
    'I know Python and SQL pretty well.',
    'skills',
    'Python and SQL',
    ['Python', 'SQL'],
    ['Python', 'SQL'],
  ],
  // The rules read the date again, so a wrong one from the model doesn't matter.
  ['Let’s say tomorrow at 7 pm.', 'date', 'tomorrow', '2026-03-09', '2026-02-01'],
  ['Let’s say tomorrow at 7 pm.', 'time', '7 pm', '07:00', '19:00'],
])('keeps an answer that holds up: %s', (text, path, quote, value, expected) => {
  expect(check(text, path, { value, quote })).toEqual(expected);
});

it.each<[string, string, string, string, unknown]>([
  ['wasn’t said', 'It’s under Patel.', 'topic', 'birthday', 'meals'],
  ['has another number', 'It took two hours.', 'hours', 'two hours', 12],
  ['has two numbers', 'Between 1 and 5 hours.', 'hours', '1 and 5 hours', 5],
  ['has no number', 'We moved last year.', 'hours', 'last year', 2025],
  ['counts a thing', 'I’ll take a small one', 'hours', 'a small one', 1],
  ['has no date', 'Come back some day.', 'date', 'some day', '2026-02-01'],
  ['isn’t a name', 'The dog has got out, wait.', 'name', 'dog has got out', 'dog has got out'],
  ['has other words', 'It’s under Patel.', 'name', 'under Patel', 'Pattel'],
  ['is about someone else', 'My son likes concerts a lot.', 'likes', 'concerts', ['music']],
  ['isn’t sure', 'Maybe lunch, or something.', 'topic', 'lunch', 'meals'],
  ['says no', 'It wasn’t lunch this time.', 'topic', 'lunch', 'meals'],
  ['is a yes where they said no', 'I can’t work from home.', 'remote', 'work from home', true],
  ['is a no where they said yes', 'I work from home.', 'remote', 'work from home', false],
  [
    'is everything that was said',
    'Testing, testing, can you hear me?',
    'topic',
    'Testing, testing, can you hear me',
    'meals',
  ],
  ['is another name', 'It’s a Worcester, I think.', 'topic', 'Worcester', 'travel'],
  [
    'is about another field',
    'I should look at the notes first.',
    'topic',
    'look at the notes',
    'meals',
  ],
  ['has an item nobody said', 'I know Python really well.', 'skills', 'Python', ['Python', 'Java']],
])('drops an answer whose quote %s', (_, text, path, quote, value) => {
  expect(check(text, path, { value, quote })).toBeUndefined();
});

it('gives the same words to one field only', () => {
  const known = { name: { value: 'Halden', quote: 'Halden' } };
  const answer = { value: 'It’s a Halden', quote: 'It’s a Halden' };
  expect(check('It’s a Halden, thanks a lot.', 'notes', answer)).toBe('It’s a Halden');
  expect(check('It’s a Halden, thanks a lot.', 'notes', answer, {}, known)).toBeUndefined();
});

it('adds to a list, and never takes from it', () => {
  const answer = { value: ['Python'], quote: 'Python' };
  expect(check('I know Python too.', 'skills', answer, { skills: ['Figma'] })).toEqual([
    'Figma',
    'Python',
  ]);
});

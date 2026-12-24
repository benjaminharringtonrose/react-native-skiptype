import * as fc from 'fast-check';
import { z } from 'zod';
import { createKeywordEngine, createSkiptype, type Engine } from '../src/core';
import { joinAddresses } from '../src/core/address';
import { createMockEngine, createMockForm, createMockVoice, speak } from '../src/testing';

describe('joinAddresses', () => {
  it.each([
    ['my email is ann lee morris@example.com', 'my email is annleemorris@example.com'],
    ['My email is Ann Lee Morris at example.com.', 'My email is annleemorris@example.com.'],
    ['my email is annlee at example dot com', 'my email is annlee@example.com'],
    ['Email: ann dot lee at example dot co dot uk', 'Email: ann.lee@example.co.uk'],
    [
      'my email address is ann underscore lee 34 at g mail dot com',
      'my email address is ann_lee34@gmail.com',
    ],
    ['email me at ann lee @ example.com', 'email me at annlee@example.com'],
    ['my email is a l i at example dot com', 'my email is ali@example.com'],
    ['My email is Ann Lee, all one word, at example dot com', 'My email is annlee@example.com'],
    ['I’m Ann Lee, my email’s ann lee@example.com', 'I’m Ann Lee, my email’s annlee@example.com'],
    ['My email is José Núñez@example.com', 'My email is josénúñez@example.com'],
    [
      'my email is ann at example dot com, sorry, it’s ann lee at example dot com',
      'my email is ann@example.com, sorry, it’s annlee@example.com',
    ],
  ])('%s', (said, written) => expect(joinAddresses(said)).toBe(written));

  it.each([
    'My email is Ann.Lee@Example.com',
    // Which words belong to the address?
    'first name is Ann ann@example.com',
    'send me the newsletter by email yes ann@example.com',
    'my email is the usual, and I work at example.com',
    'my email and my name is Ann at example.com',
    'my email is ann thirty four at example.com',
    // No address at all.
    'I live at home and email is best',
    'We met at example.com',
    'My email is down at 5.30',
    'There is a dot in the middle',
  ])('leaves “%s” alone', (said) => expect(joinAddresses(said)).toBe(said));

  it.each([
    ['My website is Example dot com', 'My website is example.com'],
    ['www dot ann-lee dot co dot uk', 'www.ann-lee.co.uk'],
  ])('joins websites too: %s', (said, written) => expect(joinAddresses(said)).toBe(written));

  it('changes nothing the second time, and stays quick', async () => {
    const word = fc.constantFrom(
      'email',
      'is',
      'ann',
      'at',
      'dot',
      'com',
      '@',
      'sorry',
      'it’s',
      ',',
    );
    await fc.assert(
      fc.asyncProperty(fc.array(word, { maxLength: 30 }), async (words) => {
        const once = joinAddresses(words.join(' '));
        expect(joinAddresses(once)).toBe(once);
      }),
    );
    for (const part of ['email is ', 'a at a ', 'a dot ', 'at a a ', ' ', 'sorry ', '@']) {
      const start = performance.now();
      joinAddresses(`email is ${part.repeat(3000)}`);
      expect(performance.now() - start).toBeLessThan(500);
    }
  });
});

describe('a name, and an email address made of that name', () => {
  const schema = z.object({ firstName: z.string(), lastName: z.string(), email: z.email() });
  const empty = { firstName: '', lastName: '', email: '' };
  const fill = async (said: string, engine: Engine) => {
    const voice = createMockVoice();
    const form = createMockForm({ ...empty });
    await speak(createSkiptype({ schema, form, voice, engine }), voice, said);
    return form.values;
  };
  const ways = [
    'annleemorris@example.com',
    'ann lee morris@example.com',
    'Ann Lee Morris at example.com',
    'ann lee morris at example dot com',
  ];

  it.each(ways)('fills both: %s', async (address) => {
    const email = 'annleemorris@example.com';
    const both = { firstName: 'Ann', lastName: 'Morris', email };
    const name = 'first name is Ann, last name is Morris';
    expect(await fill(`${name}, my email is ${address}`, createKeywordEngine())).toEqual(both);
    expect(await fill(`My email is ${address}, ${name}`, createKeywordEngine())).toEqual(both);
  });

  it.each(ways)('fills only the email when no name was said: %s', async (address) => {
    const email = 'annleemorris@example.com';
    expect(await fill(`My email is ${address}`, createKeywordEngine())).toEqual({
      ...empty,
      email,
    });
    // A model that takes the name from the address anyway.
    const eager = createMockEngine({
      firstName: { value: 'Ann', quote: 'Ann' },
      lastName: { value: 'Morris', quote: 'Morris' },
      email: { value: email, quote: email },
    });
    expect(await fill(`My email is ${address}`, eager)).toEqual({ ...empty, email });
  });
});

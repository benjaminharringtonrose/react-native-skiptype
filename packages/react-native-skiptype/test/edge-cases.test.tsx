import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Platform } from 'react-native';
import { z } from 'zod';
import {
  createKeywordEngine,
  createSkiptype,
  getFields,
  type RawExtraction,
  Skiptype,
  type SkiptypeController,
  SkiptypeError,
  type SkiptypeOptions,
  useSkiptype,
} from '../src';
import {
  createMockEngine,
  createMockForm,
  createMockVoice,
  type MockEngine,
  speak,
} from '../src/testing';

const schema = z.object({
  name: z.string().optional(),
  city: z.string().optional(),
  age: z.number().optional(),
  likes: z.array(z.enum(['music', 'travel', 'food'])).optional(),
});
const NAME: RawExtraction = { name: { value: 'Ann', quote: 'Ann' } };
const BOTH: RawExtraction = { ...NAME, city: { value: 'Austin', quote: 'Austin' } };
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

function setup(
  reply: Parameters<typeof createMockEngine>[0],
  options: Partial<SkiptypeOptions> = {},
  values: Record<string, unknown> = {},
) {
  const voice = createMockVoice();
  const form = createMockForm(values);
  const engine: MockEngine = createMockEngine(reply);
  const skiptype = createSkiptype({ schema, form, voice, engine, ...options });
  return { voice, form, engine, skiptype };
}

describe('changing your mind', () => {
  it('keeps the review when a second recording is cancelled', async () => {
    const wrong = { name: { value: 'Bob', quote: 'Bob' } };
    const { voice, skiptype } = setup(
      ({ inputs }) => (inputs.some(({ text }) => text.includes('Bob')) ? wrong : BOTH),
      { review: true, speculative: true, pause: 1 },
    );
    await speak(skiptype, voice, 'Ann from Austin');
    await skiptype.listen();
    voice.say('Bob');
    await settle();
    skiptype.cancel();
    const { status, paths, suggestions, inputs } = skiptype.getState();
    expect({ status, paths }).toEqual({ status: 'review', paths: ['name', 'city'] });
    // What was cancelled leaves no trace.
    expect(suggestions.name?.value).toBe('Ann');
    expect(inputs.map((input) => input.text)).toEqual(['Ann from Austin']);
  });

  it('closes the microphone when answers are applied during a second recording', async () => {
    const { voice, form, engine, skiptype } = setup(NAME, { review: true });
    await speak(skiptype, voice, 'Ann');
    await skiptype.listen();
    voice.say('and');
    skiptype.apply();
    expect(form.values).toEqual({ name: 'Ann' });
    expect(voice.listening).toBe(false);
    voice.end();
    await settle();
    expect(skiptype.getState().status).toBe('applied');
    expect(engine.requests).toHaveLength(1);
  });

  it('leaves alone what someone typed while speaking', async () => {
    const { voice, form, skiptype } = setup(BOTH, {}, { city: 'Boston' });
    await skiptype.listen();
    voice.say('Ann from Austin');
    form.setValue('city', 'Dallas');
    voice.end();
    await settle();
    expect(form.values).toEqual({ name: 'Ann', city: 'Dallas' });
    // Without typing, speaking replaces the old value as before.
    await speak(skiptype, voice, 'Austin');
    expect(form.values.city).toBe('Austin');
  });
});

describe('when something goes wrong midway', () => {
  const broken = new SkiptypeError('voice-failed', 'interrupted');

  it('uses what was heard before the recognizer broke', async () => {
    const { voice, form, skiptype } = setup(NAME);
    await skiptype.listen();
    voice.say('Ann');
    voice.fail(broken);
    await settle();
    expect(form.values).toEqual({ name: 'Ann' });
  });

  it('listens again when trying again after a microphone problem', async () => {
    const { voice, engine, skiptype } = setup(NAME, { review: true });
    await speak(skiptype, voice, 'Ann');
    await skiptype.listen();
    voice.fail(broken);
    expect(skiptype.getState().status).toBe('error');
    await skiptype.retry();
    expect(skiptype.getState().status).toBe('listening');
    expect(engine.requests).toHaveLength(1);
  });

  it.each<[string, Partial<SkiptypeOptions>]>([
    [
      'schema',
      {
        schema: schema.refine(() => {
          throw new Error('bug');
        }) as SkiptypeOptions['schema'],
      },
    ],
    [
      'form',
      {
        form: {
          getValues: () => ({}),
          setValue: () => {
            throw new Error('bug');
          },
        },
      },
    ],
  ])('does not hang when the app’s own %s throws', async (_, options) => {
    const onError = jest.fn();
    const { voice, skiptype } = setup(NAME, { ...options, onError });
    await skiptype.listen();
    voice.say('Ann');
    voice.end();
    await settle();
    expect(skiptype.getState().status).toBe('error');
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('is not disturbed by a slow schema after applying', async () => {
    const slow = {
      '~standard': {
        ...schema['~standard'],
        validate: async (value: unknown) => {
          await new Promise((resolve) => setTimeout(resolve, 20));
          return { value };
        },
      },
    } as unknown as SkiptypeOptions['schema'];
    const { voice, skiptype } = setup(NAME, { review: true, schema: slow });
    await speak(skiptype, voice, 'Ann');
    skiptype.apply();
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(skiptype.getState().paths).toEqual(['name']);
  });
});

describe('what the form holds already', () => {
  it('treats what looks empty as empty', async () => {
    const reply = { ...BOTH, age: { value: 34, quote: '34' } };
    // React Hook Form gives NaN for an empty number input.
    const values = { name: '  ', city: '', age: Number.NaN };
    const { voice, skiptype } = setup(reply, { review: true }, values);
    await speak(skiptype, voice, 'Ann, Austin, 34');
    const { suggestions } = skiptype.getState();
    expect(Object.values(suggestions).flatMap(({ flags }) => flags)).toEqual([]);
  });

  it('skips a value that is there already in another form', async () => {
    const reply = {
      age: { value: 34, quote: '34' },
      likes: { value: ['travel', 'music'], quote: 'travel and music' },
    };
    const values = { age: '34', likes: ['music', 'travel'] };
    const { voice, skiptype } = setup(reply, { review: true }, values);
    await speak(skiptype, voice, 'I’m 34 and like travel and music');
    expect(skiptype.getState().paths).toEqual([]);
  });

  it.each([
    ['add food to my likes', ['music', 'food']],
    ['I also like food', ['music', 'food']],
    ['I like food too', ['music', 'food']],
    ['I like food', ['food']],
  ])('adds to a list when asked: %s', async (said, likes) => {
    const engine = createKeywordEngine();
    const { voice, form, skiptype } = setup({}, { engine }, { likes: ['music'] });
    await speak(skiptype, voice, said);
    expect(form.values.likes).toEqual(likes);
  });
});

describe('schemas people really write', () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  const field = (type: z.ZodType) => {
    const [first] = getFields(z.object({ x: type }) as never);
    return first && { type: first.type, options: first.options, format: first.format };
  };
  it.each<[string, z.ZodType, object]>([
    ['email or empty', z.email().or(z.literal('')), { type: 'string', format: 'email' }],
    [
      'empty or email, optional',
      z.union([z.literal(''), z.email()]).optional(),
      { type: 'string', format: 'email' },
    ],
    ['an empty option', z.enum(['', 'a', 'b']), { type: 'enum', options: ['a', 'b'] }],
    ['terms that must be accepted', z.literal(true), { type: 'boolean' }],
    ['a rating of literals', z.literal([1, 2, 3]), { type: 'integer' }],
    ['a union of numbers', z.union([z.literal(1), z.literal(2.5)]), { type: 'number' }],
  ])('%s', (_, type, expected) => expect(field(type)).toEqual(expected));

  it('refuses a number that is not one of the literals', async () => {
    const rating = z.object({ rating: z.literal([1, 2, 3]).optional() });
    const run = async (value: number) => {
      const { voice, form, skiptype } = setup(
        { rating: { value, quote: String(value) } },
        { schema: rating as SkiptypeOptions['schema'] },
      );
      await speak(skiptype, voice, String(value));
      return form.values;
    };
    expect(await run(2)).toEqual({ rating: 2 });
    expect(await run(5)).toEqual({});
  });
});

describe('the review sheet', () => {
  let controller: SkiptypeController;
  async function open(reply: RawExtraction) {
    const voice = createMockVoice();
    const form = createMockForm();
    const engine = createMockEngine(reply);
    function Screen() {
      controller = useSkiptype({ schema, form, voice, engine, review: true });
      return <Skiptype controller={controller} />;
    }
    await render(<Screen />);
    await act(() => speak(controller, voice, 'Ann from Austin, 34'));
    return { voice, form };
  }
  const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

  it('keeps the answers when adding to them is cancelled', async () => {
    await open(BOTH);
    await act(() => controller.listen());
    // The bar on the screen behind the sheet has one too.
    const [, inSheet] = screen.getAllByRole('button', { name: 'Cancel' });
    await fireEvent.press(inSheet as never);
    expect(screen.getByRole('header', { name: 'Check 2 answers' })).toBeTruthy();
  });

  it('fills what is being typed, without closing the keyboard first', async () => {
    const { form } = await open(BOTH);
    await press('Edit Name');
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Anna');
    await press('Fill 2 fields');
    expect(form.values).toEqual({ name: 'Anna', city: 'Austin' });
  });

  it('does not count a look as an edit', async () => {
    await open({ name: { value: 'Bob', quote: 'Bob' } });
    await press('Edit Name');
    await fireEvent(screen.getByLabelText('Name'), 'blur');
    expect(controller.getState().suggestions.name).toMatchObject({
      flags: ['ungrounded'],
      included: false,
      edited: false,
    });
  });

  it('takes a decimal comma, and lets people type a minus', async () => {
    await open({ age: { value: 34, quote: '34' } });
    await press('Edit Age');
    const input = screen.getByLabelText('Age');
    expect(input.props.keyboardType).toBe('numbers-and-punctuation');
    await fireEvent.changeText(input, '1,5');
    expect(controller.getState().suggestions.age?.value).toBe(1.5);
    await fireEvent.changeText(input, '-2');
    expect(controller.getState().suggestions.age?.value).toBe(-2);
  });
});

it('keeps listening while Android asks for the microphone', async () => {
  const listeners: Array<(state: string) => void> = [];
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _: string,
    listener: (state: string) => void,
  ) => {
    listeners.push(listener);
    return { remove() {} };
  }) as never);
  const voice = createMockVoice();
  let grant = () => {};
  const asking = new Promise<void>((resolve) => {
    grant = resolve;
  });
  const slow = {
    start: async (...args: Parameters<typeof voice.start>) => {
      await asking;
      return voice.start(...args);
    },
  };
  let controller!: SkiptypeController;
  function Screen() {
    controller = useSkiptype({
      schema,
      form: createMockForm(),
      voice: slow,
      engine: createMockEngine(NAME),
    });
    return null;
  }
  await render(<Screen />);
  await act(async () => {
    void controller.listen();
    // The prompt is another activity, so Android says the app is in the background.
    for (const listener of listeners) listener('background');
    for (const listener of listeners) listener('active');
    grant();
    await settle();
  });
  expect(controller.getState().status).toBe('listening');
  expect(Platform.OS).toBe('ios');
  spy.mockRestore();
});

describe('changing a list that has something in it', () => {
  const schema = z.object({
    toppings: z.array(z.enum(['olives', 'ham', 'onions', 'peppers'])),
    skills: z.array(z.string()),
  });
  const fields = getFields(schema);
  const read = async (
    said: string[],
    values = { toppings: ['olives', 'ham'], skills: ['Figma'] },
  ) =>
    createKeywordEngine().extract(
      {
        fields,
        values,
        today: '2026-03-04',
        inputs: said.map((text, n) => ({ id: `speech-${n}`, text })),
      },
      { signal: new AbortController().signal, onPartial() {} },
    );

  it.each<[string, string[] | undefined]>([
    ['remove the olives', ['ham']],
    ['take the olives off', ['ham']],
    ['no ham please', ['olives']],
    ['add onions but not ham', ['olives', 'onions']],
    ['remove the olives and add peppers', ['ham', 'peppers']],
    ['add peppers and remove the olives', ['ham', 'peppers']],
    ['swap olives for onions', ['ham', 'onions']],
    ['replace the ham with peppers', ['olives', 'peppers']],
    ['instead of ham I want onions', ['olives', 'onions']],
    ['remove the olives and the ham', []],
    ['no onions', undefined],
    ['just onions', ['onions']],
    ['onions and peppers', ['onions', 'peppers']],
  ])('%s', async (said, expected) => {
    expect((await read([said])).toppings?.value).toEqual(expected);
  });

  it.each<[string, string[]]>([
    ['add TypeScript to my skills', ['Figma', 'TypeScript']],
    ['add TypeScript and public speaking to my skills', ['Figma', 'TypeScript', 'public speaking']],
    ['remove figma from my skills', []],
    ['skills are Go and Rust', ['Go', 'Rust']],
  ])('%s', async (said, expected) => {
    expect((await read([said])).skills?.value).toEqual(expected);
  });

  it('adds to what an earlier recording said', async () => {
    const { toppings } = await read(['onions', 'also peppers'], { toppings: [], skills: [] });
    expect(toppings?.value).toEqual(['onions', 'peppers']);
  });
});

it('doesn’t ask for a list that may be empty', () => {
  const fields = getFields(
    z.object({ allergies: z.array(z.string()), skills: z.array(z.string()).min(1) }),
  );
  expect(fields.map(({ required }) => required)).toEqual([undefined, true]);
});

import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { renderRow } from '../../../docs/snippets/custom-row';
import { FloatingForm } from '../../../docs/snippets/floating-form';
import { FormikScreen } from '../../../docs/snippets/formik-screen';
import { french } from '../../../docs/snippets/french';
import { HoldToTalk } from '../../../docs/snippets/hold-to-talk';
import { InlineReviewScreen } from '../../../docs/snippets/inline-review';
import { ollama } from '../../../docs/snippets/ollama';
import QuickStart from '../../../docs/snippets/quick-start';
import ReviewScreen from '../../../docs/snippets/review-screen';
import { emptyProfile, type Profile, profileSchema } from '../../../docs/snippets/schema';
import { StateScreen } from '../../../docs/snippets/state-screen';
import { StepsScreen } from '../../../docs/snippets/steps';
import { StillNeeded } from '../../../docs/snippets/still-needed';
import { TanStackScreen } from '../../../docs/snippets/tanstack-screen';
import { GlassBar } from '../../../example/src/examples/glass-bar';
import { loadSample } from '../../../example/src/how/sample';
import {
  createRemoteEngine,
  defaultStrings,
  lightTheme,
  type RawExtraction,
  Skiptype,
  SkiptypeProvider,
  useSkiptype,
} from '../src';
import { createSkiptypeHandler } from '../src/server';
import { createMockEngine, createMockForm, createMockVoice, type MockVoice } from '../src/testing';
// The test shown in the docs, run as it is.
import '../../../docs/snippets/profile-screen.test';

// The files the documentation shows. If one stops working here, readers would find out next.

const mockVoice: MockVoice = createMockVoice();
jest.mock('react-native-skiptype/expo', () => ({
  expoVoice: () => ({ start: (...args: [never, never]) => mockVoice.start(...args) }),
}));

const mockGlass = { available: true };
jest.mock('expo-glass-effect', () => ({
  GlassView: jest.requireActual('react-native').View,
  isGlassEffectAPIAvailable: () => mockGlass.available,
}));
jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest'),
);

const SPEECH = 'I’m Maria Lopez, I’m 34, I like music, and send me the newsletter';
const REPLY: RawExtraction = {
  name: { value: 'Maria Lopez', quote: 'Maria Lopez' },
  interests: { value: ['music'], quote: 'music' },
  age: { value: 34, quote: 'I’m 34' },
  newsletter: { value: true, quote: 'send me the newsletter' },
};
const PROFILE = { name: 'Maria Lopez', interests: ['music'], age: 34, newsletter: true };

async function show(children: ReactNode, engine = createMockEngine(REPLY)) {
  await render(
    <SkiptypeProvider engine={engine} voice={mockVoice}>
      {children}
    </SkiptypeProvider>,
  );
  const user = userEvent.setup();
  const say = async (words = SPEECH) => {
    await user.press(screen.getByLabelText('Fill by voice'));
    await act(async () => mockVoice.say(words));
    await user.press(screen.getByLabelText('Stop listening'));
  };
  return { user, say };
}

it('with a check: fills nothing until the person agrees', async () => {
  const { user, say } = await show(<ReviewScreen />);
  await say('My name is Maria Lopez, age 34, and send me the newsletter');
  expect(await screen.findByText('Fill 3 fields')).toBeOnTheScreen();
  expect(screen.getByLabelText('Name').props.value).toBe('');
  await user.press(screen.getByText('Fill 3 fields'));
  expect(screen.getByLabelText('Name').props.value).toBe('Maria Lopez');
});

it('floating bar: leaves room for as much bar as there is', async () => {
  function Form() {
    const form = useForm<Profile>({ defaultValues: emptyProfile });
    const skiptype = useSkiptype({ schema: profileSchema, form });
    return (
      <FloatingForm controller={skiptype}>
        <Text>Last field</Text>
      </FloatingForm>
    );
  }
  const { say } = await show(
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 34, left: 0, right: 0 }}>
      <Form />
    </SafeAreaInsetsContext.Provider>,
  );
  const around = screen.getByTestId('skiptype-mic').parent?.parent;
  await fireEvent(around as NonNullable<typeof around>, 'layout', {
    nativeEvent: { layout: { height: 120 } },
  });
  const list = screen.getByText('Last field').parent?.parent;
  expect(list?.props.contentContainerStyle).toEqual({ paddingBottom: 136 });
  await say();
  expect(await screen.findByText('Filled 4 fields')).toBeOnTheScreen();
});

it.each([true, false])('glass bar: is solid where there is no glass (glass: %s)', async (glass) => {
  mockGlass.available = glass;
  function Form() {
    const form = useForm<Profile>({ defaultValues: emptyProfile });
    return <GlassBar controller={useSkiptype({ schema: profileSchema, form })} />;
  }
  const { say } = await show(<Form />);
  const bar = screen.getByTestId('skiptype-mic').parent;
  expect(bar).toHaveStyle({ backgroundColor: 'transparent' });
  const behind = StyleSheet.flatten(bar?.parent?.props.style);
  expect(behind.backgroundColor).toBe(glass ? undefined : lightTheme.surface);
  await say();
  expect(await screen.findByText('Filled 4 fields')).toBeOnTheScreen();
});

it('quick start: works as pasted, with the sentence it suggests', async () => {
  const { say } = await show(<QuickStart />);
  await say('My name is Maria Lopez, age 34, and send me the newsletter');
  expect(await screen.findByText('Filled 3 fields')).toBeOnTheScreen();
  expect(screen.getByLabelText('Name').props.value).toBe('Maria Lopez');
  expect(screen.getByLabelText('Age').props.value).toBe('34');
  expect(screen.getByLabelText('Newsletter').props.value).toBe(true);
});

it.each([
  ['Formik', FormikScreen],
  ['TanStack Form', TanStackScreen],
  ['useState', StateScreen],
])('%s: fills, undoes, fills again and saves', async (_, Screen) => {
  const onSave = jest.fn(async () => {});
  const { user, say } = await show(<Screen onSave={onSave} />);
  await say();
  expect(await screen.findByText('Filled 4 fields')).toBeOnTheScreen();
  expect(screen.getByLabelText('Name').props.value).toBe('Maria Lopez');
  await user.press(screen.getByText('Undo'));
  expect(screen.getByLabelText('Name').props.value).toBe('');
  await say();
  expect(await screen.findByText('Filled 4 fields')).toBeOnTheScreen();
  await user.press(screen.getByText('Save'));
  await act(async () => {});
  expect(onSave.mock.calls[0]?.at(0 as never)).toEqual(PROFILE);
});

it('number fields keep the dot while someone types', async () => {
  const { user } = await show(<StateScreen onSave={async () => {}} />);
  await user.type(screen.getByLabelText('Age'), '1.5');
  expect(screen.getByLabelText('Age').props.value).toBe('1.5');
});

it('inline review: shows answers under the fields, and skips one', async () => {
  const { user, say } = await show(<InlineReviewScreen />);
  await say();
  expect(await screen.findByText(/you said “I’m 34”/)).toBeOnTheScreen();
  await user.press(screen.getByLabelText('Skip Age'));
  await user.press(screen.getByText('Use 1'));
  expect(screen.getByLabelText('Name').props.value).toBe('Maria Lopez');
  expect(screen.getByLabelText('Age').props.value).toBe('');
});

it('steps: one sentence fills both steps', async () => {
  const { user, say } = await show(<StepsScreen />);
  await say();
  expect(await screen.findByText('Filled 4 fields')).toBeOnTheScreen();
  await user.press(screen.getByText('Next'));
  expect(screen.getByLabelText('Age').props.value).toBe('34');
});

it('hold to talk, with custom rows and what is still needed', async () => {
  const form = createMockForm({ ...emptyProfile });
  function Screen() {
    const controller = useSkiptype({ schema: profileSchema, form, review: true });
    return (
      <>
        <HoldToTalk controller={controller} />
        <StillNeeded controller={controller} />
      </>
    );
  }
  const { user } = await show(<Screen />, createMockEngine({ name: REPLY.name as never }));
  const button = screen.getByText('Hold to talk');
  const { fireEvent } = jest.requireActual('@testing-library/react-native');
  await fireEvent(button, 'pressIn');
  await act(async () => mockVoice.say(SPEECH));
  expect(screen.getByText(SPEECH)).toBeOnTheScreen();
  await fireEvent(screen.getByText('Let go when you’re done'), 'pressOut');
  // Once from the example, once from the sheet.
  expect(await screen.findAllByText('Still needed: Interests')).toHaveLength(2);
  await user.press(await screen.findByText('Fill 1 field'));
  expect(form.values).toMatchObject({ name: 'Maria Lopez' });
});

it('recipe: saves as soon as the answers are filled in', async () => {
  const onSave = jest.fn();
  function Screen() {
    const form = useForm<Profile>({ defaultValues: emptyProfile });
    const controller = useSkiptype({
      schema: profileSchema,
      form,
      onApply: () => form.handleSubmit((profile) => onSave(profile))(),
    });
    return <Skiptype controller={controller} />;
  }
  const { say } = await show(<Screen />);
  await say();
  expect(await screen.findByText('Filled 4 fields')).toBeOnTheScreen();
  await act(async () => {});
  expect(onSave).toHaveBeenCalledWith(PROFILE);
});

it('custom rows show the value, the quote and the switch', async () => {
  function Screen() {
    const controller = useSkiptype({
      schema: profileSchema,
      form: createMockForm(),
      review: true,
    });
    return <Skiptype controller={controller} renderSuggestion={renderRow} />;
  }
  const { say } = await show(<Screen />, createMockEngine({ age: { value: 34, quote: 'nine' } }));
  await say();
  expect(await screen.findByText('Age: 34')).toBeOnTheScreen();
  expect(screen.getByText(defaultStrings.flags.ungrounded)).toBeOnTheScreen();
  expect(screen.getByLabelText('Use Age').props.value).toBe(false);
});

it('example app: "How it works" shows what the page says it shows', async () => {
  const { direct, reviewed, conversions, quotes } = await loadSample();
  const flags = Object.fromEntries(
    direct.state.paths.map((path) => [path, direct.state.suggestions[path]?.flags]),
  );
  expect(flags).toMatchObject({
    city: ['overwrites'],
    phone: ['ungrounded'],
    age: ['invalid'],
    interests: ['unsure'],
    firstName: [],
  });
  expect(direct.values).toMatchObject({ city: 'Austin', interests: ['music'] });
  expect(direct.values).not.toHaveProperty('age');
  expect(direct.values).not.toHaveProperty('phone');
  expect(reviewed.values).toEqual({ firstName: '', city: 'Chicago', interests: [] });
  expect(conversions.filter(({ to }) => to === null).map(({ from }) => from)).toEqual([
    '"3-4"',
    '"2.5"',
    '"maybe"',
    '"gardening"',
    '"2026-02-30"',
    '"25:00"',
  ]);
  expect(quotes.filter(({ found }) => !found).map(({ quote }) => quote)).toEqual([
    'Maria Lopes',
    'Mari',
  ]);
});

it('French: leaves nothing in English', () => {
  const shown = (strings: typeof french) =>
    Object.values(strings).flatMap((value) =>
      typeof value === 'object' ? Object.values(value) : [value],
    );
  const english = new Set(shown(defaultStrings).filter((text) => typeof text === 'string'));
  expect(shown(french).filter((text) => english.has(text as string))).toEqual([]);
});

describe('Ollama', () => {
  const lines = (reason: string) => {
    const reply = JSON.stringify({ entries: [{ path: 'hours', quote: 'two hours', value: '2' }] });
    return `${[
      { message: { content: reply.slice(0, 20) }, done: false },
      { message: { content: reply.slice(20) }, done: false },
      { message: { content: '' }, done: true, done_reason: reason },
    ]
      .map((line) => JSON.stringify(line))
      .join('\n')}\n`;
  };
  const extract = (reason: string) => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(lines(reason)));
    const handle = createSkiptypeHandler({ generate: ollama('any'), authorize: () => true });
    return createRemoteEngine({
      url: 'http://app.test',
      fetch: (url, init) => handle(new Request(url, init as RequestInit)) as never,
    }).extract(
      {
        fields: [{ path: 'hours', type: 'number', label: 'Hours' }],
        inputs: [{ id: 'speech-1', text: 'two hours' }],
        values: {},
        today: '2026-01-31',
      },
      { signal: new AbortController().signal, onPartial() {} },
    );
  };
  afterEach(() => jest.restoreAllMocks());

  it('streams a reply through the handler', async () => {
    await expect(extract('stop')).resolves.toEqual({ hours: { quote: 'two hours', value: '2' } });
  });

  it('treats a reply that was cut short as a failure', async () => {
    await expect(extract('length')).rejects.toThrow();
  });
});

it('API route: needs a session, limits each person, and pins the fields', async () => {
  const { POST } = jest.requireActual('../../../docs/snippets/api-route');
  const ask = (headers = {}) =>
    POST(
      new Request('http://app.test', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: '{}',
      }),
    );
  expect((await ask()).status).toBe(401);
  const mine = { authorization: 'Bearer ann' };
  // Allowed through, then refused because the body is empty.
  for (let call = 0; call < 20; call++) expect((await ask(mine)).status).toBe(400);
  expect((await ask(mine)).status).toBe(429);
  expect((await ask({ authorization: 'Bearer bo' })).status).toBe(400);
});

import { act, render, screen, userEvent } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { renderRow } from '../../../docs/snippets/custom-row';
import { FormikScreen } from '../../../docs/snippets/formik-screen';
import { french } from '../../../docs/snippets/french';
import { HoldToTalk } from '../../../docs/snippets/hold-to-talk';
import { InlineReviewScreen } from '../../../docs/snippets/inline-review';
import { ollama } from '../../../docs/snippets/ollama';
import QuickStart from '../../../docs/snippets/quick-start';
import ReviewScreen from '../../../docs/snippets/review-screen';
import { emptyVisit, type Visit, visitSchema } from '../../../docs/snippets/schema';
import { StateScreen } from '../../../docs/snippets/state-screen';
import { StepsScreen } from '../../../docs/snippets/steps';
import { StillNeeded } from '../../../docs/snippets/still-needed';
import { TanStackScreen } from '../../../docs/snippets/tanstack-screen';
import { loadSample } from '../../../example/src/how/sample';
import {
  createRemoteEngine,
  defaultStrings,
  type RawExtraction,
  Skiptype,
  SkiptypeProvider,
  useSkiptype,
} from '../src';
import { createSkiptypeHandler } from '../src/server';
import { createMockEngine, createMockForm, createMockVoice, type MockVoice } from '../src/testing';
// The test shown in the docs, run as it is.
import '../../../docs/snippets/visit-screen.test';

// The files the documentation shows. If one stops working here, readers would find out next.

const mockVoice: MockVoice = createMockVoice();
jest.mock('react-native-skiptype/expo', () => ({
  expoVoice: () => ({ start: (...args: [never, never]) => mockVoice.start(...args) }),
}));

const SPEECH = 'Repair for Mrs Okafor, took two hours, safe to use';
const REPLY: RawExtraction = {
  customer: { value: 'Mrs Okafor', quote: 'Mrs Okafor' },
  work: { value: ['repair'], quote: 'Repair' },
  hours: { value: 2, quote: 'two hours' },
  safeToUse: { value: true, quote: 'safe to use' },
};
const VISIT = { customer: 'Mrs Okafor', work: ['repair'], hours: 2, safeToUse: true };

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
  await say('Customer is Mrs Okafor, it took 90 minutes, safe to use');
  expect(await screen.findByText('Fill 3 fields')).toBeOnTheScreen();
  expect(screen.getByLabelText('Customer').props.value).toBe('');
  await user.press(screen.getByText('Fill 3 fields'));
  expect(screen.getByLabelText('Customer').props.value).toBe('Mrs Okafor');
});

it('quick start: works as pasted, with the sentence it suggests', async () => {
  const { say } = await show(<QuickStart />);
  await say('Customer is Mrs Okafor, it took 90 minutes, safe to use');
  expect(await screen.findByText('Filled 3 fields')).toBeOnTheScreen();
  expect(screen.getByLabelText('Customer').props.value).toBe('Mrs Okafor');
  expect(screen.getByLabelText('Minutes').props.value).toBe('90');
  expect(screen.getByLabelText('Safe to use').props.value).toBe(true);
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
  expect(screen.getByLabelText('Customer').props.value).toBe('Mrs Okafor');
  await user.press(screen.getByText('Undo'));
  expect(screen.getByLabelText('Customer').props.value).toBe('');
  await say();
  expect(await screen.findByText('Filled 4 fields')).toBeOnTheScreen();
  await user.press(screen.getByText('Save'));
  await act(async () => {});
  expect(onSave.mock.calls[0]?.at(0 as never)).toEqual(VISIT);
});

it('number fields keep the dot while someone types', async () => {
  const { user } = await show(<StateScreen onSave={async () => {}} />);
  await user.type(screen.getByLabelText('Hours'), '1.5');
  expect(screen.getByLabelText('Hours').props.value).toBe('1.5');
});

it('inline review: shows answers under the fields, and skips one', async () => {
  const { user, say } = await show(<InlineReviewScreen />);
  await say();
  expect(await screen.findByText(/you said “two hours”/)).toBeOnTheScreen();
  await user.press(screen.getByLabelText('Skip Hours'));
  await user.press(screen.getByText('Use 1'));
  expect(screen.getByLabelText('Customer').props.value).toBe('Mrs Okafor');
  expect(screen.getByLabelText('Hours').props.value).toBe('');
});

it('steps: one sentence fills both steps', async () => {
  const { user, say } = await show(<StepsScreen />);
  await say();
  expect(await screen.findByText('Filled 4 fields')).toBeOnTheScreen();
  await user.press(screen.getByText('Next'));
  expect(screen.getByLabelText('Hours').props.value).toBe('2');
});

it('hold to talk, with custom rows and what is still needed', async () => {
  const form = createMockForm({ ...emptyVisit });
  function Screen() {
    const controller = useSkiptype({ schema: visitSchema, form, review: true });
    return (
      <>
        <HoldToTalk controller={controller} />
        <StillNeeded controller={controller} />
      </>
    );
  }
  const { user } = await show(<Screen />, createMockEngine({ customer: REPLY.customer as never }));
  const button = screen.getByText('Hold to talk');
  const { fireEvent } = jest.requireActual('@testing-library/react-native');
  await fireEvent(button, 'pressIn');
  await act(async () => mockVoice.say(SPEECH));
  expect(screen.getByText(SPEECH)).toBeOnTheScreen();
  await fireEvent(screen.getByText('Let go when you’re done'), 'pressOut');
  // Once from the example, once from the sheet.
  expect(await screen.findAllByText('Still needed: Work')).toHaveLength(2);
  await user.press(await screen.findByText('Fill 1 field'));
  expect(form.values).toMatchObject({ customer: 'Mrs Okafor' });
});

it('recipe: saves as soon as the answers are filled in', async () => {
  const onSave = jest.fn();
  function Screen() {
    const form = useForm<Visit>({ defaultValues: emptyVisit });
    const controller = useSkiptype({
      schema: visitSchema,
      form,
      onApply: () => form.handleSubmit((visit) => onSave(visit))(),
    });
    return <Skiptype controller={controller} />;
  }
  const { say } = await show(<Screen />);
  await say();
  expect(await screen.findByText('Filled 4 fields')).toBeOnTheScreen();
  await act(async () => {});
  expect(onSave).toHaveBeenCalledWith(VISIT);
});

it('custom rows show the value, the quote and the switch', async () => {
  function Screen() {
    const controller = useSkiptype({
      schema: visitSchema,
      form: createMockForm(),
      review: true,
    });
    return <Skiptype controller={controller} renderSuggestion={renderRow} />;
  }
  const { say } = await show(<Screen />, createMockEngine({ hours: { value: 2, quote: 'nine' } }));
  await say();
  expect(await screen.findByText('Hours: 2')).toBeOnTheScreen();
  expect(screen.getByText(defaultStrings.flags.ungrounded)).toBeOnTheScreen();
  expect(screen.getByLabelText('Use Hours').props.value).toBe(false);
});

it('example app: "How it works" shows what the page says it shows', async () => {
  const { direct, reviewed, conversions, quotes } = await loadSample();
  const flags = Object.fromEntries(
    direct.state.paths.map((path) => [path, direct.state.suggestions[path]?.flags]),
  );
  expect(flags).toMatchObject({
    make: ['overwrites'],
    serialNumber: ['ungrounded'],
    pressure: ['invalid'],
    hours: ['unsure'],
    customer: [],
  });
  expect(direct.values).toMatchObject({ make: 'Halden', hours: 2 });
  expect(direct.values).not.toHaveProperty('pressure');
  expect(direct.values).not.toHaveProperty('serialNumber');
  expect(reviewed.values).toEqual({ customer: '', make: 'Brightwell', work: [] });
  expect(conversions.filter(({ to }) => to === null).map(({ from }) => from)).toEqual([
    '"3-4"',
    '"2.5"',
    '"maybe"',
    '"boiler swap"',
    '"2026-02-30"',
    '"25:00"',
  ]);
  expect(quotes.filter(({ found }) => !found).map(({ quote }) => quote)).toEqual([
    'Haldon Comfort',
    'Hald',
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
    POST(new Request('http://app.test', { method: 'POST', headers, body: '{}' }));
  expect((await ask()).status).toBe(401);
  const mine = { authorization: 'Bearer ann' };
  // Allowed through, then refused because the body is empty.
  for (let call = 0; call < 20; call++) expect((await ask(mine)).status).toBe(400);
  expect((await ask(mine)).status).toBe(429);
  expect((await ask({ authorization: 'Bearer bo' })).status).toBe(400);
});

import { act, render, screen, userEvent } from '@testing-library/react-native';
import { SkiptypeError, SkiptypeProvider } from 'react-native-skiptype';
import { createMockEngine, createMockVoice } from 'react-native-skiptype/testing';
import { VisitScreen } from './visit-screen';

const SPEECH = 'Repair for Mrs Okafor, took two hours';

async function setup(engine = createMockEngine({})) {
  const voice = createMockVoice();
  const onSave = jest.fn(async () => {});
  await render(
    <SkiptypeProvider engine={engine} voice={voice}>
      <VisitScreen onSave={onSave} />
    </SkiptypeProvider>,
  );
  const user = userEvent.setup();
  const say = async (words: string) => {
    await user.press(screen.getByLabelText('Fill by voice'));
    await act(async () => voice.say(words));
    await user.press(screen.getByLabelText('Stop listening'));
  };
  return { voice, onSave, user, say };
}

it('fills in and saves what was said', async () => {
  const { onSave, user, say } = await setup(
    createMockEngine({
      customer: { value: 'Mrs Okafor', quote: 'Mrs Okafor' },
      work: { value: ['repair'], quote: 'Repair' },
      hours: { value: 2, quote: 'two hours' },
    }),
  );
  await say(SPEECH);
  expect(await screen.findByText('Filled 3 fields')).toBeOnTheScreen();
  await user.press(screen.getByText('Save'));

  expect(onSave.mock.calls[0]).toMatchObject([
    { customer: 'Mrs Okafor', work: ['repair'], hours: 2 },
  ]);
});

it('leaves out an answer nobody gave', async () => {
  const { say } = await setup(
    createMockEngine({
      customer: { value: 'Mrs Okafor', quote: 'Mrs Okafor' },
      hours: { value: 5, quote: 'five hours' },
    }),
  );
  await say(SPEECH);

  expect(await screen.findByText('Not filled: Hours')).toBeOnTheScreen();
  expect(screen.getByLabelText('Hours').props.value).toBe('');
});

it('explains a refused microphone', async () => {
  const { voice, user } = await setup();
  await user.press(screen.getByLabelText('Fill by voice'));
  await act(async () => voice.fail(new SkiptypeError('permission-denied', 'Refused')));

  expect(screen.getByText(/Allow microphone access in Settings/)).toBeOnTheScreen();
});

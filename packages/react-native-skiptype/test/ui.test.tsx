import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { AccessibilityInfo, AppState, StyleSheet, Text } from 'react-native';
import { z } from 'zod';
import {
  fromFormik,
  fromState,
  fromTanStack,
  type RawExtraction,
  type ReviewMode,
  Skiptype,
  SkiptypeBar,
  type SkiptypeController,
  SkiptypeError,
  SkiptypeProvider,
  SkiptypeReview,
  useSkiptype,
  useSkiptypeBar,
  useSuggestion,
} from '../src';
import { createMockEngine, createMockForm, createMockVoice, speak } from '../src/testing';

const schema = z.object({
  make: z.string(),
  work: z.enum(['repair', 'service']),
  hours: z.number().max(24),
  safe: z.boolean(),
  tags: z.array(z.enum(['gas', 'oil'])),
});
const SPEECH = 'A Vaillant repair, two hours, safe, gas';
const REPLY: RawExtraction = {
  make: { value: 'Vaillant', quote: 'Vaillant' },
  work: { value: 'repair', quote: 'repair' },
  hours: { value: 2, quote: 'three hours' },
  safe: { value: true, quote: 'safe' },
  tags: { value: ['gas'], quote: 'gas' },
};

let controller: SkiptypeController;

async function setup(
  children?: (controller: SkiptypeController) => ReactNode,
  mode: ReviewMode = true,
) {
  const voice = createMockVoice();
  const form = createMockForm();
  const engine = createMockEngine(REPLY);
  const onParentRender = jest.fn();
  function Screen() {
    onParentRender();
    controller = useSkiptype({ schema, form, review: mode });
    return children ? children(controller) : <Skiptype controller={controller} />;
  }
  await render(
    <SkiptypeProvider
      engine={engine}
      voice={voice}
      theme={(scheme) => ({ accent: scheme === 'dark' ? '#fff' : '#000' })}
      strings={{ prompt: 'Speak up' }}
    >
      <Screen />
    </SkiptypeProvider>,
  );
  return { voice, form, engine, onParentRender };
}

const press = (name: string | RegExp, role = 'button') =>
  fireEvent.press(screen.getByRole(role as 'button', { name }));

async function review(mode?: ReviewMode) {
  const parts = await setup(undefined, mode);
  await press('Fill by voice');
  await act(async () => parts.voice.say(SPEECH));
  await press('Stop listening');
  return parts;
}

describe('<Skiptype>', () => {
  it('fills a form from speech, by touch alone', async () => {
    const { form, onParentRender } = await review();
    expect(screen.getByRole('header', { name: 'Check 5 answers' })).toBeOnTheScreen();
    expect(screen.getByText('“Vaillant”')).toBeOnTheScreen();
    // The made-up quote is called out and left unticked.
    expect(screen.getByText('You didn’t say this')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: /^Hours, 2/ })).not.toBeChecked();

    await press(/^Hours, 2/, 'checkbox');
    await press('Fill 5 fields');
    expect(form.values).toEqual({
      make: 'Vaillant',
      work: 'repair',
      hours: 2,
      safe: true,
      tags: ['gas'],
    });
    expect(screen.getByText('Filled 5 fields')).toBeOnTheScreen();
    await press('Undo');
    expect(form.values.make).toBeUndefined();
    expect(onParentRender).toHaveBeenCalledTimes(1);
  });

  it('shows the transcript while listening, and can be cancelled', async () => {
    const { voice } = await setup();
    expect(screen.getByText('Speak up')).toBeOnTheScreen();
    await press('Fill by voice');
    expect(screen.getByText('Listening…')).toBeOnTheScreen();
    await act(async () => {
      voice.say('A Vaillant');
      voice.level(0.7);
    });
    expect(screen.getByText('A Vaillant')).toBeOnTheScreen();
    await press('Cancel');
    expect(voice.listening).toBe(false);
    expect(screen.getByText('Speak up')).toBeOnTheScreen();
  });

  it('edits each kind of value', async () => {
    const { form } = await review();
    await press('Edit Hours');
    const input = screen.getByDisplayValue('2');
    await fireEvent.changeText(input, '3.5');
    await fireEvent(input, 'blur');
    await press('Edit Work');
    await press('service', 'radio');
    await press('Edit Safe');
    await press('Edit Tags');
    await press('oil', 'checkbox');
    await press('Done');
    await press('Fill 5 fields');
    expect(form.values).toEqual({
      make: 'Vaillant',
      work: 'service',
      hours: 3.5,
      safe: false,
      tags: ['gas', 'oil'],
    });
  });

  it('discards everything', async () => {
    const { form } = await review();
    await press('Discard');
    expect(screen.queryByRole('header')).toBeNull();
    expect(form.values).toEqual({});
  });

  it('explains errors and offers another try', async () => {
    const { voice } = await setup();
    await press('Fill by voice');
    await act(async () => voice.fail(new Error('x')));
    expect(screen.getByText('Couldn’t hear you. Try again.')).toBeOnTheScreen();
    await press('Try again');
    expect(screen.getByText('Listening…')).toBeOnTheScreen();
  });
});

describe('<Skiptype> without a review', () => {
  it('fills the form with no sheet, says what it left out, and undoes', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { form } = await review(false);
    expect(screen.queryByTestId('skiptype-sheet')).toBeNull();
    expect(form.values).toEqual({ make: 'Vaillant', work: 'repair', safe: true, tags: ['gas'] });
    expect(screen.getByText('Filled 4 fields')).toBeOnTheScreen();
    expect(screen.getByText('Not filled: Hours')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Filled 4 fields. Not filled: Hours');
    await press('Undo');
    expect(form.values.make).toBeUndefined();
    expect(screen.getByText('Speak up')).toBeOnTheScreen();
  });

  it('never opens the sheet while answers stream in', async () => {
    const { voice, engine } = await setup(undefined, false);
    let send: ((raw: RawExtraction) => void) | undefined;
    jest.spyOn(engine, 'extract').mockImplementation((_, { onPartial }) => {
      onPartial(REPLY);
      return new Promise((resolve) => {
        send = resolve;
      });
    });
    await press('Fill by voice');
    await act(async () => voice.say(SPEECH));
    await press('Stop listening');
    expect(controller.getState()).toMatchObject({ status: 'thinking' });
    expect(controller.getState().paths).toHaveLength(5);
    expect(screen.queryByTestId('skiptype-sheet')).toBeNull();
    await act(async () => send?.(REPLY));
    expect(screen.getByText('Filled 4 fields')).toBeOnTheScreen();
  });

  it('has nothing to undo when nothing matched', async () => {
    const { voice } = await setup(undefined, false);
    await act(() => speak(controller, voice, 'Lovely weather'));
    // The mock engine always answers, but none of these words were said.
    expect(screen.getByText('Not filled: Make, Work, Hours, Safe, Tags')).toBeOnTheScreen();
    expect(screen.queryByText('Undo')).toBeNull();
  });
});

describe('customizing', () => {
  it('renders your own rows', async () => {
    const { voice } = await setup((c) => (
      <SkiptypeReview
        controller={c}
        renderSuggestion={(s) => <Text>{`${s.field.label}=${String(s.value)}`}</Text>}
      />
    ));
    await act(() => speak(controller, voice, SPEECH));
    expect(screen.getByText('Make=Vaillant')).toBeOnTheScreen();
  });

  it('only renders the row that changed', async () => {
    const renders: string[] = [];
    function Probe({ path }: { path: string }) {
      const suggestion = useSuggestion(controller, path);
      renders.push(path);
      return <Text>{String(suggestion?.included)}</Text>;
    }
    const { voice } = await setup(() => (
      <>
        <Probe path="make" />
        <Probe path="work" />
      </>
    ));
    await act(() => speak(controller, voice, SPEECH));
    renders.length = 0;
    await act(async () => controller.include('make', false));
    expect(renders).toEqual(['make']);
  });
});

describe('useSkiptype', () => {
  it('works with a React Hook Form form as it is', async () => {
    const voice = createMockVoice();
    const engine = createMockEngine(REPLY);
    const { result } = await renderHook(() => {
      const form = useForm<z.infer<typeof schema>>({ defaultValues: { make: 'Ideal' } });
      return { form, skiptype: useSkiptype({ schema, form, voice, engine, review: true }) };
    });
    await act(() => speak(result.current.skiptype, voice, SPEECH));
    expect(result.current.skiptype.getState().suggestions.make?.flags).toEqual(['overwrites']);
    await act(async () => {
      result.current.skiptype.apply();
    });
    expect(result.current.form.getValues()).toMatchObject({ make: 'Ideal', work: 'repair' });
  });

  it('uses what was heard when the app goes to the background, and cleans up', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const voice = createMockVoice();
    const { result, unmount } = await renderHook(() =>
      useSkiptype({
        schema,
        form: createMockForm(),
        voice,
        engine: createMockEngine(REPLY),
        review: true,
      }),
    );
    await act(() => result.current.listen());
    await act(async () => voice.say(SPEECH));
    await act(async () => {
      for (const [event, handler] of listen.mock.calls)
        if (event === 'change') handler('background');
    });
    expect(result.current.getState().status).toBe('review');
    await act(() => result.current.listen());
    await unmount();
    expect(voice.listening).toBe(false);
  });
});

describe('form adapters', () => {
  it('writes through each library’s own setter', () => {
    let state = { a: { b: 1 }, c: 2 };
    const adapter = fromState(state, (update) => {
      state = update(state);
    });
    adapter.setValue('a.b', 5);
    adapter.setValue('c', 6);
    expect(state).toEqual({ a: { b: 5 }, c: 6 });

    const setFieldValue = jest.fn();
    fromFormik({ values: { a: 1 }, setFieldValue }).setValue('a', 2);
    fromTanStack({ state: { values: { a: 1 } }, setFieldValue }).setValue('a', 3);
    expect(setFieldValue.mock.calls).toEqual([
      ['a', 2],
      ['a', 3],
    ]);
    expect(fromFormik({ values: { a: 1 }, setFieldValue }).getValues()).toEqual({ a: 1 });
    expect(fromTanStack({ state: { values: { a: 1 } }, setFieldValue }).getValues()).toEqual({
      a: 1,
    });
  });
});

describe('a custom bar', () => {
  const Own = ({ controller }: { controller: SkiptypeController }) => (
    <Skiptype
      controller={controller}
      renderBar={({ message, detail, button, action, inSheet }) => (
        <>
          <Text>{`${inSheet ? 'sheet' : 'form'}: ${message}`}</Text>
          <Text testID="detail">{detail}</Text>
          <Text accessibilityRole="button" onPress={button.onPress}>
            {button.label}
          </Text>
          {action && (
            <Text accessibilityRole="button" onPress={action.onPress}>
              {action.kind}
            </Text>
          )}
        </>
      )}
    />
  );

  it('gets the text, the buttons and the outcome', async () => {
    const { voice, form } = await setup((own) => <Own controller={own} />, false);
    expect(screen.getByText('form: Speak up')).toBeOnTheScreen();
    expect(screen.queryByTestId('skiptype-mic')).toBeNull();
    await press('Fill by voice');
    expect(screen.getByRole('button', { name: 'cancel' })).toBeOnTheScreen();
    await act(async () => voice.say(SPEECH));
    expect(screen.getByText(`form: ${SPEECH}`)).toBeOnTheScreen();
    await press('Stop listening');
    expect(await screen.findByText('form: Filled 4 fields')).toBeOnTheScreen();
    expect(screen.getByTestId('detail')).toHaveTextContent('Not filled: Hours');
    expect(form.values).toMatchObject({ make: 'Vaillant' });
    await press('undo');
    expect(form.values).toMatchObject({ make: undefined });
    expect(screen.queryByRole('button', { name: 'undo' })).toBeNull();
  });

  it('offers to try again after an error, and says what went wrong', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { voice } = await setup((own) => <Own controller={own} />, false);
    await press('Fill by voice');
    await act(async () => voice.fail(new Error('no')));
    expect(screen.getByText('form: Couldn’t hear you. Try again.')).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Couldn’t hear you. Try again.');
    await press('retry');
    expect(voice.listening).toBe(true);
  });

  it('is in the review sheet too', async () => {
    const { voice } = await setup((own) => <Own controller={own} />);
    await press('Fill by voice');
    await act(async () => voice.say(SPEECH));
    await press('Stop listening');
    expect(await screen.findByText('sheet: Add or correct')).toBeOnTheScreen();
  });

  it('can leave the usual bar in place, or have none', async () => {
    let drawn: undefined | null;
    await setup((own) => <Skiptype controller={own} renderBar={() => drawn} />);
    expect(screen.getByTestId('skiptype-mic')).toBeOnTheScreen();
    await screen.unmount();
    drawn = null;
    await setup((own) => <Skiptype controller={own} renderBar={() => drawn} />);
    expect(screen.queryByTestId('skiptype-mic')).toBeNull();
  });

  it('does not make the form render', async () => {
    function Bar() {
      return <Text>{useSkiptypeBar(controller).message}</Text>;
    }
    const { voice, onParentRender } = await setup(() => <Bar />, false);
    const renders = onParentRender.mock.calls.length;
    await act(async () => controller.listen());
    await act(async () => voice.say('one'));
    await act(async () => voice.say('one two'));
    expect(screen.getByText('one two')).toBeOnTheScreen();
    expect(onParentRender).toHaveBeenCalledTimes(renders);
  });

  it('keeps showing the latest words of long speech', async () => {
    await setup((own) => <SkiptypeBar controller={own} />);
    // With `hidden`, iOS lays the text out in two lines and never draws the rest.
    expect(screen.getByText('Speak up').parent).toHaveStyle({
      overflow: 'scroll',
      justifyContent: 'flex-end',
    });
  });

  it('shows a long error in full', async () => {
    const { voice } = await setup((own) => <SkiptypeBar controller={own} />);
    await press('Fill by voice');
    expect(StyleSheet.flatten(screen.getByText('Listening…').parent?.props.style)).toHaveProperty(
      'maxHeight',
    );
    await act(async () => voice.fail(new SkiptypeError('voice-unheard', 'x')));
    const message = screen.getByText(/^Your browser heard nothing/);
    expect(StyleSheet.flatten(message.parent?.props.style)).not.toHaveProperty('maxHeight');
  });

  it('can be restyled, part by part', async () => {
    await setup((own) => (
      <SkiptypeBar
        controller={own}
        renderIcon={(status) => (status === 'idle' ? <Text>icon</Text> : undefined)}
        styles={{ button: { borderRadius: 4 }, text: { fontSize: 30 }, bar: { padding: 1 } }}
        style={{ padding: 2 }}
        lines={1}
      />
    ));
    expect(screen.getByText('icon')).toBeOnTheScreen();
    expect(screen.getByTestId('skiptype-mic')).toHaveStyle({ borderRadius: 4, width: 48 });
    // Taller lines, so that bigger text isn't cut off.
    expect(screen.getByText('Speak up')).toHaveStyle({ fontSize: 30, lineHeight: 39 });
    await press('Fill by voice');
    expect(screen.queryByText('icon')).toBeNull();
  });
});

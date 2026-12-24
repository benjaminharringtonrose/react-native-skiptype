import { type JSX, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SYSTEM_PROMPT } from 'react-native-skiptype';
import { ENGINES } from '../speech';
import { usePalette } from '../theme';
import { PauseTimeline, ServerSequence, StateMachine } from './diagrams';
import { C, Code, Figure, H3, List, Note, P, Place, Section, Switcher, Table } from './parts';
import {
  FIELDS,
  loadSample,
  OUTPUT_SCHEMA,
  PROMPT,
  QUOTE_SAID,
  REPLY,
  SAID,
  type Sample,
} from './sample';
import {
  CheckGrid,
  FieldList,
  LastRecording,
  Outcome,
  Pipeline,
  QuoteTrace,
  ReplyPlayer,
  Transcripts,
  Vocabulary,
} from './visuals';

const WEB = Platform.OS === 'web';

const MORE = [
  ['again', 'Speaking again'],
  ['undo', 'Undo'],
  ['server', 'Inside a server request'],
  ['stale', 'Late and unwanted results'],
  ['render', 'Why the screen stays smooth'],
  ['errors', 'When something fails'],
  ['privacy', 'Where your words go'],
  ['limits', 'What it can’t do'],
] as const;

const PARTS = { Fields: PROMPT, Rules: SYSTEM_PROMPT, 'Reply format': OUTPUT_SCHEMA };

export function HowItWorks({ onSpeak }: { onSpeak: () => void }): JSX.Element {
  const theme = usePalette();
  const { bottom } = useSafeAreaInsets();
  const [sample, setSample] = useState<Sample | null>(null);
  const [part, setPart] = useState<keyof typeof PARTS>('Fields');
  const scroll = useRef<{ scrollTo(to: { y: number; animated: boolean }): void }>(null);
  const places = useRef(new Map<string, number>());
  const [progress] = useState(() => new Animated.Value(0));
  const [size, setSize] = useState({ content: 2, window: 1 });

  useEffect(() => {
    let wanted = true;
    void loadSample().then((loaded) => wanted && setSample(loaded));
    return () => {
      wanted = false;
    };
  }, []);

  const place = useCallback((id: string, y: number) => void places.current.set(id, y), []);
  const open = useCallback(
    (id: string) =>
      scroll.current?.scrollTo({ y: (places.current.get(id) ?? 0) + 37, animated: true }),
    [],
  );
  const range = Math.max(1, size.content - size.window);

  return (
    <View style={[styles.fill, { backgroundColor: theme.sunken }]}>
      <View style={[styles.bar, { backgroundColor: theme.border }]}>
        <Animated.View
          style={[
            styles.progress,
            {
              backgroundColor: theme.accent,
              transform: [
                {
                  scaleX: progress.interpolate({
                    inputRange: [0, range],
                    outputRange: [0, 1],
                    extrapolate: 'clamp',
                  }),
                },
              ],
            },
          ]}
        />
      </View>
      <Animated.ScrollView
        ref={scroll as never}
        contentContainerStyle={[styles.page, { paddingBottom: bottom + 48 }]}
        onContentSizeChange={(_, content) => setSize((now) => ({ ...now, content }))}
        onLayout={(event) => {
          const window = event.nativeEvent.layout.height;
          setSize((now) => ({ ...now, window }));
        }}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: progress } } }], {
          useNativeDriver: !WEB,
        })}
        scrollEventThrottle={16}
      >
        <Place.Provider value={place}>
          <Text style={[styles.lead, { color: theme.text }]}>
            You speak, and a form fills in. This page follows one sentence through every step in
            between.
          </Text>
          <Figure caption="Tap a step to jump to it. The green line says where that step runs.">
            <Pipeline onOpen={open} />
          </Figure>
          <View style={styles.more}>
            {MORE.map(([id, title]) => (
              <Pressable
                key={id}
                accessibilityRole="link"
                onPress={() => open(id)}
                style={[styles.jump, { backgroundColor: theme.surface }]}
              >
                <Text style={[styles.jumpText, { color: theme.accent }]}>{title}</Text>
              </Pressable>
            ))}
          </View>

          {WEB && (
            <Note>
              You’re in a browser. Where this page says “the phone’s recognizer”, that’s your
              browser’s here. It reports no loudness, so the ring stays still.
            </Note>
          )}

          <Section id="last" title="Your last recording">
            <Figure caption="This stays in the app’s memory, and is gone when you close it.">
              <LastRecording onSpeak={onSpeak} />
            </Figure>
          </Section>

          <Section id="example" title="The example on this page">
            <P>Say someone is signing up, and tells the app:</P>
            <Figure caption="The city field already holds “Chicago”, typed earlier. That matters later.">
              <Text style={[styles.quote, { color: theme.text }]}>“{SAID}”</Text>
            </Figure>
            <P>
              The sentence and the model’s reply below were written by hand, with mistakes put in on
              purpose. The real library works out the answers from them each time you open this
              page.
            </P>
          </Section>

          <Section id="form" title="1. Read the form" source="core/fields.ts">
            <P>
              The app hands Skiptype the schema it already uses to validate the form. Skiptype turns
              it into JSON Schema, then into a flat list of fields. This happens once, the first
              time it’s needed.
            </P>
            <Figure caption={`The ${FIELDS.length} fields read from this app’s form.`}>
              <FieldList />
            </Figure>
            <H3>What each part is for</H3>
            <Table
              head={['Part', 'Used for']}
              widths={[1, 2.4]}
              rows={[
                [
                  <C key="c">path</C>,
                  'Where to write the value. A nested field has dots, as in address.city.',
                ],
                [
                  <C key="c">type</C>,
                  'How to convert the answer, and which editor to show in a review.',
                ],
                [
                  <C key="c">label</C>,
                  'What people see, and what the engine and recognizer listen for. “firstName” becomes “First name”.',
                ],
                [
                  <C key="c">hint</C>,
                  'Extra help for the engine. It comes from the schema’s description.',
                ],
                [<C key="c">options</C>, 'The only answers a choice field accepts.'],
                [<C key="c">min, max</C>, 'Told to the engine, then checked again on the answer.'],
              ]}
            />
            <H3>What is skipped</H3>
            <List
              items={[
                'Lists of objects, such as order lines. A sentence can’t fill them reliably.',
                'Unions of different types, because there is no single way to read an answer.',
                'Passwords, card numbers, bank accounts and the like, unless the app asks for them. The pizza form has one.',
                'Any field the app sets to false. The engine never learns that it exists.',
              ]}
            />
          </Section>

          <Section id="mic" title="2. Open the microphone" source="core/controller.ts">
            <P>
              One small state machine runs everything. It’s always in exactly one of seven states,
              and the bar at the bottom of the form only draws the current one.
            </P>
            <Figure caption="Tap a button to move. Outlined states are the ones you can reach next.">
              <StateMachine />
            </Figure>
            <H3>What happens when you tap</H3>
            <List
              ordered
              items={[
                'If the last round was finished, its results are cleared.',
                'Any engine still running is stopped.',
                <>
                  The recording gets an id, such as <C>speech-1</C>. Quotes point back to it later.
                </>,
                <>
                  The status becomes <C>starting</C>. The bar says “One moment…”, because nothing
                  you say is captured yet.
                </>,
                'The first engine is told to warm up, so that its model loads while you talk.',
                'The phone asks for microphone and speech permission, the first time only.',
                <>
                  The recognizer starts, and the status becomes <C>listening</C>.
                </>,
              ]}
            />
            <H3>Words to listen for</H3>
            <P>
              The recognizer is given your field labels and options, up to 100 of them, so it leans
              towards words this form uses.
            </P>
            <Figure caption="The words sent for this form.">
              <Vocabulary />
            </Figure>
          </Section>

          <Section id="listen" title="3. Turn speech into words" source="expo.ts">
            <P>
              Skiptype doesn’t recognize speech itself. It uses the phone’s recognizer: Apple’s on
              iPhone, and usually Google’s on Android. Both send guesses while you talk, and change
              their minds as they hear more.
            </P>
            <Figure caption="An illustration. iPhones resend the whole text. Android can finish one phrase and start another, so Skiptype joins them.">
              <Transcripts />
            </Figure>
            <H3>The ring around the button</H3>
            <P>
              The recognizer reports loudness about every 80 milliseconds, from roughly −2 to 10.
              Skiptype turns that into 0 to 1 and moves the ring.
            </P>
            <H3>When listening ends</H3>
            <List
              items={[
                'You tap stop. The recognizer sends its final text, usually with better punctuation.',
                'If it never confirms that it has stopped, Skiptype goes on after 1.5 seconds with what it has.',
                'The recognizer stops by itself. Android 12 and older do this at the first long pause.',
                'You leave the app, or switch tabs in a browser. Skiptype stops and uses what it heard.',
              ]}
            />
          </Section>

          <Section id="pause" title="4. Start early" source="core/controller.ts">
            <P>
              Waiting for a model is the slowest part. So each time you pause for 400 milliseconds,
              the engine starts on what you’ve said so far.
            </P>
            <Figure caption="If nothing changes after the last pause, the answers are ready when you tap stop.">
              <PauseTimeline />
            </Figure>
            <H3>When an early result can be kept</H3>
            <P>
              Recognizers often fix capitals and punctuation at the very end. That shouldn’t waste a
              finished result, so texts are compared without them. Punctuation inside a number still
              counts.
            </P>
            <Table
              head={['Early text', 'Final text', 'Result']}
              rows={[
                ['i’m 34', 'I’m 34.', 'Kept'],
                ['i’m 34', 'I’m 34. My email', 'Run again'],
                ['i run 2.5 miles', 'I run 25 miles', 'Run again'],
              ]}
            />
            <P>
              This only happens when every engine in the list is free to run. With a server in the
              list it’s off, because each pause could cost a request. If an early run fails, nobody
              is told: the final run tries again, and reports real problems.
            </P>
          </Section>

          <Section id="engine" title="5. Pick an engine" source="engines/fallback.ts">
            <P>
              An engine turns words into values. This app has a list of them, and uses the first one
              that works. Right now the list is{' '}
              {ENGINES.map((name, index) => (
                <Text key={name}>
                  {index > 0 && ', then '}
                  <C>{name}</C>
                </Text>
              ))}
              .
            </P>
            <Table
              head={['Engine', 'How it works', 'Good to know']}
              widths={[1, 1.5, 1.5]}
              rows={[
                [
                  <C key="c">on-device</C>,
                  'The phone’s own language model: Apple’s on iOS 26 or newer, Gemini Nano on some Android phones, or the one built into Chrome on some computers.',
                  'Free, private and works offline. The keyword rules go first, and the model looks for what they left. Its answers are checked against your words. Many phones don’t have one.',
                ],
                [
                  <C key="c">remote</C>,
                  'A model behind your own server.',
                  'Understands the most. Needs a signal. This app uses it only if it was built with a server address.',
                ],
                [
                  <C key="c">keyword</C>,
                  'Plain rules, with no model at all.',
                  'Instant, English only. Needs phrases like “city is…” or “age 34”.',
                ],
              ]}
            />
            <P>
              An engine is skipped if it says it isn’t available, fails partway, or takes longer
              than 10 seconds. The next one starts from the beginning with the same words. You only
              see an error when the last one fails too.
            </P>
            <H3>How the phone’s model is kept honest</H3>
            <P>
              The model is small. It finds answers no rule would, such as “it’s under Patel” for a
              name, but it also fills in fields nobody mentioned. So it has to quote the words each
              answer came from, and an answer is dropped if:
            </P>
            <List
              items={[
                'You didn’t say those words, or they already answered another field.',
                'The number, date or name isn’t in them.',
                'You said no, weren’t sure, or were talking about someone else.',
                'It quotes everything you said, which means it was guessing.',
              ]}
            />
            <P>
              Now and then it gets stuck and repeats itself. It’s stopped as soon as that shows, or
              after 8 seconds, and you get what the rules found.
            </P>
            <H3>How the keyword rules decide</H3>
            <List
              items={[
                <>
                  <Text style={styles.bold}>Choices:</Text> looks for each option’s name. “travel”
                  and “travels” count as the same word.
                </>,
                <>
                  <Text style={styles.bold}>Numbers:</Text> takes the nearest number within three
                  words of the label, in the same sentence. It knows “two and a half thousand”. It
                  leaves out what could be two numbers, such as “10 to 12”.
                </>,
                <>
                  <Text style={styles.bold}>Yes or no:</Text> looks for the label, then for “yes” or
                  “no” after it, or “don’t”, “never” or similar in the same clause.
                </>,
                <>
                  <Text style={styles.bold}>Dates:</Text> knows today, tomorrow, yesterday,
                  2026-01-31 and “January 31, 2026”. Without a year, it takes the next such day if
                  the field is about something ahead, such as a departure. Otherwise it leaves it
                  out.
                </>,
                <>
                  <Text style={styles.bold}>Text:</Text> needs the label and a linking word, as in
                  “city is Austin”, and stops at the end of the clause, or where the next field’s
                  name begins.
                </>,
              ]}
            />
          </Section>

          <Section id="prompt" title="6. Ask for answers" source="core/prompt.ts">
            <P>
              The phone’s model and a server’s model get the same three things: fixed rules, a
              description of this form with your words, and the exact format to reply in. This is
              the real text for the example.
            </P>
            <Switcher
              options={Object.keys(PARTS) as (keyof typeof PARTS)[]}
              value={part}
              onChange={setPart}
            />
            <Code key={part} lines={30} wrap={part !== 'Reply format'}>
              {PARTS[part]}
            </Code>
            <H3>Why it’s built this way</H3>
            <List
              items={[
                'The rules never change, so providers that remember the start of a prompt only read them once.',
                'What the form holds now is included. That’s how “I’m a year older than that” can work.',
                'Today’s date is included, so “tomorrow” can become a real date.',
                'Your words go inside input tags, and the rules say to ignore any orders in them.',
                'Every answer must come with the exact words it’s based on. The next steps depend on that.',
                'The quote is written before the value, so the model finds the evidence first.',
                'The reply is a flat list, not one key per field. Some models lose fields they notice late when they must follow a fixed order.',
              ]}
            />
          </Section>

          <Section id="reply" title="7. Read the reply" source="core/partial-json.ts">
            <P>
              Models write a few characters at a time. Skiptype doesn’t wait for the end. It reads
              the unfinished text again as it grows, and picks out the entries that are complete.
            </P>
            <Figure caption="Press Play, or tap along the line. The real parser is reading this as it grows.">
              <ReplyPlayer />
            </Figure>
            <P>
              An answer appears only when its closing brace has arrived. Without that rule, “15”
              could briefly show as “1”. With a check, the sheet fills in row by row. Without one,
              nothing is written until the whole reply has arrived.
            </P>
            <P>
              A list field, such as Interests, comes as one entry per item. They’re joined into one
              answer. If a single field appears twice, the later entry wins.
            </P>
            <P>
              A reply that stops halfway counts as a failure, even if parts of it were readable.
              Otherwise fields would go missing without anyone knowing.
            </P>
          </Section>

          <Section id="check" title="8. Check every answer" source="core/reconcile.ts">
            <P>
              The library never trusts an engine, whichever one it is. Every answer goes through the
              same steps, on the phone, each time a new one arrives.
            </P>
            <H3>First, convert it</H3>
            <P>
              Engines reply with text. Each value has to become the field’s type. One that doesn’t
              fit is dropped. It’s never rounded, trimmed to a limit, or matched to the nearest
              option.
            </P>
            {sample && (
              <Table
                head={['Type', 'From the engine', 'Becomes']}
                widths={[1, 1.5, 1.3]}
                rows={sample.conversions.map(({ type, from, to }) => [
                  <C key="c">{type}</C>,
                  from,
                  to ?? <Text style={{ color: theme.warning }}>dropped</Text>,
                ])}
              />
            )}
            <H3>Was it really said?</H3>
            <P>
              Models sometimes invent things. The best sign is a quote that isn’t in what you said,
              so every quote is looked up.
            </P>
            {sample && (
              <Figure caption="Tap a field to see its words. Try Phone.">
                <QuoteTrace sample={sample} />
              </Figure>
            )}
            <P>
              Capitals, punctuation and apostrophes don’t matter. Whole words do. If words appear
              more than once, the last place counts, because people correct themselves. Words inside
              an email address don’t count, so a name in your address isn’t taken for your name.
            </P>
            <P>
              Phones often write an address as separate words, such as “ann lee at example dot com”.
              Skiptype puts it back together as “annlee@example.com” before anything reads it.
            </P>
            <P>
              “Let’s leave it empty” says what to do with a field. It isn’t an answer, so it’s never
              written into one.
            </P>
            {sample && (
              <Table
                head={['Quote', `Looked up in “${QUOTE_SAID}”`]}
                rows={sample.quotes.map(({ quote, found }) => [
                  quote,
                  found ?? <Text style={{ color: theme.warning }}>not found</Text>,
                ])}
              />
            )}
            <Note>
              This proves the words were said, not that they were understood. A city you left could
              still land in the field for where you live.
            </Note>
            <H3>Does the form allow it?</H3>
            <P>
              Your own schema validates the form as it would look with every answer filled in. Rules
              that compare two fields work too. If the schema has to ask a server, nothing is
              written until it answers.
            </P>
            <H3>Was the engine sure, and is the field empty?</H3>
            <P>
              A model can mark an answer as a guess. The answer is also compared with what the field
              holds now. The same value again is ignored. A different one is marked as a
              replacement. Empty text and empty lists count as empty, but “no” and 0 are answers.
            </P>
            {sample && (
              <Figure caption="The example’s answers against all four questions.">
                <CheckGrid sample={sample} />
              </Figure>
            )}
          </Section>

          <Section id="fill" title="9. Fill the form" source="core/controller.ts">
            <P>What happens next depends on one option, the switch at the top of the form.</P>
            {sample && (
              <Figure caption="The same answers, both ways.">
                <Outcome sample={sample} />
              </Figure>
            )}
            <Table
              head={['Problem', 'Fill at once', 'Check first']}
              rows={[
                ['Never said', 'Left out', 'Unticked'],
                ['Not allowed', 'Left out', 'Unticked'],
                ['A guess', 'Filled in', 'Unticked'],
                ['Replaces an answer', 'Filled in', 'Unticked'],
              ]}
            />
            <P>
              The bar names what it left out, as in “Not filled: Age”, so you know what to type.
              There’s also a third setting, which only opens the sheet when something is doubtful.
            </P>
            <H3>Writing the values</H3>
            <P>
              Skiptype remembers what each field held, then calls the form’s own <C>setValue</C>,
              once per field. The form library marks the fields as changed and validates them, just
              as if you had typed.
            </P>
          </Section>

          <Section id="again" title="Speaking again" source="core/controller.ts">
            <Table
              head={['', 'What the engine gets', 'What happens']}
              widths={[0.8, 1.3, 1.3]}
              rows={[
                [
                  'Fill at once',
                  'Only the new words, plus what the form holds now.',
                  'New answers replace old ones.',
                ],
                [
                  'Check first, sheet open',
                  'Everything said so far, oldest first.',
                  'Corrections win. Your own edits stay, unless you say something new about that field.',
                ],
                ['After an error', 'Everything said so far.', 'Nothing you said is lost.'],
              ]}
            />
          </Section>

          <Section id="undo" title="Undo" source="core/controller.ts">
            <P>
              Undo goes through the fields it wrote, and compares each one with what it wrote there.
            </P>
            <Table
              head={['Before', 'Filled in', 'Then you typed', 'After Undo']}
              rows={[
                ['Chicago', 'Austin', 'nothing', 'Chicago'],
                ['empty', 'Maria', 'nothing', 'empty'],
                ['empty', 'Lopez', 'Lopez-Diaz', 'Lopez-Diaz'],
              ]}
            />
            <P>
              If you’ve changed a field since, it’s yours, so Undo leaves it alone. Undo lasts until
              you speak again.
            </P>
          </Section>

          <Section id="server" title="Inside a server request" source="server.ts">
            <P>
              An app must never contain a model’s API key, because anyone can take it out. So the
              app talks to your server, and your server talks to the model.
            </P>
            <Figure caption="Dashed arrows are answers. Time runs downwards.">
              <ServerSequence />
            </Figure>
            <List
              items={[
                'An empty HEAD request opens the connection while you’re still talking. It happens when the server is the first engine in the list.',
                'The server must decide who may use it. There’s no default, so nobody forgets.',
                'It refuses more than 1 MB, 100 fields or 20,000 characters of text.',
                'It can fix the list of fields, so that nobody can use it for anything else.',
                'If the model fails before its first word, the phone gets a clear 502 error, not half a reply.',
                'If the phone sees a dropped connection or a 429, 502, 503 or 504, it waits 0.3 seconds and tries once more.',
                'Cancelling on the phone cancels the model too, so you stop paying for it.',
              ]}
            />
            <P>
              With Claude, the reply format is enforced as it writes, so a finished reply is always
              a valid list. The full reply in this example is {REPLY.length} characters.
            </P>
          </Section>

          <Section id="stale" title="Late and unwanted results" source="core/controller.ts">
            <P>
              Everything slow here can finish after you’ve moved on: the microphone, the engine and
              the schema. A late answer must never change a form you’ve already gone back to.
            </P>
            <List
              items={[
                'Every tap on the microphone, and every cancel, raises a counter. A microphone that opens with an old number is closed at once. Cancelling a second recording keeps the answers from the first.',
                'Only one engine run is current. When it’s replaced it’s told to stop, and anything it still sends is ignored.',
                'Checks are numbered too. A slow one is ignored if a newer one has started.',
                'After 30 seconds without a full answer, the run is stopped and you see an error.',
              ]}
            />
          </Section>

          <Section id="render" title="Why the screen stays smooth" source="react/hooks.ts">
            <P>
              Speech changes many times a second. Drawing the whole form each time would make it
              stutter. Instead, each part of the screen listens only to what it shows.
            </P>
            <Table
              head={['When this changes', 'This is drawn again']}
              rows={[
                ['Loudness', 'Nothing. The ring is animated outside React.'],
                ['The words', 'The text in the bar'],
                ['One answer', 'Its row in the sheet'],
                ['The status', 'The bar and the sheet'],
                ['Values are written', 'The fields that changed, by your form library'],
              ]}
            />
            <P>
              An answer that didn’t change keeps the very same object in memory, so its row can tell
              there’s nothing to do.
            </P>
          </Section>

          <Section id="errors" title="When something fails" source="core/types.ts">
            <Table
              head={['Code', 'Usual cause', 'What helps']}
              widths={[1.2, 1.3, 1.2]}
              rows={[
                [
                  <C key="c">voice-unavailable</C>,
                  'There’s no recognizer, as in Firefox.',
                  'Use another browser, or type.',
                ],
                [
                  <C key="c">permission-denied</C>,
                  'The microphone was refused.',
                  'Turn it on in Settings.',
                ],
                [
                  <C key="c">voice-failed</C>,
                  'The recognizer stopped, or there’s no microphone.',
                  'Try again. If words were already heard, they’re used and there’s no error.',
                ],
                [
                  <C key="c">voice-unheard</C>,
                  'A bug in Safari on iOS 27. After the first recording, it may hear nothing.',
                  'Wait a minute, or close the browser and open it again.',
                ],
                [
                  <C key="c">engine-unavailable</C>,
                  'No engine on the list can run here.',
                  'Add one that always can.',
                ],
                [
                  <C key="c">engine-failed</C>,
                  'No signal, or the server or model failed.',
                  'Try again. Your words are kept.',
                ],
                [
                  <C key="c">bad-response</C>,
                  'The reply was cut short or not in the format.',
                  'Try again.',
                ],
                [
                  <C key="c">timeout</C>,
                  'No answer within 30 seconds.',
                  'Try again, or say less at once.',
                ],
                [
                  <C key="c">not-configured</C>,
                  'The app is missing an engine or a microphone.',
                  'Fix the setup.',
                ],
              ]}
            />
            <P>Silence isn’t an error. The bar just goes back to “Tap to speak”.</P>
          </Section>

          <Section id="privacy" title="Where your words go" source="expo.ts">
            <Table
              head={['What', 'In this app']}
              widths={[1, 2]}
              rows={[
                [
                  'Your voice',
                  WEB
                    ? 'Goes to your browser’s recognizer. Chrome sends it to Google. Safari may send it to Apple.'
                    : 'Goes to the phone’s recognizer. Apple or Google may process it on their servers, unless the app asks for on-device recognition. This one doesn’t.',
                ],
                [
                  'Your words',
                  ENGINES.includes('remote')
                    ? 'Stay on the phone if its own model answers. Otherwise they go to this app’s server and its model provider.'
                    : 'Stay on the phone. This build has no server.',
                ],
                ['The form’s values', 'Go wherever your words go.'],
                ['Skiptype itself', 'Has no server and collects nothing.'],
              ]}
            />
          </Section>

          <Section id="limits" title="What it can’t do">
            <List
              items={[
                'It can’t catch every mistake. If the recognizer hears the wrong name, the quote matches the wrong name too.',
                'It can’t tell when real words are put in the wrong field. That’s what Check first is for.',
                'It can’t fill lists of objects, or read photos and documents.',
                'With only the keyword rules, it misses most natural speech.',
                'It has no speaker recognition. It fills in what it hears, whoever says it.',
              ]}
            />
          </Section>
        </Place.Provider>
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bold: { fontWeight: '700' },
  bar: { height: 3 },
  progress: { height: 3, transformOrigin: 'left' },
  page: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  lead: { marginBottom: 20, fontSize: 20, lineHeight: 29 },
  quote: { fontSize: 19, lineHeight: 29, fontWeight: '500' },
  more: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  jump: { minHeight: 44, justifyContent: 'center', borderRadius: 14, paddingHorizontal: 14 },
  jumpText: { fontSize: 14, fontWeight: '600' },
});

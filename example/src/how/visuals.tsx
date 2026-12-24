import { type JSX, useEffect, useState } from 'react';
import { type GestureResponderEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  defaultStrings,
  type Field,
  formatValue,
  parseReply,
  type Suggestion,
} from 'react-native-skiptype';
import { usePalette } from '../theme';
import { useTrace } from '../trace';
import { C, MONO, P, Switcher } from './parts';
import { BEFORE, FIELDS, REPLY, SAID, type Sample, VOCABULARY } from './sample';

// Visuals that run on real data: the library's own output for the example, or for
// the last thing you said.

const show = (value: unknown, field: Field): string =>
  typeof value === 'boolean' ? (value ? 'Yes' : 'No') : formatValue(value, field);

function Chip({ text, tone = 'plain' }: { text: string; tone?: 'plain' | 'warn' }): JSX.Element {
  const theme = usePalette();
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: tone === 'warn' ? theme.warningSurface : theme.sunken },
      ]}
    >
      <Text style={[styles.chipText, { color: tone === 'warn' ? theme.warning : theme.text }]}>
        {text}
      </Text>
    </View>
  );
}

/** Every step in one picture. Each one jumps to its section. */
export function Pipeline({ onOpen }: { onOpen: (id: string) => void }): JSX.Element {
  const theme = usePalette();
  const steps = [
    ['form', 'Read the form', 'Your schema becomes a list of 10 fields.', 'Phone'],
    ['mic', 'Open the microphone', 'Permission, then the phone’s speech recognizer.', 'Phone'],
    [
      'listen',
      'Turn speech into words',
      'The recognizer keeps revising its guess.',
      'Phone, or Apple or Google',
    ],
    ['pause', 'Start early', 'Pauses are used to work ahead.', 'Phone'],
    ['engine', 'Pick an engine', 'The phone’s model, your server, or plain rules.', 'Phone'],
    [
      'prompt',
      'Ask for answers',
      'Fields and words go in. Quotes and values come out.',
      'Phone or your server',
    ],
    ['reply', 'Read the reply', 'Finished answers appear while the rest arrive.', 'Phone'],
    [
      'check',
      'Check every answer',
      'Was it said? Is it allowed? Does it replace something?',
      'Phone',
    ],
    ['fill', 'Fill the form', 'At once, or after you agree. Undo is one tap.', 'Phone'],
  ] as const;
  return (
    <View>
      {steps.map(([id, title, text, where], index) => (
        <Pressable
          key={id}
          accessibilityRole="button"
          accessibilityHint="Goes to this section"
          onPress={() => onOpen(id)}
          style={styles.step}
        >
          <View style={styles.rail}>
            <View style={[styles.dot, { backgroundColor: theme.accent }]}>
              <Text style={[styles.dotText, { color: theme.onAccent }]}>{index + 1}</Text>
            </View>
            {index < steps.length - 1 && (
              <View style={[styles.wire, { backgroundColor: theme.border }]} />
            )}
          </View>
          <View style={styles.stepText}>
            <Text style={[styles.strong, { color: theme.text }]}>{title}</Text>
            <Text style={[styles.small, { color: theme.muted }]}>{text}</Text>
            <Text style={[styles.where, { color: theme.accent }]}>{where}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/** The fields the library reads out of this app's schema. */
export function FieldList(): JSX.Element {
  const theme = usePalette();
  return (
    <View>
      {FIELDS.map((field, index) => (
        <View
          key={field.path}
          style={[styles.fieldRow, index > 0 && styles.line, { borderColor: theme.border }]}
        >
          <Text style={[styles.mono, { color: theme.text }]}>{field.path}</Text>
          <View style={styles.chips}>
            <Chip text={field.type} />
            {field.required && <Chip text="required" />}
            {field.minimum !== undefined && <Chip text={`min ${field.minimum}`} />}
            {field.maximum !== undefined && <Chip text={`max ${field.maximum}`} />}
            {field.options && <Chip text={`${field.options.length} options`} />}
            {field.hint && <Chip text={`“${field.hint}”`} />}
          </View>
        </View>
      ))}
    </View>
  );
}

export function Vocabulary(): JSX.Element {
  return (
    <View style={styles.chips}>
      {VOCABULARY.map((word) => (
        <Chip key={word} text={word} />
      ))}
    </View>
  );
}

/** Steps through frames by itself, on request only. */
function usePlayer(length: number, every: number, start: number) {
  const [at, setAt] = useState(start);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setAt((now) => Math.min(now + 1, length)), every);
    return () => clearInterval(timer);
  }, [playing, every, length]);
  const done = at >= length;
  useEffect(() => {
    if (done) setPlaying(false);
  }, [done]);
  return {
    at,
    playing,
    seek: (to: number) => {
      setPlaying(false);
      setAt(Math.max(0, Math.min(length, Math.round(to))));
    },
    toggle: () => {
      if (done) setAt(0);
      setPlaying(!playing);
    },
  };
}

function Controls({
  player,
  length,
  label,
}: {
  player: ReturnType<typeof usePlayer>;
  length: number;
  label: string;
}): JSX.Element {
  const theme = usePalette();
  const [width, setWidth] = useState(1);
  const { at, playing, seek, toggle } = player;
  const jump = (event: GestureResponderEvent) =>
    seek((event.nativeEvent.locationX / width) * length);
  return (
    <View style={styles.controls}>
      <Pressable
        accessibilityRole="button"
        onPress={toggle}
        style={[styles.play, { backgroundColor: theme.accent }]}
      >
        <Text style={[styles.playText, { color: theme.onAccent }]}>
          {playing ? 'Pause' : at >= length ? 'Replay' : 'Play'}
        </Text>
      </Pressable>
      <Pressable
        accessible
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        accessibilityLabel={label}
        accessibilityRole="adjustable"
        accessibilityValue={{ min: 0, max: length, now: at }}
        onAccessibilityAction={({ nativeEvent }) =>
          seek(at + (nativeEvent.actionName === 'increment' ? 1 : -1) * Math.ceil(length / 10))
        }
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={jump}
        style={styles.track}
      >
        <View pointerEvents="none" style={[styles.groove, { backgroundColor: theme.sunken }]}>
          <View
            style={[
              styles.fillBar,
              { backgroundColor: theme.accent, width: `${(at / length) * 100}%` },
            ]}
          />
        </View>
      </Pressable>
    </View>
  );
}

const HEARD = {
  iPhone: [
    ['Annual', 'Annual'],
    ['Annual surface', 'Annual surface'],
    ['Annual service for', 'Annual service for'],
    ['Annual service for Mrs O’Connor', 'Annual service for Mrs O’Connor'],
    ['Annual service for Mrs Okafor.', 'Annual service for Mrs Okafor.'],
    ['Annual service for Mrs Okafor. It took', 'Annual service for Mrs Okafor. It took'],
    [
      'Annual service for Mrs Okafor. It took two hours.',
      'Annual service for Mrs Okafor. It took two hours.',
    ],
  ],
  Android: [
    ['Annual', 'Annual'],
    ['Annual service', 'Annual service'],
    ['Annual service for Mrs Okafor (final)', 'Annual service for Mrs Okafor'],
    ['It', 'Annual service for Mrs Okafor It'],
    ['It took two', 'Annual service for Mrs Okafor It took two'],
    ['It took two hours (final)', 'Annual service for Mrs Okafor It took two hours'],
  ],
} as const;

/** How each platform's recognizer reports, and what the library makes of it. */
export function Transcripts(): JSX.Element {
  const [phone, setPhone] = useState<keyof typeof HEARD>('iPhone');
  return (
    <>
      <Switcher options={['iPhone', 'Android']} value={phone} onChange={setPhone} />
      <TranscriptPlayer key={phone} frames={HEARD[phone]} />
    </>
  );
}

function TranscriptPlayer({
  frames,
}: {
  frames: readonly (readonly [string, string])[];
}): JSX.Element {
  const theme = usePalette();
  const player = usePlayer(frames.length, 900, 2);
  const [event, result] = frames[player.at - 1] ?? ['', ''];
  return (
    <>
      <Text style={[styles.small, { color: theme.muted }]}>The phone reports</Text>
      <Text style={[styles.mono, styles.two, { color: theme.text }]}>{event || '…'}</Text>
      <Text style={[styles.small, { color: theme.muted }]}>Skiptype’s transcript</Text>
      <Text style={[styles.strong, styles.two, { color: theme.text }]}>{result || '…'}</Text>
      <Controls player={player} length={frames.length} label="Recognizer updates" />
    </>
  );
}

const CHUNK = 9;

/** The reply arriving a few characters at a time, read by the real parser. */
export function ReplyPlayer(): JSX.Element {
  const theme = usePalette();
  const length = Math.ceil(REPLY.length / CHUNK);
  const player = usePlayer(length, 70, Math.round(length * 0.45));
  const text = REPLY.slice(0, player.at * CHUNK);
  const found = parseReply(text, FIELDS) ?? {};
  return (
    <>
      <View style={[styles.stream, { backgroundColor: theme.sunken }]}>
        <Text style={[styles.reply, { color: theme.text }]}>
          {text}
          <Text style={{ color: theme.accent }}>▍</Text>
        </Text>
      </View>
      <Text style={[styles.small, { color: theme.muted }]}>
        Finished answers: {Object.keys(found).length}
      </Text>
      <View style={[styles.chips, styles.chipSpace]}>
        {Object.entries(found).map(([path, { value }]) => (
          <Chip key={path} text={`${path}: ${[value].flat().join(', ')}`} />
        ))}
      </View>
      <Controls player={player} length={length} label="How much of the reply has arrived" />
    </>
  );
}

/** Where in the sentence each answer came from. */
export function QuoteTrace({ sample }: { sample: Sample }): JSX.Element {
  const theme = usePalette();
  const { suggestions, paths } = sample.direct.state;
  const [path, setPath] = useState('customer');
  const picked = suggestions[path];
  const [start, end] = picked?.evidence?.range ?? [0, 0];
  return (
    <>
      <Text style={[styles.said, { color: theme.text }]}>
        {SAID.slice(0, start)}
        <Text style={{ backgroundColor: theme.highlight }}>{SAID.slice(start, end)}</Text>
        {SAID.slice(end)}
      </Text>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.small, styles.two, { color: end ? theme.muted : theme.warning }]}
      >
        {end
          ? `“${picked?.evidence?.quote}” is at characters ${start} to ${end}.`
          : `“${picked?.evidence?.quote}” isn’t in the sentence, so ${show(picked?.value, picked?.field as Field)} was made up.`}
      </Text>
      <View style={styles.chips}>
        {paths.map((name) => {
          const on = name === path;
          return (
            <Pressable
              key={name}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              hitSlop={4}
              onPress={() => setPath(name)}
              style={[styles.pick, { backgroundColor: on ? theme.accent : theme.sunken }]}
            >
              <Text style={[styles.chipText, { color: on ? theme.onAccent : theme.text }]}>
                {suggestions[name]?.field.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const TESTS: { flag: Suggestion['flags'][number]; title: string }[] = [
  { flag: 'ungrounded', title: 'Said' },
  { flag: 'invalid', title: 'Allowed' },
  { flag: 'unsure', title: 'Sure' },
  { flag: 'overwrites', title: 'New' },
];

/** Every answer against every check. */
export function CheckGrid({ sample }: { sample: Sample }): JSX.Element {
  const theme = usePalette();
  const { suggestions, paths } = sample.direct.state;
  return (
    <View>
      <View style={styles.gridRow}>
        <Text style={[styles.gridName, styles.small, { color: theme.muted }]}>Answer</Text>
        {TESTS.map(({ title }) => (
          <Text key={title} style={[styles.gridCell, styles.tiny, { color: theme.muted }]}>
            {title}
          </Text>
        ))}
      </View>
      {paths.map((path) => {
        const found = suggestions[path];
        if (!found) return null;
        const failed = TESTS.filter(({ flag }) => found.flags.includes(flag));
        return (
          <View
            key={path}
            accessible
            accessibilityLabel={`${found.field.label}, ${show(found.value, found.field)}. ${
              failed.length ? `Fails: ${failed.map((test) => test.title).join(', ')}` : 'Passes all'
            }`}
            style={[styles.gridRow, styles.line, { borderColor: theme.border }]}
          >
            <View style={styles.gridName}>
              <Text style={[styles.tiny, { color: theme.muted }]}>{found.field.label}</Text>
              <Text style={[styles.strong, { color: theme.text }]}>
                {show(found.value, found.field)}
              </Text>
            </View>
            {TESTS.map(({ flag }) => {
              const bad = found.flags.includes(flag);
              return (
                <View key={flag} style={styles.gridCell}>
                  <View
                    style={[
                      styles.mark,
                      { backgroundColor: bad ? theme.warningSurface : theme.sunken },
                    ]}
                  >
                    <Text style={{ color: bad ? theme.warning : theme.accent, fontWeight: '700' }}>
                      {bad ? '✕' : '✓'}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

/** The same answers in both modes. */
export function Outcome({ sample }: { sample: Sample }): JSX.Element {
  const theme = usePalette();
  const [mode, setMode] = useState<'Fill at once' | 'Check first'>('Fill at once');
  const direct = mode === 'Fill at once';
  const { state } = direct ? sample.direct : sample.reviewed;
  return (
    <>
      <Switcher options={['Fill at once', 'Check first']} value={mode} onChange={setMode} />
      <View>
        {state.paths.map((path, index) => {
          const found = state.suggestions[path];
          if (!found) return null;
          const { field, value, included, flags, issue } = found;
          const before = (BEFORE as Record<string, unknown>)[path];
          const why = flags
            .map((flag) => (flag === 'invalid' && issue) || defaultStrings.flags[flag])
            .join(', ');
          const result = direct
            ? included
              ? before && String(before)
                ? `Filled in, replacing ${before}`
                : 'Filled in'
              : 'Left out'
            : included
              ? 'Starts ticked'
              : 'Starts unticked';
          return (
            <View
              key={path}
              style={[styles.outcome, index > 0 && styles.line, { borderColor: theme.border }]}
            >
              <View style={styles.grow}>
                <Text style={[styles.tiny, { color: theme.muted }]}>{field.label}</Text>
                <Text style={[styles.strong, { color: theme.text }, !included && styles.struck]}>
                  {show(value, field)}
                </Text>
                {why !== '' && <Text style={[styles.tiny, { color: theme.warning }]}>{why}</Text>}
              </View>
              <Text style={[styles.verdict, { color: included ? theme.accent : theme.warning }]}>
                {result}
              </Text>
            </View>
          );
        })}
      </View>
    </>
  );
}

/** What the library did with the last thing you said in this app. */
export function LastRecording({ onSpeak }: { onSpeak: () => void }): JSX.Element {
  const theme = usePalette();
  const trace = useTrace();
  if (!trace) {
    return (
      <>
        <P>Nothing yet. Speak into the form, then come back to see what happened at each step.</P>
        <Pressable
          accessibilityRole="button"
          onPress={onSpeak}
          style={[styles.play, styles.start, { backgroundColor: theme.accent }]}
        >
          <Text style={[styles.playText, { color: theme.onAccent }]}>Go to the form</Text>
        </Pressable>
      </>
    );
  }
  const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
  return (
    <>
      <Text style={[styles.said, { color: theme.text }]}>“{trace.said}”</Text>
      <View style={styles.numbers}>
        {[
          ['Engine ran for', seconds(trace.duration)],
          ['You waited', seconds(trace.wait)],
          ['Answers', String(trace.answers.length)],
        ].map(([label, value]) => (
          <View key={label} style={styles.grow}>
            <Text style={[styles.number, { color: theme.text }]}>{value}</Text>
            <Text style={[styles.tiny, { color: theme.muted }]}>{label}</Text>
          </View>
        ))}
      </View>
      {trace.skipped.map(({ engine, reason }) => (
        <P key={engine}>
          <C>{engine}</C> was skipped: {reason}
        </P>
      ))}
      <P>
        Answered by <C>{trace.answeredBy}</C>.
      </P>
      <View>
        {trace.answers.map((answer) => (
          <View
            key={answer.path}
            style={[styles.outcome, styles.line, { borderColor: theme.border }]}
          >
            <View style={styles.grow}>
              <Text style={[styles.tiny, { color: theme.muted }]}>{answer.label}</Text>
              <Text style={[styles.strong, { color: theme.text }]}>{answer.value}</Text>
              {answer.quote && (
                <Text style={[styles.tiny, { color: theme.muted }]}>“{answer.quote}”</Text>
              )}
              {answer.flags.map((flag) => (
                <Text key={flag} style={[styles.tiny, { color: theme.warning }]}>
                  {(flag === 'invalid' && answer.issue) || defaultStrings.flags[flag]}
                </Text>
              ))}
            </View>
            <Text
              style={[styles.verdict, { color: answer.included ? theme.accent : theme.warning }]}
            >
              {trace.review
                ? answer.included
                  ? 'Ticked'
                  : 'Unticked'
                : answer.included
                  ? 'Filled in'
                  : 'Left out'}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  strong: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 20 },
  tiny: { fontSize: 13, lineHeight: 18 },
  mono: { fontFamily: MONO, fontSize: 14, lineHeight: 20 },
  two: { minHeight: 44 },
  line: { borderTopWidth: StyleSheet.hairlineWidth },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chipSpace: { minHeight: 128, alignContent: 'flex-start' },
  chip: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontSize: 13, fontWeight: '500' },
  step: { flexDirection: 'row', gap: 14 },
  rail: { alignItems: 'center' },
  dot: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  dotText: { fontSize: 14, fontWeight: '700' },
  wire: { flex: 1, width: 2, marginVertical: 4 },
  stepText: { flex: 1, gap: 1, paddingTop: 3, paddingBottom: 18 },
  where: { marginTop: 3, fontSize: 13, fontWeight: '600' },
  fieldRow: { gap: 7, paddingVertical: 11 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  play: {
    minWidth: 84,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    paddingHorizontal: 16,
  },
  start: { alignSelf: 'flex-start' },
  playText: { fontSize: 15, fontWeight: '600' },
  track: { flex: 1, height: 44, justifyContent: 'center' },
  groove: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fillBar: { height: 6 },
  stream: {
    height: 236,
    justifyContent: 'flex-end',
    borderRadius: 12,
    padding: 12,
    overflow: 'hidden',
  },
  reply: { fontFamily: MONO, fontSize: 12, lineHeight: 18 },
  said: { fontSize: 18, lineHeight: 28 },
  pick: { minHeight: 36, justifyContent: 'center', borderRadius: 12, paddingHorizontal: 12 },
  gridRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  gridName: { flex: 1 },
  gridCell: { width: 50, alignItems: 'center', textAlign: 'center' },
  mark: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  outcome: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  struck: { textDecorationLine: 'line-through' },
  verdict: { maxWidth: 130, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  numbers: { flexDirection: 'row', gap: 12 },
  number: { fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
});

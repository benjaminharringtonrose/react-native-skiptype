import { type JSX, type ReactNode, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { usePalette } from '../theme';

// Browsers would fall back to a serif.
const FONT = Platform.OS === 'web' && { fontFamily: 'system-ui, sans-serif' };

// Drawings of things that don't change. Each is described in words for screen readers.

function Drawing({
  label,
  height,
  children,
}: {
  label: string;
  height: number;
  children: ReactNode;
}): JSX.Element {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={styles.drawing}>
      <Svg width="100%" style={{ aspectRatio: 320 / height }} viewBox={`0 0 320 ${height}`}>
        <G {...FONT}>{children}</G>
      </Svg>
    </View>
  );
}

/** A straight arrow. */
function Arrow({
  from: [x1, y1],
  to: [x2, y2],
  color,
  dashed = false,
  width = 1.5,
}: {
  from: [number, number];
  to: [number, number];
  color: string;
  dashed?: boolean;
  width?: number;
}): JSX.Element {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const wing = (turn: number) =>
    `${x2 - 7 * Math.cos(angle + turn)} ${y2 - 7 * Math.sin(angle + turn)}`;
  return (
    <G stroke={color} strokeWidth={width} fill="none" strokeLinecap="round">
      <Line x1={x1} y1={y1} x2={x2} y2={y2} strokeDasharray={dashed ? '4 5' : undefined} />
      <Path d={`M${wing(0.5)} L${x2} ${y2} L${wing(-0.5)}`} />
    </G>
  );
}

type Status = 'idle' | 'starting' | 'listening' | 'thinking' | 'review' | 'applied' | 'error';

const NODES: Record<Status, [number, number]> = {
  idle: [60, 28],
  starting: [60, 98],
  listening: [60, 168],
  thinking: [60, 238],
  review: [60, 308],
  applied: [240, 308],
  error: [240, 168],
};
const MOVES: Record<Status, { on: string; to: Status; why: string }[]> = {
  idle: [
    { on: 'Tap the microphone', to: 'starting', why: 'Asks for permission and opens the mic.' },
  ],
  starting: [
    { on: 'The mic opens', to: 'listening', why: 'Only now is speech being captured.' },
    { on: 'Permission refused', to: 'error', why: 'The bar points to Settings.' },
    { on: 'Tap Cancel', to: 'idle', why: 'The mic closes as soon as it opens.' },
  ],
  listening: [
    { on: 'Tap stop', to: 'thinking', why: 'Waits for the final words, then for the engine.' },
    { on: 'The mic breaks', to: 'error', why: 'A phone call can do this, for example.' },
    { on: 'Tap Cancel', to: 'idle', why: 'Everything heard is thrown away.' },
  ],
  thinking: [
    { on: 'Answers are ready', to: 'applied', why: 'With “Fill at once”, they are written now.' },
    { on: 'Ready, with Check first', to: 'review', why: 'The sheet waits for a decision.' },
    { on: 'Every engine fails', to: 'error', why: 'So does taking longer than 30 seconds.' },
    { on: 'Nothing was said', to: 'idle', why: 'No engine runs when there are no words.' },
  ],
  review: [
    { on: 'Tap Fill', to: 'applied', why: 'Ticked answers are written.' },
    { on: 'Speak again', to: 'starting', why: 'New words add to the old ones.' },
    { on: 'Tap Discard', to: 'idle', why: 'The form is left as it was.' },
  ],
  applied: [
    { on: 'Tap Undo', to: 'idle', why: 'With Check first, this goes back to review instead.' },
    { on: 'Speak again', to: 'starting', why: 'Starts a fresh round.' },
  ],
  error: [
    { on: 'Tap Try again', to: 'thinking', why: 'Runs the engine again on the same words.' },
    { on: 'Tap the microphone', to: 'starting', why: 'Adds to what was already heard.' },
  ],
};

/** The state machine, one step at a time. */
export function StateMachine(): JSX.Element {
  const theme = usePalette();
  const [at, setAt] = useState<Status>('idle');
  const [why, setWhy] = useState('This is where every form starts.');
  const next = new Set(MOVES[at].map((move) => move.to));

  const edge = (from: Status, to: Status): JSX.Element => {
    const [x1, y1] = NODES[from];
    const [x2, y2] = NODES[to];
    const straight = x1 === x2;
    const down = y2 > y1;
    const live = from === at;
    return (
      <Arrow
        key={`${from}-${to}`}
        color={live ? theme.accent : theme.border}
        width={live ? 2.5 : 1.5}
        from={straight ? [x1, y1 + 18] : [x1 + 50, y1]}
        to={straight ? [x2, y2 - 19] : [x2 - 52, y2 + (y1 === y2 ? 0 : down ? -8 : 8)]}
      />
    );
  };

  return (
    <>
      <Drawing label={`State diagram. The current state is ${at}.`} height={336}>
        {edge('idle', 'starting')}
        {edge('starting', 'listening')}
        {edge('listening', 'thinking')}
        {edge('thinking', 'review')}
        {edge('starting', 'error')}
        {edge('listening', 'error')}
        {edge('thinking', 'error')}
        {edge('thinking', 'applied')}
        {edge('review', 'applied')}
        {(Object.keys(NODES) as Status[]).map((name) => {
          const [x, y] = NODES[name];
          const here = name === at;
          return (
            <G key={name}>
              <Rect
                x={x - 48}
                y={y - 17}
                width={96}
                height={34}
                rx={17}
                fill={here ? theme.accent : theme.sunken}
                stroke={next.has(name) ? theme.accent : theme.border}
                strokeWidth={next.has(name) ? 2 : 1}
              />
              <SvgText
                x={x}
                y={y + 5}
                fontSize={14}
                fontWeight="600"
                textAnchor="middle"
                fill={here ? theme.onAccent : theme.text}
              >
                {name}
              </SvgText>
            </G>
          );
        })}
      </Drawing>
      <Text accessibilityLiveRegion="polite" style={[styles.why, { color: theme.text }]}>
        {why}
      </Text>
      <View style={styles.moves}>
        {MOVES[at].map((move) => (
          <Pressable
            key={move.on}
            accessibilityRole="button"
            onPress={() => {
              setAt(move.to);
              setWhy(move.why);
            }}
            style={[styles.move, { borderColor: theme.accent }]}
          >
            <Text style={[styles.moveText, { color: theme.accent }]}>{move.on}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

/** Working during pauses. */
export function PauseTimeline(): JSX.Element {
  const theme = usePalette();
  const lane = (y: number, title: string) => (
    <SvgText x={0} y={y} fontSize={12} fontWeight="600" fill={theme.muted}>
      {title}
    </SvgText>
  );
  const block = (x: number, y: number, width: number, text: string, on = true) => (
    <G>
      <Rect
        x={x}
        y={y}
        width={width}
        height={30}
        rx={8}
        fill={on ? theme.accent : theme.sunken}
        stroke={on ? theme.accent : theme.muted}
        strokeDasharray={on ? undefined : '4 4'}
      />
      <SvgText
        x={x + width / 2}
        y={y + 19}
        fontSize={11.5}
        fontWeight="600"
        textAnchor="middle"
        fill={on ? theme.onAccent : theme.muted}
      >
        {text}
      </SvgText>
    </G>
  );
  return (
    <Drawing
      height={222}
      label="Timeline. A person speaks, pauses for 400 milliseconds, and run 1 starts. They speak again, so run 1 is thrown away. They pause again and run 2 starts. It finishes before they tap stop, so the form fills with no wait."
    >
      {lane(12, 'You')}
      {block(0, 20, 88, 'Mrs Okafor…')}
      {block(118, 20, 78, 'two hours')}
      {lane(80, 'Engine')}
      {block(108, 88, 46, 'run 1', false)}
      {block(216, 88, 66, 'run 2')}
      {lane(148, 'Form')}
      {block(266, 156, 54, 'filled')}
      <Line x1={108} y1={20} x2={108} y2={88} stroke={theme.muted} strokeDasharray="3 4" />
      <Line x1={216} y1={20} x2={216} y2={88} stroke={theme.muted} strokeDasharray="3 4" />
      <Line x1={305} y1={14} x2={305} y2={156} stroke={theme.accent} strokeWidth={2} />
      <SvgText x={320} y={10} fontSize={11.5} textAnchor="end" fill={theme.text}>
        you tap stop
      </SvgText>
      <SvgText x={108} y={134} fontSize={11.5} fill={theme.muted}>
        thrown away
      </SvgText>
      <SvgText x={216} y={134} fontSize={11.5} fill={theme.text}>
        kept
      </SvgText>
      <Line x1={88} y1={204} x2={108} y2={204} stroke={theme.text} strokeWidth={2} />
      <SvgText x={116} y={208} fontSize={11.5} fill={theme.text}>
        = 400 ms of silence
      </SvgText>
    </Drawing>
  );
}

/** A request to a server, from top to bottom. */
export function ServerSequence(): JSX.Element {
  const theme = usePalette();
  const lanes: [number, string][] = [
    [40, 'Phone'],
    [160, 'Your server'],
    [280, 'Model'],
  ];
  const message = (y: number, from: number, to: number, text: string, dashed = false) => (
    <G>
      <Arrow
        from={[from + (to > from ? 4 : -4), y]}
        to={[to + (to > from ? -5 : 5), y]}
        color={theme.accent}
        dashed={dashed}
      />
      <SvgText x={(from + to) / 2} y={y - 6} fontSize={11} textAnchor="middle" fill={theme.text}>
        {text}
      </SvgText>
    </G>
  );
  const step = (y: number, text: string) => (
    <G>
      <Rect x={112} y={y} width={96} height={24} rx={7} fill={theme.sunken} stroke={theme.border} />
      <SvgText x={160} y={y + 16} fontSize={11} textAnchor="middle" fill={theme.text}>
        {text}
      </SvgText>
    </G>
  );
  return (
    <Drawing
      height={372}
      label="Sequence. The phone sends HEAD while you talk and the server answers 204. The phone posts the request. The server authorizes it, checks its size and shape, and writes the prompt. It calls the model. Text streams from the model through the server to the phone, ending with the closing brace."
    >
      {lanes.map(([x, name]) => (
        <G key={name}>
          <Rect x={x - 40} y={0} width={80} height={28} rx={9} fill={theme.accent} />
          <SvgText
            x={x}
            y={18}
            fontSize={12}
            fontWeight="600"
            textAnchor="middle"
            fill={theme.onAccent}
          >
            {name}
          </SvgText>
          <Line x1={x} y1={28} x2={x} y2={372} stroke={theme.border} strokeWidth={1.5} />
        </G>
      ))}
      {message(56, 40, 160, 'HEAD, while you talk')}
      {message(80, 160, 40, '204', true)}
      {message(112, 40, 160, 'POST words + fields')}
      {step(122, 'authorize')}
      {step(152, 'check size, shape')}
      {step(182, 'write prompt')}
      {message(230, 160, 280, 'prompt + schema')}
      {message(258, 280, 160, '{"entries": [', true)}
      {message(282, 160, 40, 'passed straight on', true)}
      {message(312, 280, 160, 'one entry, another…', true)}
      {message(332, 160, 40, 'answers appear', true)}
      {message(362, 160, 40, ']}  complete', true)}
      <Circle cx={280} cy={362} r={4} fill={theme.accent} />
    </Drawing>
  );
}

const styles = StyleSheet.create({
  drawing: { width: '100%', maxWidth: 440, alignSelf: 'center' },
  why: { minHeight: 44, fontSize: 15, lineHeight: 22 },
  moves: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  move: {
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  moveText: { fontSize: 14, fontWeight: '600' },
});

import { joinAddresses } from './address';
import { type FieldOverrides, getFields, isStandard, type SchemaInput } from './fields';
import { getPath, isEmpty } from './paths';
import { type Decision, type IncludePolicy, reconcile, validate } from './reconcile';
import type { StandardJsonSchema } from './standard';
import {
  type Engine,
  type ExtractRequest,
  type Field,
  type FieldValue,
  type FormAdapter,
  type Input,
  type RawExtraction,
  SkiptypeError,
  type SkiptypeState,
  type Suggestion,
  type VoiceSession,
  type VoiceSource,
} from './types';
import { coerce, fromFormValue, sameValue, toFormValue, toIsoDate } from './values';

export interface ExtractInfo {
  readonly engine: string;
  /** Milliseconds the engine ran. */
  readonly duration: number;
  /** Milliseconds the user waited after they finished. Near zero when speculation paid off. */
  readonly wait: number;
  readonly suggestions: number;
}

export type ReviewMode = boolean | 'flagged';

export interface SkiptypeOptions {
  /** Your form's schema: Zod 4.2+, ArkType, JSON Schema, or a list of fields. */
  schema: SchemaInput;
  form: FormAdapter;
  engine?: Engine;
  voice?: VoiceSource;
  /** Relabel fields, add hints, or set a field to `false` to keep it away from the engine. */
  fields?: FieldOverrides;
  /** Extra guidance for the engine, such as "Prices are in pounds". */
  instructions?: string;
  /** BCP 47 tag used for speech recognition and dates, such as `en-GB`. */
  locale?: string;
  /**
   * Extract during pauses while the user is still talking, so results are ready
   * when they stop. Defaults to the engine's preference: on for free engines, off
   * for remote ones, because each pause can cost a request.
   */
  speculative?: boolean;
  /** How long a pause must last before a speculative run, in milliseconds. Default 400. */
  pause?: number;
  /** Give up on an extraction after this many milliseconds. Default 30000. */
  timeout?: number;
  /**
   * Whether someone checks the answers before they are written.
   * - `false` (default): write them at once. `undo()` still works.
   * - `true`: nothing is written until `apply()`.
   * - `flagged`: write at once, unless a suggestion has a flag.
   */
  review?: ReviewMode;
  /**
   * Which suggestions are written, or start ticked in a review. By default, a review
   * ticks those without flags. Without one, only values that were never said or that
   * the schema refuses are left out.
   */
  include?: IncludePolicy;
  /** Options passed to the form's `setValue`. */
  setValueOptions?: unknown;
  onApply?: (values: Readonly<Record<string, FieldValue>>) => void;
  onError?: (error: SkiptypeError) => void;
  /** Called after every completed extraction, for your own metrics. */
  onExtract?: (info: ExtractInfo) => void;
}

/** Drives one form. Create it with `createSkiptype`, or `useSkiptype` in React. */
export interface SkiptypeController {
  getState(): SkiptypeState;
  subscribe(listener: () => void): () => void;
  /** Microphone level from 0 to 1. Kept out of state so it never causes a render. */
  onLevel(listener: (level: number) => void): () => void;
  getFields(): readonly Field[];
  /** The current `review` option. */
  getReview(): ReviewMode;

  /** Open the microphone. Safe to call from a press handler. */
  listen(): Promise<void>;
  /** Close the microphone and extract from what was said. */
  stopListening(): void;
  /** Try again after an error: listen again, or run the engine again on everything said so far. */
  retry(): Promise<void>;

  /** Choose whether `apply()` writes this suggestion. */
  include(path: string, included?: boolean): void;
  /** Correct a value during review. */
  edit(path: string, value: unknown): void;
  /** Write included suggestions to the form and return them. */
  apply(): Readonly<Record<string, FieldValue>>;
  /** Put back the values that `apply()` replaced, except where the user has typed since. */
  undo(): void;
  /** Stop, and forget the latest recording. A review keeps the answers from earlier ones. */
  cancel(): void;
  /** Forget everything and go back to `idle`. */
  reset(): void;

  /** Replace the options. `useSkiptype` calls this for you. */
  configure(options: SkiptypeOptions): void;
}

interface Run {
  readonly key: string;
  readonly abort: AbortController;
  readonly started: number;
  /** Set once the user is waiting for this run. */
  waiting: number | null;
  ended: number;
  result: RawExtraction | null;
  settled: Promise<void>;
}

const NONE: readonly never[] = [];
const INITIAL: SkiptypeState = {
  status: 'idle',
  transcript: '',
  inputs: NONE,
  paths: NONE,
  suggestions: {},
  missing: NONE,
  error: null,
};

/** How long to wait for a final transcript after the microphone closes. */
const FINAL_TRANSCRIPT_MS = 1500;

const MICROPHONE = new Set<SkiptypeError['code']>([
  'permission-denied',
  'voice-failed',
  'voice-unheard',
  'voice-unavailable',
]);

const unflagged: IncludePolicy = ({ flags }) => flags.length === 0;
/** With nobody checking, a guess or a correction is still what was said. These two are not. */
const trustworthy: IncludePolicy = ({ flags }) =>
  !flags.includes('ungrounded') && !flags.includes('invalid');
const defaultSetValueOptions = { shouldDirty: true, shouldTouch: true, shouldValidate: true };

/**
 * Runs that would give the engine the same information share a key. Recognizers
 * often fix capitals and punctuation at the very end, which should not throw away
 * a finished run. Punctuation inside numbers, as in "2.5", is kept.
 */
function keyOf(inputs: readonly Input[]): string {
  return JSON.stringify(
    inputs.map((input) =>
      `${input.text} `
        .toLowerCase()
        .replace(/[.,!?;:]*\s+/g, ' ')
        .trim(),
    ),
  );
}

export function createSkiptype(initial: SkiptypeOptions): SkiptypeController {
  let options = initial;
  let fields: readonly Field[] | null = null;
  let vocabulary: readonly string[] = NONE;

  let state = INITIAL;
  const listeners = new Set<() => void>();
  const levelListeners = new Set<(level: number) => void>();

  /** Increases whenever pending work becomes stale. */
  let epoch = 0;
  let sequence = 0;
  let voice: { session: VoiceSession | null; id: string; stopping: boolean } | null = null;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let finalTimer: ReturnType<typeof setTimeout> | undefined;
  let run: Run | null = null;
  let raw: RawExtraction = {};
  /** What `cancel()` goes back to: everything from before the latest recording. */
  let earlier: Pick<SkiptypeState, 'inputs' | 'paths'> & { raw: RawExtraction } = {
    raw: {},
    inputs: NONE,
    paths: [],
  };
  /** Whether what was said before the latest recording still has no answer. */
  let unanswered = false;
  /** What the form held when the latest recording began. */
  let started: ReadonlyMap<string, unknown> = new Map();
  let validation = 0;
  /** Settles when the latest asynchronous validation does. */
  let checking: Promise<void> | null = null;
  const decisions = new Map<string, Decision>();
  let undoStack: Array<{ field: Field; before: unknown; written: FieldValue }> = [];

  const set = (patch: Partial<SkiptypeState>): void => {
    state = { ...state, ...patch };
    for (const listener of [...listeners]) listener();
  };

  const loadFields = (): readonly Field[] => {
    if (!fields) {
      fields = getFields(options.schema, options.fields);
      vocabulary = [
        ...new Set(
          fields.flatMap((f) => [
            f.label,
            ...(f.options ?? NONE).map((option) => f.optionLabels?.[option] ?? option),
          ]),
        ),
      ];
    }
    return fields;
  };

  const fail = (error: unknown, code: SkiptypeError['code']): void => {
    const known =
      error instanceof SkiptypeError
        ? error
        : new SkiptypeError(code, error instanceof Error ? error.message : String(error), error);
    set({ status: 'error', error: known });
    options.onError?.(known);
  };

  const need = <K extends 'engine' | 'voice'>(name: K): NonNullable<SkiptypeOptions[K]> => {
    const value = options[name];
    if (!value) {
      throw new SkiptypeError(
        'not-configured',
        `No \`${name}\` was provided. Pass it to useSkiptype or <SkiptypeProvider>.`,
      );
    }
    return value;
  };

  const readForm = (): Map<string, unknown> => {
    const values = options.form.getValues();
    return new Map(
      loadFields().map((field) => [field.path, fromFormValue(getPath(values, field.path), field)]),
    );
  };

  /** Recompute suggestions from the latest engine output and user decisions. */
  const refresh = (patch: Partial<SkiptypeState> = {}): void => {
    const all = loadFields();
    const values = options.form.getValues();
    const current = readForm();
    // Someone who types while speaking is answering that field by hand.
    const untouched = (path: string) =>
      !started.has(path) || sameValue(started.get(path), current.get(path));
    const include: IncludePolicy =
      options.include ??
      (options.review
        ? unflagged
        : (suggestion) => trustworthy(suggestion) && untouched(suggestion.path));
    const compute = (issues?: ReadonlyMap<string, string>): Partial<SkiptypeState> => {
      const suggestions = reconcile({
        fields: all,
        raw,
        inputs: patch.inputs ?? state.inputs,
        values,
        decisions,
        previous: state.suggestions,
        include,
        issues,
      });
      const paths = Object.keys(suggestions);
      const missing = all.filter(
        (field) =>
          field.required &&
          !suggestions[field.path]?.included &&
          isEmpty(getPath(values, field.path)),
      );
      return {
        suggestions,
        paths: sameValue(paths, state.paths) ? state.paths : paths,
        missing: sameValue(missing, state.missing) ? state.missing : missing,
      };
    };

    const ticket = ++validation;
    const schema = options.schema;
    const issues = isStandard(schema)
      ? validate(schema as StandardJsonSchema, all, raw, decisions, values)
      : undefined;
    if (issues instanceof Promise) {
      set({ ...patch, ...compute() });
      const check = issues.then((late) => {
        if (ticket !== validation) return;
        checking = null;
        set(compute(late));
      });
      // `finish` reports a failure if it is waiting for this.
      check.catch(() => {});
      checking = check;
    } else {
      checking = null;
      set({ ...patch, ...compute(issues) });
    }
  };

  const stopTimers = (): void => {
    clearTimeout(pauseTimer);
    clearTimeout(finalTimer);
  };

  const abandon = (target: Run | null): void => {
    if (target && target === run) run = null;
    target?.abort.abort();
  };

  const finish = async (done: Run): Promise<void> => {
    // Nothing may be written before the schema has had its say.
    while (checking && options.review !== true) {
      try {
        await checking;
      } catch (error) {
        if (run !== done) return;
        abandon(done);
        checking = null;
        return fail(error, 'engine-failed');
      }
      if (run !== done) return;
    }
    options.onExtract?.({
      engine: options.engine?.name ?? 'unknown',
      duration: done.ended - done.started,
      wait: Math.max(0, done.ended - (done.waiting ?? done.ended)),
      suggestions: state.paths.length,
    });
    const ticked = state.paths.filter((path) => state.suggestions[path]?.included).length;
    const clean = ticked > 0 && ticked === state.paths.length;
    if (options.review === true || (options.review && !clean)) set({ status: 'review' });
    else if (ticked > 0) controller.apply();
    // The round is over, even with nothing to write.
    else set({ status: 'applied' });
  };

  /** The app's own schema, form or callback threw. Without this, the bar would wait forever. */
  const broke = (target: Run, error: unknown): void => {
    if (state.status !== 'thinking') throw error;
    abandon(target);
    fail(error, 'engine-failed');
  };

  /** Start the engine, or keep the current run if it is already working on this. */
  const extract = (inputs: readonly Input[], waiting: boolean): Promise<void> => {
    const key = keyOf(inputs);
    const same = run;
    if (same?.key === key) {
      if (waiting && same.waiting === null) {
        same.waiting = Date.now();
        // A speculative run already has the answer, so there is nothing to wait for.
        if (same.result) {
          refresh({ inputs });
          void finish(same).catch((error) => broke(same, error));
        } else refresh({ inputs, status: 'thinking' });
      }
      return same.settled;
    }
    abandon(run);

    let engine: Engine;
    try {
      engine = need('engine');
    } catch (error) {
      fail(error, 'not-configured');
      return Promise.resolve();
    }

    const all = loadFields();
    const request: ExtractRequest = {
      fields: all,
      inputs,
      values: Object.fromEntries(readForm()),
      today: toIsoDate(new Date()),
      ...(options.instructions && { instructions: options.instructions }),
      ...(options.locale && { locale: options.locale }),
    };

    const abort = new AbortController();
    const now = Date.now();
    const current: Run = {
      key,
      abort,
      started: now,
      waiting: waiting ? now : null,
      ended: 0,
      result: null,
      settled: Promise.resolve(),
    };
    run = current;
    if (waiting) set({ status: 'thinking', inputs, error: null });

    const receive = (next: RawExtraction): void => {
      raw = next;
      // While speaking, evidence refers to an input that is not in state yet.
      refresh({ inputs });
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      const limit = options.timeout ?? 30_000;
      timer = setTimeout(
        () => reject(new SkiptypeError('timeout', `No answer after ${limit} ms.`)),
        limit,
      );
    });

    const work = (async () => {
      if (engine.isAvailable && !(await engine.isAvailable(request))) {
        throw new SkiptypeError(
          'engine-unavailable',
          `The ${engine.name} engine is not available.`,
        );
      }
      return engine.extract(request, {
        signal: abort.signal,
        onPartial: (partial) => {
          // Merge, so rows from an earlier run do not vanish while this one streams.
          if (run === current && !current.result) receive({ ...raw, ...partial });
        },
      });
    })();

    current.settled = Promise.race([work, deadline])
      .then(
        (result) => {
          if (run !== current) return;
          current.result = result;
          current.ended = Date.now();
          receive(result);
          if (current.waiting !== null) return finish(current);
        },
        (error) => {
          if (run !== current) return;
          abandon(current);
          // Nobody is waiting on a speculative run. The final run will report real failures.
          if (current.waiting !== null) fail(error, 'engine-failed');
        },
      )
      .catch((error) => broke(current, error))
      .finally(() => clearTimeout(timer));
    return current.settled;
  };

  /** Drop results from a finished round before starting another. */
  const beginRound = (): void => {
    if (state.status !== 'applied') return;
    clear();
    set({});
  };

  const clear = (): void => {
    closeMicrophone();
    abandon(run);
    raw = {};
    earlier = { raw: {}, inputs: NONE, paths: [] };
    unanswered = false;
    started = new Map();
    decisions.clear();
    undoStack = [];
    validation++;
    checking = null;
    state = INITIAL;
  };

  const committed = (): readonly Input[] => state.inputs.filter((input) => input.id !== voice?.id);

  const withSpeech = (): readonly Input[] => {
    const text = joinAddresses(state.transcript.trim());
    const base = committed();
    return voice && text ? [...base, { id: voice.id, text }] : base;
  };

  const closeMicrophone = (): void => {
    epoch++;
    stopTimers();
    voice?.session?.abort();
    voice = null;
  };

  /** Settle into whichever resting state matches what we have. */
  const rest = (): void => {
    set({ status: options.review && state.paths.length > 0 ? 'review' : 'idle', error: null });
  };

  /** Go back to before the latest recording, and what people did to its answers. */
  const takeBack = (patch: Partial<SkiptypeState> = {}): void => {
    abandon(run);
    raw = earlier.raw;
    for (const path of decisions.keys()) {
      if (!earlier.paths.includes(path)) decisions.delete(path);
    }
    refresh({ ...patch, inputs: earlier.inputs });
  };

  /** Go back to what was there before the latest recording. */
  const forgetLatest = (): void => {
    takeBack({ transcript: '' });
    rest();
  };

  /** The microphone has closed: use what was heard. */
  const finishListening = (): void => {
    if (!voice) return;
    clearTimeout(pauseTimer);
    clearTimeout(finalTimer);
    const heard = state.transcript.trim() !== '';
    const inputs = withSpeech();
    voice = null;
    if (heard) return void extract(inputs, true);
    // A recognizer can take back all it heard, after a pause already found answers in it.
    forgetLatest();
    // Tapping the microphone again and saying nothing must not lose the sentence before.
    if (unanswered && state.inputs.length > 0) void extract(state.inputs, true);
  };

  const controller: SkiptypeController = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    onLevel(listener) {
      levelListeners.add(listener);
      return () => void levelListeners.delete(listener);
    },
    getFields: loadFields,
    getReview: () => options.review ?? false,

    async listen() {
      if (voice) return;
      beginRound();
      abandon(run);
      unanswered =
        state.status === 'thinking' ||
        (state.error !== null && (unanswered || !MICROPHONE.has(state.error.code)));
      earlier = { raw, inputs: state.inputs, paths: state.paths };
      const ticket = ++epoch;
      const mine = {
        session: null as VoiceSession | null,
        id: `speech-${++sequence}`,
        stopping: false,
      };
      const live = () => ticket === epoch && voice === mine;
      voice = mine;
      set({ status: 'starting', transcript: '', error: null });

      const engine = options.engine;
      // Failing to warm up only costs time. The real run reports real problems.
      if (engine?.warmup)
        Promise.resolve()
          .then(() => engine.warmup?.())
          .catch(() => {});

      try {
        started = readForm();
        need('engine');
        const session = await need('voice').start(
          {
            onTranscript(text) {
              if (!live() || text === state.transcript) return;
              set({ transcript: text });
              clearTimeout(pauseTimer);
              if (mine.stopping || !(options.speculative ?? options.engine?.speculative)) return;
              pauseTimer = setTimeout(() => {
                if (live() && state.transcript.trim()) void extract(withSpeech(), false);
              }, options.pause ?? 400);
            },
            onLevel(level) {
              if (!live()) return;
              const clamped = Math.min(1, Math.max(0, level));
              for (const listener of levelListeners) listener(clamped);
            },
            onEnd() {
              if (live()) finishListening();
            },
            onError(error) {
              if (!live()) return;
              const denied = error instanceof SkiptypeError && error.code === 'permission-denied';
              // A call or a lost connection shouldn't cost people what they already said.
              if (state.transcript.trim() && !denied) return finishListening();
              stopTimers();
              voice = null;
              // Nothing was heard after all, so answers from a pause don't count either.
              takeBack();
              fail(error, 'voice-failed');
            },
          },
          { vocabulary, ...(options.locale && { locale: options.locale }) },
        );
        if (!live()) return session.abort();
        mine.session = session;
        // The user let go before the microphone was ready.
        if (mine.stopping) session.stop();
        else set({ status: 'listening' });
      } catch (error) {
        if (!live()) return;
        voice = null;
        fail(error, 'voice-failed');
      }
    },

    stopListening() {
      if (!voice || voice.stopping) return;
      voice.stopping = true;
      clearTimeout(pauseTimer);
      set({ status: 'thinking' });
      // Some recognizers never confirm that they have stopped. Others do it before `stop` returns.
      finalTimer = setTimeout(() => {
        // Let go of the microphone, or the next recording has to wait for it.
        voice?.session?.abort();
        finishListening();
      }, FINAL_TRANSCRIPT_MS);
      voice.session?.stop();
    },

    async retry() {
      if (state.error && MICROPHONE.has(state.error.code)) return controller.listen();
      if (state.inputs.length === 0) return rest();
      abandon(run);
      await extract(state.inputs, true);
    },

    include(path, included = true) {
      const suggestion = state.suggestions[path];
      if (!suggestion || suggestion.included === included) return;
      const basis = coerce(raw[path]?.value, suggestion.field) ?? suggestion.value;
      const { value } = decisions.get(path) ?? {};
      decisions.set(path, { basis, included, ...(value !== undefined && { value }) });
      refresh();
    },

    edit(path, value) {
      const suggestion = state.suggestions[path];
      if (!suggestion) return;
      const next = coerce(value, suggestion.field);
      if (next === undefined) return controller.include(path, false);
      const basis = coerce(raw[path]?.value, suggestion.field) ?? suggestion.value;
      decisions.set(path, { basis, value: next });
      refresh();
    },

    apply() {
      const applied: Record<string, FieldValue> = {};
      // Writing twice would make `undo()` restore what was just written.
      if (state.status === 'applied') return applied;
      const included = state.paths
        .map((path) => state.suggestions[path] as Suggestion)
        .filter((suggestion) => suggestion.included);
      if (included.length === 0) return applied;

      if (voice) closeMicrophone();
      abandon(run);
      const before = options.form.getValues();
      const writeOptions = options.setValueOptions ?? defaultSetValueOptions;
      undoStack = included.map(({ path, field, value }) => ({
        field,
        before: getPath(before, path),
        written: value,
      }));
      try {
        for (const { path, field, value } of included) {
          options.form.setValue(path, toFormValue(value, field), writeOptions);
          applied[path] = value;
        }
      } catch (error) {
        // All or nothing: half a form can't be undone, and nobody would know which half.
        for (const { field, before: old } of undoStack) {
          if (field.path in applied) options.form.setValue(field.path, old, writeOptions);
        }
        undoStack = [];
        throw error;
      }
      set({ status: 'applied', error: null });
      options.onApply?.(applied);
      return applied;
    },

    undo() {
      if (state.status !== 'applied') return;
      const writeOptions = options.setValueOptions ?? defaultSetValueOptions;
      const now = options.form.getValues();
      for (const { field, before, written } of undoStack) {
        // Whatever the user typed since then is theirs. Leave it alone.
        const current = fromFormValue(getPath(now, field.path), field);
        if (sameValue(current, written)) options.form.setValue(field.path, before, writeOptions);
      }
      // Without a review there is nothing to go back to but the form.
      if (!options.review) return controller.reset();
      undoStack = [];
      set({ status: 'review' });
    },

    cancel() {
      if (!voice && !run && state.status !== 'error') return;
      if (!options.review && state.status !== 'applied') return controller.reset();
      const busy = state.status !== 'review' && state.status !== 'applied';
      if (busy && earlier.inputs.length === 0) return controller.reset();
      closeMicrophone();
      if (busy) forgetLatest();
      else abandon(run);
    },

    reset() {
      clear();
      set({});
    },

    configure(next) {
      // Inline `fields` objects get a new identity on every render, so compare contents.
      if (next.schema !== options.schema || !sameOverrides(options.fields, next.fields)) {
        fields = null;
      }
      options = next;
    },
  };
  return controller;
}

function sameOverrides(a: FieldOverrides | undefined, b: FieldOverrides | undefined): boolean {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

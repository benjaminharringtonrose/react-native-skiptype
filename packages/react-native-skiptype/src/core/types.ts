// #region field
/** What a field accepts. Everything a form collects is reduced to one of these. */
export type FieldType =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'enum'
  | 'date'
  | 'time'
  | 'datetime'
  | 'string[]'
  | 'enum[]';

/** A value Skiptype can suggest for a field. */
export type FieldValue = string | number | boolean | string[];

/** One fillable field, normally derived from your schema. */
export interface Field {
  /** Dotted path into your form values, such as `customer.name`. */
  readonly path: string;
  readonly type: FieldType;
  /** Shown in the review UI and sent to the engine. */
  readonly label: string;
  /** Extra guidance for the engine, such as "The 8-digit number under the barcode". */
  readonly hint?: string;
  /** Allowed values, for `enum` and `enum[]`. */
  readonly options?: readonly string[];
  /** Human-readable text for each option. */
  readonly optionLabels?: Readonly<Record<string, string>>;
  readonly required?: boolean;
  readonly minimum?: number;
  readonly maximum?: number;
  /** The form stores a `Date`, so write one. Suggestions still use ISO strings. */
  readonly asDate?: boolean;
}

/** Per-field overrides, or `false` to keep a field away from Skiptype entirely. */
export type FieldOverride =
  false | Partial<Pick<Field, 'label' | 'hint' | 'optionLabels' | 'type' | 'asDate'>>;
// #endregion field

export interface SpeechInput {
  readonly kind: 'speech' | 'text';
  /** Stable name for this input, such as `speech-1`. */
  readonly id: string;
  readonly text: string;
}

export interface Photo {
  readonly uri: string;
  /** Base64 data without a `data:` prefix. Required by remote engines. */
  readonly base64?: string;
  readonly mimeType?: string;
  readonly width?: number;
  readonly height?: number;
}

export interface PhotoInput extends Photo {
  readonly kind: 'photo';
  readonly id: string;
}

/** Something the user said, typed or photographed. */
export type Input = SpeechInput | PhotoInput;

// #region engine
/** One field as reported by an engine, before Skiptype has checked it. */
export interface RawSuggestion {
  readonly value: unknown;
  /** The exact words or printed text the value came from. A list can have one per item. */
  readonly quote?: string | readonly string[];
  /** The `id` of the input the quote came from. */
  readonly from?: string;
  /** `false` when the engine is guessing. */
  readonly sure?: boolean;
}

/** Engine output, keyed by field path. */
export type RawExtraction = Readonly<Record<string, RawSuggestion>>;

export interface ExtractRequest {
  readonly fields: readonly Field[];
  readonly inputs: readonly Input[];
  /** Current form values for the requested fields, so "add two more" can work. */
  readonly values: Readonly<Record<string, unknown>>;
  /** Extra app-specific guidance. */
  readonly instructions?: string;
  /** BCP 47 tag, such as `en-US`. */
  readonly locale?: string;
  /** Local calendar date as `YYYY-MM-DD`, so "tomorrow" resolves correctly. */
  readonly today: string;
}

export interface ExtractContext {
  readonly signal: AbortSignal;
  /** Call with a growing result to show suggestions before the engine finishes. */
  readonly onPartial: (partial: RawExtraction) => void;
}

/** Turns inputs into field values. Implement this to plug in any model. */
export interface Engine {
  readonly name: string;
  /**
   * Whether to extract during pauses while the user is still talking.
   * Set it to `true` when a wasted run costs nothing.
   */
  readonly speculative?: boolean;
  /** Resolve `false` to let a fallback engine take over. */
  isAvailable?(request: ExtractRequest): boolean | Promise<boolean>;
  /** Called when the user starts talking, to load models or open connections early. */
  warmup?(): void | Promise<void>;
  extract(request: ExtractRequest, context: ExtractContext): Promise<RawExtraction>;
}
// #endregion engine

// #region sources
export interface VoiceHandlers {
  /** The complete transcript so far, not a delta. */
  onTranscript(text: string): void;
  /** Microphone level from 0 to 1. */
  onLevel?(level: number): void;
  /** Recognition stopped, whether or not `stop` was called. */
  onEnd(): void;
  onError(error: unknown): void;
}

export interface VoiceOptions {
  readonly locale?: string;
  /** Words the recognizer should expect, taken from field labels and options. */
  readonly vocabulary: readonly string[];
}

export interface VoiceSession {
  /** Finish listening. The final transcript and `onEnd` must follow. */
  stop(): void;
  /** Stop at once and discard. No more handlers should fire. */
  abort(): void;
}

/** A speech recognizer. */
export interface VoiceSource {
  /** Ask for permission and start listening. */
  start(handlers: VoiceHandlers, options: VoiceOptions): Promise<VoiceSession>;
}

/** A camera or photo library. Resolve `null` if the user backs out. */
export interface PhotoSource {
  capture(from: 'camera' | 'library'): Promise<Photo | null>;
}
// #endregion sources

// #region form
/**
 * The only thing Skiptype needs from a form.
 * React Hook Form's `useForm()` result satisfies this as it is.
 */
export interface FormAdapter {
  // `any` lets strongly typed form libraries match without casts.
  // biome-ignore lint/suspicious/noExplicitAny: see above
  getValues(): any;
  // biome-ignore lint/suspicious/noExplicitAny: see above
  setValue(path: any, value: any, options?: any): void;
}
// #endregion form

// #region suggestion
/** Why a suggestion needs a person to look at it. */
export type Flag =
  /** The engine said it was guessing. */
  | 'unsure'
  /** The quote does not appear in what the user said. */
  | 'ungrounded'
  /** The value fails your schema. */
  | 'invalid'
  /** The field already holds a different value. */
  | 'overwrites';

export interface Evidence {
  readonly quote: string;
  /** The input the quote came from, when it is known. */
  readonly inputId?: string;
  readonly kind: 'speech' | 'text' | 'photo';
  /** Position of the quote in the input's text, or of a list's first quote. Absent for photos. */
  readonly range?: readonly [start: number, end: number];
}

/** A proposed value, ready for review. */
export interface Suggestion {
  readonly path: string;
  readonly field: Field;
  readonly value: FieldValue;
  readonly evidence?: Evidence;
  readonly flags: readonly Flag[];
  /** Schema message, when `flags` contains `invalid`. */
  readonly issue?: string;
  /** Whether `apply()` will write this value. */
  readonly included: boolean;
  /** Whether the user changed the value during review. */
  readonly edited: boolean;
}
// #endregion suggestion

// #region state
export type Status =
  | 'idle'
  /** Asking for permission and opening the microphone. Speech is not captured yet. */
  | 'starting'
  /** The microphone is open. */
  | 'listening'
  /** The engine is running. */
  | 'thinking'
  /** Suggestions are waiting for a decision. */
  | 'review'
  /** Values were written and can still be undone. */
  | 'applied'
  | 'error';

export interface SkiptypeState {
  readonly status: Status;
  /** Live transcript while listening, then the last thing said. */
  readonly transcript: string;
  readonly inputs: readonly Input[];
  /** Paths with a suggestion, in form order. */
  readonly paths: readonly string[];
  readonly suggestions: Readonly<Record<string, Suggestion>>;
  /** Required fields that are still empty. Useful as a prompt for what to say next. */
  readonly missing: readonly Field[];
  readonly error: SkiptypeError | null;
}
// #endregion state

// #region error
export type SkiptypeErrorCode =
  | 'permission-denied'
  | 'voice-failed'
  | 'photo-failed'
  | 'engine-unavailable'
  | 'engine-failed'
  | 'bad-response'
  | 'timeout'
  | 'not-configured';

/** Every failure Skiptype reports carries a stable `code`. */
export class SkiptypeError extends Error {
  readonly code: SkiptypeErrorCode;
  constructor(code: SkiptypeErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'SkiptypeError';
    this.code = code;
    if (cause !== undefined) this.cause = cause;
  }
}
// #endregion error

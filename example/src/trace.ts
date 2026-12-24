import { useSyncExternalStore } from 'react';
import {
  type ExtractInfo,
  formatValue,
  type SkiptypeState,
  type Suggestion,
} from 'react-native-skiptype';

/** What happened to the last thing said. Kept in memory, and gone when the app closes. */
export interface Trace {
  readonly said: string;
  readonly wait: number;
  readonly duration: number;
  readonly skipped: readonly { engine: string; reason: string }[];
  readonly answeredBy: string;
  readonly review: boolean;
  readonly answers: readonly {
    path: string;
    label: string;
    value: string;
    quote: string | undefined;
    flags: Suggestion['flags'];
    issue: string | undefined;
    included: boolean;
  }[];
}

let last: Trace | null = null;
let answeredBy = '';
let skipped: { engine: string; reason: string }[] = [];
const listeners = new Set<() => void>();

/** A run is starting, with these engines to try in order. */
export function startRun(engines: readonly string[]): void {
  skipped = [];
  [answeredBy = ''] = engines;
}
export function noteSkipped(engine: string, reason: string, next: string | undefined): void {
  skipped.push({ engine, reason });
  if (next) answeredBy = next;
}

export function record(info: ExtractInfo, state: SkiptypeState, review: boolean): void {
  last = {
    said: state.inputs.map((input) => input.text).join('\n'),
    wait: info.wait,
    duration: info.duration,
    skipped: [...skipped],
    answeredBy,
    review,
    answers: state.paths.flatMap((path) => {
      const found = state.suggestions[path];
      if (!found) return [];
      const { field, value, evidence, flags, issue, included } = found;
      return {
        path,
        label: field.label,
        value: typeof value === 'boolean' ? (value ? 'Yes' : 'No') : formatValue(value, field),
        quote: evidence?.quote,
        flags,
        issue,
        included,
      };
    }),
  };
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useTrace = (): Trace | null => useSyncExternalStore(subscribe, () => last);

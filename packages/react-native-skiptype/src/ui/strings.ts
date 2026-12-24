import { useMemo } from 'react';
import type { Flag, SkiptypeError } from '../core/types';
import { useDefaults } from '../react/context';

/** Every piece of text the components show. Override any of them to translate. */
export interface SkiptypeStrings {
  prompt: string;
  starting: string;
  listening: string;
  thinking: string;
  found: (count: number) => string;
  nothingFound: string;
  applied: (count: number) => string;
  skipped: (labels: string) => string;
  speak: string;
  stop: string;
  undo: string;
  retry: string;
  cancel: string;
  discard: string;
  title: (count: number) => string;
  apply: (count: number) => string;
  addMore: string;
  edit: (label: string) => string;
  done: string;
  yes: string;
  no: string;
  missing: (labels: string) => string;
  flags: Record<Flag, string>;
  error: (error: SkiptypeError) => string;
}

const ERRORS: Record<SkiptypeError['code'], string> = {
  'permission-denied': 'Allow microphone access in Settings, then try again.',
  'voice-unavailable': 'Voice input isn’t available here.',
  'voice-failed': 'Couldn’t hear you. Try again.',
  'voice-unheard': 'Your browser heard nothing. Wait a minute, or close and reopen it.',
  'engine-unavailable': 'This isn’t available on your phone right now.',
  'engine-failed': 'Couldn’t reach the service. Try again.',
  'bad-response': 'Something went wrong. Try again.',
  timeout: 'That took too long. Try again.',
  'not-configured': 'Skiptype isn’t set up yet.',
};

// #region defaults
export const defaultStrings: SkiptypeStrings = {
  prompt: 'Tap to speak',
  starting: 'One moment…',
  listening: 'Listening…',
  thinking: 'Filling in…',
  found: (count) => `${count} found`,
  nothingFound: 'Nothing matched this form. Try again.',
  applied: (count) => (count === 1 ? 'Filled 1 field' : `Filled ${count} fields`),
  skipped: (labels) => `Not filled: ${labels}`,
  speak: 'Fill by voice',
  stop: 'Stop listening',
  undo: 'Undo',
  retry: 'Try again',
  cancel: 'Cancel',
  discard: 'Discard',
  title: (count) => (count === 1 ? 'Check 1 answer' : `Check ${count} answers`),
  apply: (count) => (count === 1 ? 'Fill 1 field' : `Fill ${count} fields`),
  addMore: 'Add or correct',
  edit: (label) => `Edit ${label}`,
  done: 'Done',
  yes: 'Yes',
  no: 'No',
  missing: (labels) => `Still needed: ${labels}`,
  flags: {
    unsure: 'Not sure',
    ungrounded: 'You didn’t say this',
    invalid: 'Not allowed',
    overwrites: 'Replaces your answer',
  },
  error: (error) => ERRORS[error.code],
};
// #endregion defaults

export function useStrings(override?: Partial<SkiptypeStrings>): SkiptypeStrings {
  const { strings } = useDefaults();
  return useMemo(() => ({ ...defaultStrings, ...strings, ...override }), [strings, override]);
}

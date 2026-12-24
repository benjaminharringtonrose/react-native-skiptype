import { useEffect } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import type { SkiptypeController } from '../core/controller';
import type { SkiptypeState, Status } from '../core/types';
import { useSkiptypeState } from '../react/hooks';
import { type SkiptypeStrings, useStrings } from './strings';

/** The microphone button. */
export interface SkiptypeBarButton {
  /** What pressing it does, for screen readers. */
  readonly label: string;
  /** Starts listening, or stops if the microphone is open. */
  readonly onPress: () => void;
  /** While the answers are being worked out. */
  readonly disabled: boolean;
}

/** The second button. What it does depends on the moment. */
export interface SkiptypeBarAction {
  readonly kind: 'undo' | 'retry' | 'cancel';
  readonly label: string;
  readonly onPress: () => void;
}

/** Everything a bar shows and does. */
export interface SkiptypeBarState {
  readonly status: Status;
  /** The microphone is open, or about to be. */
  readonly open: boolean;
  /** What to say now: a prompt, the words as they are heard, the outcome or the error. */
  readonly message: string;
  /** A second line, or an empty string: "3 found", or what was not filled in. */
  readonly detail: string;
  readonly button: SkiptypeBarButton;
  /** `null` when there is nothing to undo, retry or cancel. */
  readonly action: SkiptypeBarAction | null;
  /** The review sheet has a bar too, for adding to the answers. */
  readonly inSheet: boolean;
}

export interface SkiptypeBarStateOptions {
  strings?: Partial<SkiptypeStrings>;
  inSheet?: boolean;
}

const isOpen = (status: Status): boolean => status === 'listening' || status === 'starting';

export function useBarButton(
  controller: SkiptypeController,
  strings: SkiptypeStrings,
): SkiptypeBarButton & { status: Status; open: boolean } {
  const status = useSkiptypeState(controller, (state) => state.status);
  const open = isOpen(status);
  return {
    status,
    open,
    label: open ? strings.stop : strings.speak,
    onPress: () => void (open ? controller.stopListening() : controller.listen()),
    disabled: status === 'thinking',
  };
}

export function useBarAction(
  controller: SkiptypeController,
  strings: SkiptypeStrings,
): SkiptypeBarAction | null {
  const kind = useSkiptypeState(controller, (state) => {
    const { status, paths, suggestions } = state;
    if (status === 'error') return 'retry';
    if (isOpen(status) || status === 'thinking') return 'cancel';
    const filled = status === 'applied' && paths.some((path) => suggestions[path]?.included);
    return filled ? 'undo' : null;
  });
  return kind && { kind, label: strings[kind], onPress: () => void controller[kind]() };
}

const current = (state: SkiptypeState): SkiptypeState => state;

export function useBarMessage(
  controller: SkiptypeController,
  strings: SkiptypeStrings,
): Pick<SkiptypeBarState, 'message' | 'detail'> {
  const { status, transcript, paths, error, suggestions } = useSkiptypeState(controller, current);
  const left = paths.flatMap((path) => {
    const suggestion = suggestions[path];
    return !suggestion || suggestion.included ? [] : suggestion.field.label;
  });
  const applied = paths.length - left.length;
  // Only worth saying when nobody had the chance to untick them.
  const skipped =
    status === 'applied' && !controller.getReview() && left.length > 0
      ? strings.skipped(left.join(', '))
      : '';
  const message = {
    idle: strings.prompt,
    starting: strings.starting,
    listening: transcript || strings.listening,
    thinking: transcript || strings.thinking,
    review: paths.length > 0 ? strings.title(paths.length) : strings.nothingFound,
    applied: applied > 0 ? strings.applied(applied) : skipped || strings.nothingFound,
    error: error ? strings.error(error) : '',
  }[status];
  const detail =
    status === 'listening' && paths.length > 0
      ? strings.found(paths.length)
      : applied > 0
        ? skipped
        : '';

  // Android reads live regions out by itself. iOS has none.
  const outcome =
    status === 'applied' || status === 'error' ? [message, detail].filter(Boolean).join('. ') : '';
  useEffect(() => {
    if (outcome && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(outcome);
  }, [outcome]);
  return { message, detail };
}

/**
 * Everything your own bar needs, with the text and the buttons worked out. The component
 * that calls it renders with every word that is heard, so call it in the bar, not the form.
 */
export function useSkiptypeBar(
  controller: SkiptypeController,
  { strings: override, inSheet = false }: SkiptypeBarStateOptions = {},
): SkiptypeBarState {
  const strings = useStrings(override);
  const { status, open, label, onPress, disabled } = useBarButton(controller, strings);
  const action = useBarAction(controller, strings);
  const { message, detail } = useBarMessage(controller, strings);
  return {
    status,
    open,
    message,
    detail,
    button: { label, onPress, disabled },
    action,
    inSheet,
  };
}

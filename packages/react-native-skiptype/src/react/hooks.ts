import { useCallback, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { createSkiptype, type SkiptypeController, type SkiptypeOptions } from '../core/controller';
import type { SkiptypeState, Suggestion } from '../core/types';
import { useDefaults } from './context';

/**
 * Connect a form to Skiptype.
 *
 * The returned controller never changes identity and never causes a render, so
 * the screen that owns the form stays still while someone is talking. Read live
 * data with `useSkiptypeState` or `useSuggestion` in the components that need it.
 */
export function useSkiptype(options: SkiptypeOptions): SkiptypeController {
  const defaults = useDefaults();
  const merged: SkiptypeOptions = {
    ...options,
    engine: options.engine ?? defaults.engine,
    voice: options.voice ?? defaults.voice,
    locale: options.locale ?? defaults.locale,
  };
  const [controller] = useState(() => createSkiptype(merged));

  // Runs after every render on purpose, so callbacks and form values are current.
  useLayoutEffect(() => controller.configure(merged));

  useEffect(() => {
    // The system cuts off the microphone in the background. Use what was heard.
    const subscription = AppState.addEventListener('change', (next) => {
      // Android also says this while it asks for permission, before the microphone opens.
      const starting = controller.getState().status === 'starting';
      if (next === 'background' && !starting) controller.stopListening();
    });
    return () => {
      subscription.remove();
      controller.cancel();
    };
  }, [controller]);

  return controller;
}

/**
 * Subscribe to part of the state. The component only renders again when the
 * selected value changes, so select primitives or existing objects.
 */
export function useSkiptypeState<T>(
  controller: SkiptypeController,
  selector: (state: SkiptypeState) => T,
): T {
  const snapshot = () => selector(controller.getState());
  return useSyncExternalStore(controller.subscribe, snapshot, snapshot);
}

/** The suggestion for one field, or `undefined`. Handy for highlighting your own inputs. */
export function useSuggestion(
  controller: SkiptypeController,
  path: string,
): Suggestion | undefined {
  return useSkiptypeState(
    controller,
    useCallback((state) => state.suggestions[path], [path]),
  );
}

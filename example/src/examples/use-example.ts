import { useFocusEffect } from '@react-navigation/native';
import { useCallback } from 'react';
import { type SkiptypeController, type SkiptypeOptions, useSkiptype } from 'react-native-skiptype';
import { engine, voice } from '../speech';
import { record } from '../trace';

/** `useSkiptype`, with what all the examples share. */
export function useExample(
  options: Omit<SkiptypeOptions, 'engine' | 'voice' | 'onExtract'>,
): SkiptypeController {
  const skiptype: SkiptypeController = useSkiptype({
    ...options,
    engine,
    voice,
    // "How it works" shows what happened to the last thing said.
    onExtract: (info) => record(info, skiptype.getState(), Boolean(options.review)),
  });
  // The drawer keeps pages alive, so without this a hidden page would go on listening.
  useFocusEffect(useCallback(() => () => skiptype.cancel(), [skiptype]));
  return skiptype;
}

import { createContext, type JSX, type ReactNode, useContext, useMemo } from 'react';
import type { Engine, PhotoSource, VoiceSource } from '../core/types';
import type { SkiptypeStrings } from '../ui/strings';
import type { SkiptypeTheme } from '../ui/theme';

export interface SkiptypeDefaults {
  engine?: Engine;
  voice?: VoiceSource;
  photos?: PhotoSource;
  /** BCP 47 tag, such as `en-GB`. */
  locale?: string;
  /** Theme overrides, or a function of the current color scheme. */
  theme?: Partial<SkiptypeTheme> | ((scheme: 'light' | 'dark') => Partial<SkiptypeTheme>);
  strings?: Partial<SkiptypeStrings>;
}

const Defaults = createContext<SkiptypeDefaults>({});

/** Set the engine, sources and look once, for every form below it. */
export function SkiptypeProvider({
  children,
  engine,
  voice,
  photos,
  locale,
  theme,
  strings,
}: SkiptypeDefaults & { children: ReactNode }): JSX.Element {
  const value = useMemo(
    () => ({ engine, voice, photos, locale, theme, strings }),
    [engine, voice, photos, locale, theme, strings],
  );
  return <Defaults.Provider value={value}>{children}</Defaults.Provider>;
}

export function useDefaults(): SkiptypeDefaults {
  return useContext(Defaults);
}

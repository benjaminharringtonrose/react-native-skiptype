import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useDefaults } from '../react/context';

export interface SkiptypeTheme {
  /** Buttons, ticks and the microphone ring. */
  accent: string;
  onAccent: string;
  /** Background of the bar and the sheet. */
  surface: string;
  /** Background of quotes and editors. */
  sunken: string;
  text: string;
  muted: string;
  border: string;
  /** Suggestions that need a look. */
  warning: string;
  warningSurface: string;
  danger: string;
  backdrop: string;
  /** Corner radius of the sheet. Smaller parts scale from it. */
  radius: number;
  fontFamily: string | undefined;
  fontFamilyBold: string | undefined;
}

export const lightTheme: SkiptypeTheme = {
  accent: '#4F46E5',
  onAccent: '#FFFFFF',
  surface: '#FFFFFF',
  sunken: '#F3F3F8',
  text: '#16161D',
  muted: '#63636F',
  border: '#E3E3EC',
  warning: '#8F5200',
  warningSurface: '#FFF3DC',
  danger: '#B42318',
  backdrop: 'rgba(16, 16, 28, 0.45)',
  radius: 24,
  fontFamily: undefined,
  fontFamilyBold: undefined,
};

export const darkTheme: SkiptypeTheme = {
  ...lightTheme,
  accent: '#A5A0FF',
  onAccent: '#14122E',
  surface: '#1B1B22',
  sunken: '#26262F',
  text: '#F4F4F8',
  muted: '#A6A6B4',
  border: '#363642',
  warning: '#FFC876',
  warningSurface: '#3A2C12',
  danger: '#FF9A8F',
  backdrop: 'rgba(0, 0, 0, 0.6)',
};

/** The active theme: the system scheme, then `<SkiptypeProvider theme>`, then the prop. */
export function useTheme(override?: Partial<SkiptypeTheme>): SkiptypeTheme {
  const dark = useColorScheme() === 'dark';
  const { theme } = useDefaults();
  return useMemo(() => {
    const shared = typeof theme === 'function' ? theme(dark ? 'dark' : 'light') : theme;
    return { ...(dark ? darkTheme : lightTheme), ...shared, ...override };
  }, [dark, theme, override]);
}

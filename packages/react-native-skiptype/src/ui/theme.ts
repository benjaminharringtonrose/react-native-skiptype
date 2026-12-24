import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useDefaults } from '../react/context';

export interface SkiptypeTheme {
  /** Buttons, ticks and the microphone ring. */
  accent: string;
  onAccent: string;
  /** Background of the bar and the sheet. */
  surface: string;
  /** Background of editors and secondary buttons. */
  sunken: string;
  /** The marker behind quoted words. */
  highlight: string;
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
  accent: '#0B6B4F',
  onAccent: '#FFFFFF',
  surface: '#FFFFFF',
  sunken: '#F1F5F2',
  highlight: '#FFF0A3',
  text: '#13201B',
  muted: '#5A6A63',
  border: '#DDE5E0',
  warning: '#93370D',
  warningSurface: '#FDE8DA',
  danger: '#B42318',
  backdrop: 'rgba(12, 24, 19, 0.45)',
  radius: 24,
  fontFamily: undefined,
  fontFamilyBold: undefined,
};

export const darkTheme: SkiptypeTheme = {
  ...lightTheme,
  accent: '#6FD6AE',
  onAccent: '#06281D',
  surface: '#18211D',
  sunken: '#0F1512',
  highlight: '#4D4514',
  text: '#EFF5F1',
  muted: '#9DB0A7',
  border: '#2D3A34',
  warning: '#FFB48A',
  warningSurface: '#43281A',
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

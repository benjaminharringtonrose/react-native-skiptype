import { useColorScheme } from 'react-native';
import { darkTheme, lightTheme, type SkiptypeTheme } from 'react-native-skiptype';

export const usePalette = (): SkiptypeTheme =>
  useColorScheme() === 'dark' ? darkTheme : lightTheme;

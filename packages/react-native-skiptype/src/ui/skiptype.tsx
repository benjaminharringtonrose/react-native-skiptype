import type { JSX } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { SkiptypeBar } from './bar';
import { SkiptypeSheet, type SkiptypeSheetProps } from './sheet';

export interface SkiptypeProps extends SkiptypeSheetProps {
  /** Style of the bar. */
  style?: StyleProp<ViewStyle>;
}

/** Everything in one component: the bar, and the review sheet it opens. */
export function Skiptype({ style, ...shared }: SkiptypeProps): JSX.Element {
  const { controller, theme, strings } = shared;
  return (
    <>
      <SkiptypeBar controller={controller} theme={theme} strings={strings} style={style} />
      <SkiptypeSheet {...shared} />
    </>
  );
}

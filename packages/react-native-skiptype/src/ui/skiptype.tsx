import type { JSX } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { BarSlot } from './bar';
import { SkiptypeSheet, type SkiptypeSheetProps } from './sheet';

export interface SkiptypeProps extends SkiptypeSheetProps {
  /** Style of the bar. */
  style?: StyleProp<ViewStyle>;
}

/** Everything in one component: the bar, and the sheet it opens if you ask for a review. */
export function Skiptype({ style, ...shared }: SkiptypeProps): JSX.Element {
  const { controller, theme, strings, bar, renderBar } = shared;
  return (
    <>
      <BarSlot
        {...bar}
        controller={controller}
        renderBar={renderBar}
        theme={theme}
        strings={strings}
        style={style}
      />
      <SkiptypeSheet {...shared} />
    </>
  );
}

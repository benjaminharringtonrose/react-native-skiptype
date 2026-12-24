import type { JSX } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { SkiptypeBar } from './bar';
import { SkiptypeSheet, type SkiptypeSheetProps } from './sheet';

export interface SkiptypeProps extends SkiptypeSheetProps {
  /** Hide the camera button. */
  camera?: boolean;
  /** Style of the bar. */
  style?: StyleProp<ViewStyle>;
}

/** Everything in one component: the bar, and the review sheet it opens. */
export function Skiptype({ camera, style, ...shared }: SkiptypeProps): JSX.Element {
  const { controller, theme, strings } = shared;
  return (
    <>
      <SkiptypeBar
        controller={controller}
        camera={camera}
        theme={theme}
        strings={strings}
        style={style}
      />
      <SkiptypeSheet {...shared} />
    </>
  );
}

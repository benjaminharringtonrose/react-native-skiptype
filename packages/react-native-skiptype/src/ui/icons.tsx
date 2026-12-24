import type { JSX } from 'react';
import { View } from 'react-native';

// Drawn with views, so the library needs neither an icon font nor an SVG package.

interface IconProps {
  color: string;
}

export function MicIcon({ color }: IconProps): JSX.Element {
  return (
    <View style={{ width: 20, height: 24, alignItems: 'center' }}>
      <View style={{ width: 9, height: 14, borderRadius: 5, backgroundColor: color }} />
      <View
        style={{
          position: 'absolute',
          top: 8,
          width: 17,
          height: 10,
          borderWidth: 2,
          borderTopWidth: 0,
          borderColor: color,
          borderBottomLeftRadius: 9,
          borderBottomRightRadius: 9,
        }}
      />
      <View
        style={{ position: 'absolute', top: 18, width: 2, height: 4, backgroundColor: color }}
      />
      <View
        style={{
          position: 'absolute',
          top: 21,
          width: 9,
          height: 2,
          borderRadius: 1,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export function StopIcon({ color }: IconProps): JSX.Element {
  return <View style={{ width: 15, height: 15, borderRadius: 4, backgroundColor: color }} />;
}

export function CameraIcon({ color }: IconProps): JSX.Element {
  return (
    <View style={{ width: 24, height: 20, alignItems: 'center' }}>
      <View
        style={{
          width: 9,
          height: 4,
          borderTopLeftRadius: 2,
          borderTopRightRadius: 2,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          width: 24,
          height: 16,
          borderRadius: 5,
          borderWidth: 2,
          borderColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{ width: 7, height: 7, borderRadius: 4, borderWidth: 2, borderColor: color }}
        />
      </View>
    </View>
  );
}

export function CheckIcon({ color }: IconProps): JSX.Element {
  return (
    <View
      style={{
        width: 7,
        height: 12,
        marginTop: -3,
        borderRightWidth: 2.5,
        borderBottomWidth: 2.5,
        borderColor: color,
        transform: [{ rotate: '45deg' }],
      }}
    />
  );
}

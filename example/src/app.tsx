import {
  createDrawerNavigator,
  type DrawerContentComponentProps,
  useDrawerProgress,
} from '@react-navigation/drawer';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import type { JSX, ReactNode } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { HowItWorks } from './how';
import { ProfileScreen } from './profile-screen';
import { usePalette } from './theme';

const Drawer = createDrawerNavigator();

const PAGES: Record<string, { title: string; about: string; icon: string }> = {
  Profile: {
    title: 'Create your profile',
    about: 'Fill a form by voice',
    icon: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
  },
  HowItWorks: {
    title: 'How it works',
    about: 'Every step, with pictures',
    icon: 'M5 5h5v5H5ZM14 14h5v5h-5ZM10 7.5h4.5a2 2 0 0 1 2 2V14M7.5 10v4.5a2 2 0 0 0 2 2H14',
  },
};

// From this width on, as in a browser, the menu is always there.
const WIDE = 900;

const DOCS = 'https://benjaminharringtonrose.github.io/react-native-skiptype/';
const CODE = 'https://github.com/benjaminharringtonrose/react-native-skiptype';

export function App(): JSX.Element {
  const theme = usePalette();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const base = useColorScheme() === 'dark' ? DarkTheme : DefaultTheme;
  return (
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <NavigationContainer
          theme={{ ...base, colors: { ...base.colors, background: theme.surface } }}
        >
          <Drawer.Navigator
            drawerContent={(props) => <Menu {...props} />}
            screenOptions={{
              headerShown: false,
              // The menu lies still, and the page moves aside to show it.
              drawerType: wide ? 'permanent' : 'back',
              drawerStyle: {
                width: Math.min(width * 0.78, 320),
                backgroundColor: theme.surface,
                borderRightWidth: 0,
              },
              overlayColor: 'transparent',
              overlayAccessibilityLabel: 'Close menu',
              swipeEdgeWidth: 40,
            }}
          >
            <Drawer.Screen name="Profile">
              {({ navigation }) => (
                <Page name="Profile" onMenu={navigation.openDrawer}>
                  <ProfileScreen />
                </Page>
              )}
            </Drawer.Screen>
            <Drawer.Screen name="HowItWorks">
              {({ navigation }) => (
                <Page name="HowItWorks" onMenu={navigation.openDrawer}>
                  <HowItWorks onSpeak={() => navigation.navigate('Profile')} />
                </Page>
              )}
            </Drawer.Screen>
          </Drawer.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** A page with its title bar. It shrinks into a card as the menu opens. */
function Page({
  name,
  onMenu,
  children,
}: {
  name: string;
  onMenu: () => void;
  children: ReactNode;
}): JSX.Element {
  const theme = usePalette();
  const { top } = useSafeAreaInsets();
  const progress = useDrawerProgress();
  const wide = useWindowDimensions().width >= WIDE;
  const still = useReducedMotion() || wide;
  const card = useAnimatedStyle(() => ({
    borderRadius: wide ? 0 : interpolate(progress.value, [0, 1], [0, 32]),
    transform: [{ scale: still ? 1 : interpolate(progress.value, [0, 1], [1, 0.88]) }],
  }));
  return (
    <Animated.View style={[styles.fill, styles.card, { backgroundColor: theme.sunken }, card]}>
      <View style={[styles.header, { paddingTop: top + (wide ? 20 : 6) }]}>
        {!wide && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            hitSlop={6}
            onPress={onMenu}
            style={({ pressed }) => [
              styles.menu,
              { backgroundColor: theme.surface, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Icon path="M5 9h14M5 15h9" color={theme.text} />
          </Pressable>
        )}
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
          {PAGES[name]?.title}
        </Text>
      </View>
      <View style={styles.fill}>{children}</View>
    </Animated.View>
  );
}

function Menu({ state, navigation }: DrawerContentComponentProps): JSX.Element {
  const theme = usePalette();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.drawer, { paddingTop: top + 28, paddingBottom: bottom + 16 }]}>
      <View style={styles.brand}>
        <Text style={[styles.name, { color: theme.text }]}>skiptype</Text>
        <Text style={[styles.about, { color: theme.muted }]}>Example app</Text>
      </View>

      <View style={styles.items}>
        {state.routes.map((route, index) => {
          const page = PAGES[route.name];
          const on = index === state.index;
          const color = on ? theme.onAccent : theme.text;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => (on ? navigation.closeDrawer() : navigation.navigate(route.name))}
              style={({ pressed }) => [
                styles.item,
                { backgroundColor: on ? theme.accent : pressed ? theme.sunken : 'transparent' },
              ]}
            >
              <Icon path={page?.icon ?? ''} color={color} />
              <View style={styles.fill}>
                <Text style={[styles.itemTitle, { color }]}>{page?.title}</Text>
                <Text style={[styles.about, { color: on ? theme.onAccent : theme.muted }]}>
                  {page?.about}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.links}>
        {[
          ['Documentation', DOCS],
          ['Code on GitHub', CODE],
        ].map(([label, url]) => (
          <Pressable
            key={label}
            accessibilityRole="link"
            onPress={() => Linking.openURL(url as string)}
            style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.linkText, { color: theme.text }]}>{label}</Text>
            <Icon path="M8 16 16 8M9.5 8H16v6.5" color={theme.muted} size={20} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function Icon({
  path,
  color,
  size = 24,
}: {
  path: string;
  color: string;
  size?: number;
}): JSX.Element {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  card: { overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  menu: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  title: { flex: 1, fontSize: 24, fontWeight: '700', letterSpacing: -0.4 },
  drawer: { flex: 1, paddingHorizontal: 14 },
  brand: { paddingHorizontal: 14, paddingBottom: 28 },
  name: { fontSize: 28, fontWeight: '700', letterSpacing: -0.8 },
  about: { fontSize: 14, lineHeight: 20 },
  items: { flex: 1, gap: 6 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  itemTitle: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  links: { paddingHorizontal: 14 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
  },
  linkText: { fontSize: 16, fontWeight: '500' },
});

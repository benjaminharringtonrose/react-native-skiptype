import {
  createDrawerNavigator,
  type DrawerContentComponentProps,
  useDrawerProgress,
} from '@react-navigation/drawer';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { type JSX, type ReactNode, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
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
import { ExpenseScreen } from './examples/expense';
import { JobScreen } from './examples/job';
import { HeaderHeight } from './examples/parts';
import { PizzaScreen } from './examples/pizza';
import { ProfileScreen } from './examples/profile';
import { TableScreen } from './examples/table';
import { VisitScreen } from './examples/visit';
import { HowItWorks } from './how';
import { usePalette } from './theme';

const Drawer = createDrawerNavigator();

const EXAMPLES: Record<string, () => JSX.Element> = {
  Profile: ProfileScreen,
  Table: TableScreen,
  Pizza: PizzaScreen,
  Expense: ExpenseScreen,
  Visit: VisitScreen,
  Job: JobScreen,
};

const PAGES: Record<string, { title: string; about: string; icon: string }> = {
  Profile: {
    title: 'Create your profile',
    about: 'With or without a check',
    icon: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM5 20a7 7 0 0 1 14 0',
  },
  Table: {
    title: 'Book a table',
    about: 'Four looks for the bar',
    icon: 'M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM4 10h16M8 3v4M16 3v4',
  },
  Pizza: {
    title: 'Order a pizza',
    about: 'Add to a list, and take from it',
    icon: 'M4 7c5-3 11-3 16 0L12 21ZM10 11h.01M14 11h.01M12 15h.01',
  },
  Expense: {
    title: 'Add an expense',
    about: 'Answers under their fields',
    icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2ZM9 8h6M9 12h6',
  },
  Visit: {
    title: 'See a doctor',
    about: 'Asks only when unsure',
    icon: 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6Z',
  },
  Job: {
    title: 'Apply for a job',
    about: 'One form, three steps',
    icon: 'M5 8h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 8ZM9 8V5h6v3M3.5 13h17',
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
            {Object.entries(EXAMPLES).map(([name, Example]) => (
              <Drawer.Screen key={name} name={name}>
                {({ navigation }) => (
                  <Page name={name} onMenu={navigation.openDrawer}>
                    <Example />
                  </Page>
                )}
              </Drawer.Screen>
            ))}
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
  const [height, setHeight] = useState(0);
  const progress = useDrawerProgress();
  const wide = useWindowDimensions().width >= WIDE;
  const still = useReducedMotion() || wide;
  const card = useAnimatedStyle(() => ({
    borderRadius: wide ? 0 : interpolate(progress.value, [0, 1], [0, 32]),
    transform: [{ scale: still ? 1 : interpolate(progress.value, [0, 1], [1, 0.88]) }],
  }));
  return (
    <Animated.View style={[styles.fill, styles.card, { backgroundColor: theme.sunken }, card]}>
      <View
        onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
        style={[styles.header, { paddingTop: top + (wide ? 20 : 6) }]}
      >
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
      <HeaderHeight value={height}>
        <View style={styles.fill}>{children}</View>
      </HeaderHeight>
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

      <ScrollView style={styles.fill} contentContainerStyle={styles.items}>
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
      </ScrollView>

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
  items: { gap: 4, paddingBottom: 12 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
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

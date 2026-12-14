import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { ExercisesScreen } from './ExercisesScreen';
import { MesocyclesScreen } from './MesocyclesScreen';
import { TodayScreen } from './TodayScreen';
import {
  openWorkoutRepositories,
  WorkoutRepositories,
} from './workout-repositories';

type WorkoutTabName = 'Today' | 'Mesocycles' | 'Exercises' | 'Progress';

const WORKOUT_TABS: readonly {
  readonly id: WorkoutTabName;
  readonly label: string;
  readonly icon: string;
}[] = [
  { id: 'Today', label: 'Today', icon: '⚡' },
  { id: 'Mesocycles', label: 'Mesocycles', icon: '📅' },
  { id: 'Exercises', label: 'Exercises', icon: '🏋️' },
  { id: 'Progress', label: 'Progress', icon: '📈' },
] as const;

const PLACEHOLDER_COPY: Record<
  Exclude<WorkoutTabName, 'Exercises' | 'Mesocycles' | 'Today'>,
  { readonly title: string; readonly body: string }
> = {
  Progress: {
    title: 'Progress',
    body: 'Volume landmark analytics and progression trends arrive in a later update.',
  },
};

function TabPlaceholder({ tab }: { tab: WorkoutTabName }): React.ReactElement {
  const copy =
    PLACEHOLDER_COPY[
      tab as Exclude<WorkoutTabName, 'Exercises' | 'Mesocycles' | 'Today'>
    ];
  return (
    <View style={styles.placeholder}>
      <Text style={styles.placeholderTitle}>{copy.title}</Text>
      <Text style={styles.placeholderBody}>{copy.body}</Text>
    </View>
  );
}

function WorkoutAppShell() {
  // Android 15+ enforces edge-to-edge: the app draws under the status and
  // navigation bars, so the shell pads both edges from the measured insets.
  // Without this, the tab bar renders behind the 3-button navigation bar.
  const insets = useSafeAreaInsets();
  const [repositories, setRepositories] = useState<WorkoutRepositories | null>(
    null
  );
  const [bootError, setBootError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkoutTabName>('Today');

  useEffect(() => {
    let cancelled = false;
    openWorkoutRepositories()
      .then((opened) => {
        if (!cancelled) {
          setRepositories(opened);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setBootError(
            err instanceof Error ? err.message : 'Failed to open local data.'
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  let content: React.ReactNode;
  if (bootError !== null) {
    content = (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderTitle}>Storage unavailable</Text>
        <Text style={styles.placeholderBody}>{bootError}</Text>
      </View>
    );
  } else if (repositories === null) {
    content = (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderBody}>
          Preparing local Exercise catalog…
        </Text>
      </View>
    );
  } else if (activeTab === 'Today') {
    content = (
      <TodayScreen
        mesocycleRepository={repositories.mesocycleRepository}
        exerciseRepository={repositories.exerciseRepository}
        onOpenMesocycles={() => setActiveTab('Mesocycles')}
      />
    );
  } else if (activeTab === 'Exercises') {
    content = (
      <ExercisesScreen
        exerciseRepository={repositories.exerciseRepository}
        equipmentProfileRepository={repositories.equipmentProfileRepository}
      />
    );
  } else if (activeTab === 'Mesocycles') {
    content = (
      <MesocyclesScreen
        mesocycleRepository={repositories.mesocycleRepository}
        exerciseRepository={repositories.exerciseRepository}
        equipmentProfileRepository={repositories.equipmentProfileRepository}
      />
    );
  } else {
    content = <TabPlaceholder tab={activeTab} />;
  }

  return (
    <View style={styles.app}>
      <ExpoStatusBar style="light" />
      <View style={[styles.content, { paddingTop: insets.top }]}>
        {content}
      </View>
      <View style={[styles.tabBar, { paddingBottom: insets.bottom + 8 }]}>
        {WORKOUT_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              style={styles.tabButton}
              onPress={() => setActiveTab(tab.id)}
              accessibilityState={{ selected: isActive }}
            >
              <Text style={isActive ? styles.tabIconActive : styles.tabIcon}>
                {tab.icon}
              </Text>
              <Text style={isActive ? styles.tabLabelActive : styles.tabLabel}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <SafeAreaProvider>
        <WorkoutAppShell />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  app: {
    flex: 1,
    backgroundColor: '#111412',
  },
  content: {
    flex: 1,
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 8,
  },
  placeholderTitle: {
    color: '#e2e5df',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  placeholderBody: {
    color: '#a0a79f',
    fontSize: 14,
    textAlign: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#101411',
    borderTopWidth: 1,
    borderTopColor: '#283029',
    paddingTop: 6,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  tabIcon: {
    fontSize: 18,
    opacity: 0.55,
  },
  tabIconActive: {
    fontSize: 18,
  },
  tabLabel: {
    color: '#7b847b',
    fontSize: 11,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#a6b49b',
    fontSize: 11,
    fontWeight: '700',
  },
});

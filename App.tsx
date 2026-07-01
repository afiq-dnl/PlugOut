import { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { View, ActivityIndicator } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppNavigator } from './src/navigation/AppNavigator';
import { SignInScreen } from './src/features/profile/SignInScreen';
import { useStore } from './src/core/store';

function Root() {
  const profile       = useStore((s) => s.profile);
  const profileLoaded = useStore((s) => s.profileLoaded);
  const loadProfile   = useStore((s) => s.loadProfile);

  useEffect(() => { loadProfile(); }, []);

  if (!profileLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0f1117', alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color="#3b82f6" size="large" />
      </View>
    );
  }

  return profile ? <AppNavigator /> : <SignInScreen />;
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Root />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

import * as Sentry from '@sentry/react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Mapbox from '@rnmapbox/maps';
import { View } from 'react-native';
import {
  useFonts,
  Poppins_300Light,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
} from '@expo-google-fonts/poppins';
import { Inter_400Regular, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { useThemeColors } from './src/core/hooks/useThemeColors';
import { AppNavigator } from './src/navigation/AppNavigator';

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  tracesSampleRate: 1.0,
  environment: __DEV__ ? 'development' : 'production',
});

Mapbox.setAccessToken(process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? '');

function Inner() {
  const C = useThemeColors();
  // isDark: text is white = dark mode
  const isDark = C.text === '#FFFFFF';
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <AppNavigator />
    </View>
  );
}

function FontGate() {
  const C = useThemeColors();
  return <View style={{ flex: 1, backgroundColor: C.bg }} />;
}

export default Sentry.wrap(function App() {
  const [fontsLoaded, fontError] = useFonts({
    Poppins_300Light,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Inter_400Regular,
    Inter_600SemiBold,
  });

  // Wait for the fonts. Text measured with the system font keeps that width after the swap,
  // which cut the ends off labels ("Get starte"). A font error must not block the app.
  if (!fontsLoaded && !fontError) return <FontGate />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Inner />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
});

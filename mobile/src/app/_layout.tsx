import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AssistanceProvider } from '@/contexts/assistance-context';
import { OrganiserAuthProvider } from '@/contexts/organiser-auth-context';
import { VolunteerAuthProvider } from '@/contexts/volunteer-auth-context';

import * as Location from 'expo-location';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();

    async function handleSplashFinished() {
    try {
      let permission = await Location.getForegroundPermissionsAsync();

      if (permission.status === 'undetermined') {
        permission = await Location.requestForegroundPermissionsAsync();
      }

      if (permission.status !== 'granted') {
        console.log('Safe Steps GPS test: Location permission not granted.');
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      console.log('Safe Steps GPS test:', {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    } catch (error) {
      console.warn('Safe Steps GPS test failed:', error);
    }
  }

  useEffect(() => {
    function handleNotificationResponse(
      response: Notifications.NotificationResponse
    ) {
      const data = response.notification.request.content.data;

      if (!data) {
        return;
      }

      if (data.type === 'service_online') {
        router.push('/staff-login');
        return;
      }

      const requestId = data.request_id;

      if (
        data.type === 'new_assistance_request' &&
        (typeof requestId === 'number' || typeof requestId === 'string')
      ) {
        router.push({
          pathname: '/(tabs)/volunteer',
          params: { requestId: String(requestId) },
        });
      }
    }

    const subscription =
      Notifications.addNotificationResponseReceivedListener(
        handleNotificationResponse
      );

    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        handleNotificationResponse(response);
        Notifications.clearLastNotificationResponseAsync();
      }
    });

    return () => subscription.remove();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <OrganiserAuthProvider>
        <VolunteerAuthProvider>
          <AssistanceProvider>
            <AnimatedSplashOverlay onFinished={handleSplashFinished} />

            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(tabs)" />

              <Stack.Screen
                name="staff-login"
                options={{
                  headerShown: true,
                  title: 'Staff Login',
                }}
              />
              <Stack.Screen
                name="organiser-login"
                options={{
                  headerShown: true,
                  title: 'Organiser Login',
                }}
              />
            </Stack>
          </AssistanceProvider>
        </VolunteerAuthProvider>
      </OrganiserAuthProvider>
    </ThemeProvider>
  );
}
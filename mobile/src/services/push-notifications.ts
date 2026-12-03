
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { apiRequest } from './api';
import { getAuthToken } from './secure-storage';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function registerForPushNotifications(): Promise<string | null> {
  // Push notifications require a physical device.
  if (!Device.isDevice) {
    console.log('Push notifications require a physical device.');
    return null;
  }

  // Check existing notification permissions.
  const existingPermissions = await Notifications.getPermissionsAsync();

  let finalStatus = existingPermissions.status;

  // Request permission if it hasn't already been granted.
  if (finalStatus !== 'granted') {
    const requestedPermissions = await Notifications.requestPermissionsAsync();
    finalStatus = requestedPermissions.status;
  }

  // Stop if permission wasn't granted.
  if (finalStatus !== 'granted') {
    console.log('Notification permission was not granted.');
    return null;
  }

  // Set up the Android notification channel.
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('safe-steps-requests', {
      name: 'Safe Steps Requests',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#000000',
    });
  }

  // Retrieve the EAS project ID.
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;

  if (!projectId) {
    throw new Error('The Expo project ID could not be found.');
  }

  // Obtain the Expo push token.
  const pushToken = await Notifications.getExpoPushTokenAsync({
    projectId,
  });

  return pushToken.data;
}

export async function registerVolunteerDevice(): Promise<void> {
  // Retrieve the authenticated volunteer's token.
  const authToken = await getAuthToken();
  console.log('Volunteer auth token available:', !!authToken);

  if (!authToken) {
    return;
  }

  // Request notification permission and obtain the Expo push token.
  const pushToken = await registerForPushNotifications();
  console.log('Expo push token available:', !!pushToken);

  if (!pushToken) {
    return;
  }

  // Register this device with the Safe Steps backend.
  await apiRequest('/volunteer/register-device', {
    method: 'POST',
    token: authToken,
    body: {
      push_token: pushToken,
      platform: Platform.OS,
      device_name: Device.deviceName ?? '',
    },
  });
}
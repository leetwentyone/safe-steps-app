import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'safe_steps_volunteer_token';
const ORGANISER_TOKEN_KEY = 'safe_steps_organiser_token';

export async function saveAuthToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function getAuthToken(): Promise<string | null> {
  return await SecureStore.getItemAsync(TOKEN_KEY);
}

export async function deleteAuthToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function saveOrganiserAuthToken(
  token: string
): Promise<void> {
  await SecureStore.setItemAsync(ORGANISER_TOKEN_KEY, token);
}

export async function getOrganiserAuthToken(): Promise<string | null> {
  return await SecureStore.getItemAsync(ORGANISER_TOKEN_KEY);
}

export async function deleteOrganiserAuthToken(): Promise<void> {
  await SecureStore.deleteItemAsync(ORGANISER_TOKEN_KEY);
}
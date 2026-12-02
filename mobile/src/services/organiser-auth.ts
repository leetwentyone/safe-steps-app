import { apiRequest } from './api';
import {
    deleteOrganiserAuthToken,
    getOrganiserAuthToken,
    saveOrganiserAuthToken,
} from './secure-storage';

type LoginResponse = {
  success: boolean;
  token: string;
  expires_at: string;
  organiser: OrganiserProfile;
};

export type OrganiserProfile = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
};

type ProfileResponse = {
  success: boolean;
  organiser: OrganiserProfile;
};

type LogoutResponse = {
  success: boolean;
  message: string;
};

export async function organiserLogin(
  email: string,
  password: string
): Promise<OrganiserProfile> {
  const response = await apiRequest<LoginResponse>(
    '/organiser/login',
    {
      method: 'POST',
      body: { email, password },
    }
  );

  await saveOrganiserAuthToken(response.token);

  return await getOrganiserProfile();
}

export async function getOrganiserProfile(): Promise<OrganiserProfile> {
  const token = await getOrganiserAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  const response = await apiRequest<ProfileResponse>(
    '/organiser/me',
    { token }
  );

  return response.organiser;
}

export async function organiserLogout(): Promise<void> {
  const token = await getOrganiserAuthToken();

  try {
    if (token) {
      await apiRequest<LogoutResponse>(
        '/organiser/logout',
        { method: 'POST', token }
      );
    }
  } finally {
    await deleteOrganiserAuthToken();
  }
}
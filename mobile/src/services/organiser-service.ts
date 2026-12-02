import { apiRequest } from './api';
import { getOrganiserAuthToken } from './secure-storage';

export type OrganiserServiceSettings = {
  enabled: boolean;
  request_timeout_minutes: number;
};

type OrganiserServiceResponse = {
  success: boolean;
  service: OrganiserServiceSettings;
};

export async function getPublicServiceSettings(): Promise<OrganiserServiceSettings> {
  const response = await apiRequest<OrganiserServiceResponse>(
    '/service',
  );

  return response.service;
}

export async function getOrganiserServiceSettings(): Promise<OrganiserServiceSettings> {
  const token = await getOrganiserAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  const response = await apiRequest<OrganiserServiceResponse>(
    '/organiser/service',
    { token },
  );

  return response.service;
}

export async function updateOrganiserServiceSettings(
  enabled: boolean,
): Promise<OrganiserServiceSettings> {
  const token = await getOrganiserAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  const response = await apiRequest<OrganiserServiceResponse>(
    '/organiser/service',
    {
      method: 'POST',
      token,
      body: { enabled },
    },
  );

  return response.service;
}
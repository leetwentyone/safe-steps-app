import { apiRequest } from './api';
import { getAuthToken } from './secure-storage';

export type VolunteerAvailability = {
  volunteer_id: number;
  is_available: boolean;
  updated_at: string | null;
};

type AvailabilityResponse = {
  success: boolean;
  availability: VolunteerAvailability;
};

export async function getVolunteerAvailability(): Promise<VolunteerAvailability> {
  const token = await getAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  const response = await apiRequest<AvailabilityResponse>(
    '/volunteer/availability',
    { token },
  );

  return response.availability;
}

export async function updateVolunteerAvailability(
  isAvailable: boolean,
): Promise<VolunteerAvailability> {
  const token = await getAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  const response = await apiRequest<AvailabilityResponse>(
    '/volunteer/availability',
    {
      method: 'POST',
      token,
      body: {
        is_available: isAvailable,
      },
    },
  );

  return response.availability;
}
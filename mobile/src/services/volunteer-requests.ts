import { apiRequest } from './api';
import { getAuthToken } from './secure-storage';

export type VolunteerAssistanceRequest = {
  id: number;
  location_label: string;
  latitude: string | number;
  longitude: string | number;
  status: 'waiting' | 'accepted' | 'contacted';
  timeout_at: string | null;
  created_at: string;
};

type VolunteerRequestsResponse = {
  success: boolean;
  requests: VolunteerAssistanceRequest[];
  count: number;
};

export async function getVolunteerRequests(): Promise<VolunteerAssistanceRequest[]> {
  const token = await getAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  const response = await apiRequest<VolunteerRequestsResponse>(
    '/volunteer/requests',
    { token },
  );

  return response.requests;
}


type AcceptRequestResponse = {
  success: boolean;
  message: string;
  request: {
    id: number;
    status: 'accepted';
    assigned_volunteer_id: number;
    assigned_volunteer_name: string;
    updated_at: string;
  };
};

export async function acceptVolunteerRequest(
  requestId: number,
): Promise<AcceptRequestResponse['request']> {
  const token = await getAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  const response = await apiRequest<AcceptRequestResponse>(
    '/volunteer/requests/accept',
    {
      method: 'POST',
      token,
      body: {
        request_id: requestId,
      },
    },
  );

  return response.request;
}


type VolunteerRequestActionResponse = {
  success: boolean;
  message: string;
  request: {
    id: number;
    status: 'contacted' | 'completed';
    updated_at: string;
    completed_at?: string;
  };
};

export async function markVolunteerContactMade(
  requestId: number,
): Promise<VolunteerRequestActionResponse['request']> {
  const token = await getAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  const response = await apiRequest<VolunteerRequestActionResponse>(
    '/volunteer/requests/contact',
    {
      method: 'POST',
      token,
      body: {
        request_id: requestId,
      },
    },
  );

  return response.request;
}

export async function completeVolunteerRequest(
  requestId: number,
): Promise<VolunteerRequestActionResponse['request']> {
  const token = await getAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  const response = await apiRequest<VolunteerRequestActionResponse>(
    '/volunteer/requests/complete',
    {
      method: 'POST',
      token,
      body: {
        request_id: requestId,
      },
    },
  );

  return response.request;
}

type VolunteerRequestLocationResponse = {
  success: boolean;
  location_available: boolean;
  request_id?: number;
  latitude?: number;
  longitude?: number;
  location_label?: string;
  status?: 'accepted' | 'contacted';
  message?: string;
};

export async function getVolunteerRequestLocation(
  requestId: number,
): Promise<VolunteerRequestLocationResponse> {
  const token = await getAuthToken();

  if (!token) {
    throw new Error('You are not logged in.');
  }

  return apiRequest<VolunteerRequestLocationResponse>(
    `/volunteer/requests/location?request_id=${requestId}`,
    { token },
  );
}
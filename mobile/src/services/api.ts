import { API_BASE_URL } from '@/constants/api';

type ApiOptions = {
  method?: 'GET' | 'POST' | 'DELETE';
  token?: string;
  trackingToken?: string;
  body?: Record<string, unknown>;
};

export async function apiRequest<T>(
  endpoint: string,
  options: ApiOptions = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  if (options.trackingToken) {
    headers['X-Safe-Steps-Tracking-Token'] = options.trackingToken;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body
      ? JSON.stringify(options.body)
      : undefined,
  });

  const text = await response.text();
  let data: any = {};

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    const preview = text
      .slice(0, 500)
      .replace(/\s+/g, ' ')
      .trim();

    throw new Error(
      `Unexpected response from server (HTTP ${response.status}).`
    );
  }

  if (!response.ok) {
    throw new Error(
      data.message ?? 'Something went wrong. Please try again.'
    );
  }

  return data as T;
}

export type PublicRequestStatusResponse = {
  success: boolean;
  request: {
    id: number;
    status: string;
    timeout_at: string | null;
    assigned_volunteer_name: string | null;
  };
};

export async function getPublicRequestStatus(
  requestId: string,
  trackingToken: string,
): Promise<PublicRequestStatusResponse> {
  return apiRequest<PublicRequestStatusResponse>(
    `/requests/${requestId}/status`,
    {
      trackingToken,
    },
  );
}
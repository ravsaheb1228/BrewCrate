import axios from 'axios';

let inMemoryAccessToken: string | null = null;
let inMemoryUser: any = null;
let refreshPromise: Promise<{ user: any; accessToken: string } | null> | null = null;

export const setAccessToken = (token: string | null) => {
  inMemoryAccessToken = token;
};

export const getAccessToken = (): string | null => {
  return inMemoryAccessToken;
};

export const setUser = (user: any) => {
  inMemoryUser = user;
};

export const getUser = (): any => {
  return inMemoryUser;
};

/**
 * Restores session silently using the httpOnly refresh cookie.
 * Dedupes concurrent calls to avoid triggering refresh token reuse detection.
 */
export function restoreSession(): Promise<{ user: any; accessToken: string } | null> {
  if (inMemoryAccessToken) {
    return Promise.resolve({ user: inMemoryUser, accessToken: inMemoryAccessToken });
  }
  if (refreshPromise) {
    return refreshPromise;
  }
  refreshPromise = (async () => {
    try {
      const res = await axios.post(
        `${process.env.NEXT_PUBLIC_API_URL || '/api/v1'}/auth/refresh`,
        {},
        {
          withCredentials: true,
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        },
      );
      const { accessToken, user } = res.data;
      setAccessToken(accessToken);
      setUser(user);
      return { user, accessToken };
    } catch {
      setAccessToken(null);
      setUser(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export const apiClient = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || '/api/v1',
  withCredentials: true, // Sends and receives httpOnly refresh cookies
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
});

apiClient.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const session = await restoreSession();
        if (!session) {
          throw new Error('Session restoration failed');
        }
        originalRequest.headers.Authorization = `Bearer ${session.accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshErr) {
        setAccessToken(null);
        setUser(null);
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
          window.location.href = '/login';
        }
        return Promise.reject(refreshErr);
      }
    }
    return Promise.reject(error);
  },
);

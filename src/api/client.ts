import axios, { type InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL } from '@/config/env';
import { auth } from '@/auth/store';
import { AppError, type ApiResponse } from '@/types/api';
import type { AuthResponse } from '@/types/auth';

export const apiClient = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });

const isAuthPath = (url = '') => ['/auth/login', '/auth/refresh', '/auth/otp/', '/auth/forgot-password'].some((p) => url.includes(p));

apiClient.interceptors.request.use((config) => {
  if (!isAuthPath(config.url)) {
    const s = auth.session();
    if (s) config.headers.set('Authorization', `Bearer ${s.accessToken}`);
    config.headers.set('X-Device-Id', auth.deviceId() ?? '');
    const branch = auth.workingBranch();
    if (branch) config.headers.set('X-Working-Branch', branch);
  }
  return config;
});

let refreshing: Promise<string> | null = null;

async function refresh(): Promise<string> {
  const refreshToken = auth.refreshToken();
  if (!refreshToken) throw new AppError('Signed out', 'INVALID_TOKEN', 401);
  const res = await axios.post<ApiResponse<AuthResponse>>(`${API_BASE_URL}/auth/refresh`, { refreshToken }, { timeout: 15000 });
  auth.signIn(res.data.data);
  return res.data.data.accessToken;
}

async function toAppError(error: unknown): Promise<AppError> {
  if (error instanceof AppError) return error;
  if (!axios.isAxiosError(error)) return new AppError(error instanceof Error ? error.message : String(error));
  if (!error.response) return new AppError('Could not reach the server', 'NETWORK_ERROR');
  let data = error.response.data as ApiResponse<unknown> | Blob | undefined;
  if (data instanceof Blob) data = await data.text().then((t) => JSON.parse(t) as ApiResponse<unknown>).catch(() => undefined);
  return new AppError(data?.message ?? error.message, data?.errorCode ?? 'UNKNOWN', error.response.status, data?.data);
}

apiClient.interceptors.response.use(
  (r) => r,
  async (error) => {
    const config = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const failure = await toAppError(error);
    if (failure.status === 403 && failure.errorCode === 'PASSWORD_CHANGE_REQUIRED') auth.patch({ mustChangePassword: true });
    if (failure.status === 401 && config && !config._retry && !isAuthPath(config.url)) {
      try {
        refreshing ??= refresh().finally(() => (refreshing = null));
        config.headers.set('Authorization', `Bearer ${await refreshing}`);
        config._retry = true;
        return apiClient(config);
      } catch (e) {
        if ((await toAppError(e)).status === 401) auth.signOut();
      }
    }
    throw failure;
  },
);

/** Unwrap the ApiResponse envelope, throwing AppError on `success: false`. */
export async function unwrap<T>(promise: Promise<{ data: ApiResponse<T> }>): Promise<T> {
  const { data } = await promise;
  if (!data.success) throw new AppError(data.message ?? 'Request failed', data.errorCode ?? 'UNKNOWN');
  return data.data;
}

export async function unwrapNullable<T>(promise: Promise<{ data: ApiResponse<T | null> }>): Promise<T | null> {
  return (await unwrap(promise)) ?? null;
}

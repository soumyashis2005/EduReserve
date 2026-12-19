import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'ocr_access_token';
export const USER_STORAGE_KEY = 'ocr_auth_user';

let unauthorizedHandler = null;

export function registerUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';
    const isAuthAttempt =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/register');

    if (status === 401 && !isAuthAttempt && typeof unauthorizedHandler === 'function') {
      const code = error?.response?.data?.code;
      const reason =
        code === 'TOKEN_EXPIRED'
          ? 'Your session has expired. Please log in again.'
          : 'Your session is invalid or expired. Please log in again.';
      unauthorizedHandler(reason);
    }

    return Promise.reject(error);
  }
);

export default api;

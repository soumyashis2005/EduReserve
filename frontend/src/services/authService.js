import api from './api';

export async function registerStudent(payload) {
  const response = await api.post('/auth/register', payload);
  return response.data.data;
}

export async function loginUser(payload) {
  const response = await api.post('/auth/login', payload);
  return response.data.data;
}

export async function logoutUser() {
  const response = await api.post('/auth/logout');
  return response.data;
}

export async function fetchCurrentUser() {
  const response = await api.get('/auth/me');
  return response.data.data.user;
}

export async function updateProfile(payload) {
  const response = await api.put('/auth/profile', payload);
  return response.data.data.user;
}

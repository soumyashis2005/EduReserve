import api from './api';

export async function fetchAdminDashboard() {
  const response = await api.get('/admin/dashboard');
  return response.data.data;
}

export async function fetchAdminUsers(params = {}) {
  const response = await api.get('/admin/users', { params });
  return {
    items: response.data.data.items || [],
    meta: response.data.meta || { page: 1, per_page: 12, total: 0, total_pages: 1 },
  };
}

export async function fetchAdminUserDetail(userId) {
  const response = await api.get(`/admin/users/${userId}`);
  return response.data.data.user;
}

export async function createStaffAccount(payload) {
  const response = await api.post('/auth/staff', payload);
  return {
    user: response.data.data.user,
    message: response.data.message,
  };
}

export async function updateUserStatus(userId, isActive) {
  const response = await api.patch(`/admin/users/${userId}/status`, { is_active: isActive });
  return {
    user: response.data.data.user,
    message: response.data.message,
  };
}

export async function updateUserRole(userId, payload) {
  const response = await api.patch(`/admin/users/${userId}/role`, payload);
  return {
    user: response.data.data.user,
    message: response.data.message,
  };
}

export async function fetchAdminCategories(params = {}) {
  const response = await api.get('/admin/categories', { params });
  return response.data.data.items || [];
}

export async function createCategory(payload) {
  const response = await api.post('/admin/categories', payload);
  return {
    category: response.data.data.category,
    message: response.data.message,
  };
}

export async function updateCategory(categoryId, payload) {
  const response = await api.put(`/admin/categories/${categoryId}`, payload);
  return {
    category: response.data.data.category,
    message: response.data.message,
  };
}

export async function deleteCategory(categoryId) {
  const response = await api.delete(`/admin/categories/${categoryId}`);
  return response.data;
}

export async function fetchAuditLogs(params = {}) {
  const response = await api.get('/admin/audit-logs', { params });
  return {
    items: response.data.data.items || [],
    availableActions: response.data.data.available_actions || [],
    availableEntities: response.data.data.available_entities || [],
    meta: response.data.meta || { page: 1, per_page: 20, total: 0, total_pages: 1 },
  };
}

export async function fetchAdminReports(params = {}) {
  const response = await api.get('/admin/reports', { params });
  return response.data.data;
}

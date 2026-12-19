import api from './api';

export async function fetchNotifications(params = {}) {
  const response = await api.get('/notifications', { params });
  return {
    items: response.data.data.items || [],
    unreadCount: response.data.data.unread_count ?? 0,
    meta: response.data.meta || { page: 1, per_page: 15, total: 0, total_pages: 1 },
  };
}

export async function fetchUnreadCount() {
  const response = await api.get('/notifications/unread-count');
  return response.data.data.unread_count ?? 0;
}

export async function markNotificationRead(notificationId) {
  const response = await api.patch(`/notifications/${notificationId}/read`);
  return response.data.data.notification;
}

export async function markAllNotificationsRead() {
  const response = await api.patch('/notifications/read-all');
  return response.data.data;
}

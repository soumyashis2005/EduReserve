import api from './api';

export async function fetchMyReservations(params = {}) {
  const response = await api.get('/reservations/my', { params });
  return {
    items: response.data.data.items || [],
    meta: response.data.meta || { page: 1, per_page: 12, total: 0, total_pages: 1 },
  };
}

export async function fetchAllReservations(params = {}) {
  const response = await api.get('/reservations', { params });
  return {
    items: response.data.data.items || [],
    meta: response.data.meta || { page: 1, per_page: 15, total: 0, total_pages: 1 },
  };
}

export async function fetchReservationById(reservationId) {
  const response = await api.get(`/reservations/${reservationId}`);
  return response.data.data.reservation;
}

export async function createReservation(payload) {
  const response = await api.post('/reservations', payload);
  return {
    reservation: response.data.data.reservation,
    message: response.data.message,
  };
}

export async function cancelReservation(reservationId, reason = '') {
  const payload = reason && reason.trim() ? { reason: reason.trim() } : {};
  const response = await api.patch(`/reservations/${reservationId}/cancel`, payload);
  return {
    reservation: response.data.data.reservation,
    message: response.data.message,
  };
}

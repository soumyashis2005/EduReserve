import api from './api';

export async function fetchOfferings(params = {}) {
  const response = await api.get('/offerings', { params });
  return {
    items: response.data.data.items || [],
    meta: response.data.meta || { page: 1, per_page: 12, total: 0, total_pages: 1 },
  };
}

export async function fetchOfferingById(offeringId) {
  const response = await api.get(`/offerings/${offeringId}`);
  return response.data.data.offering;
}

export async function checkOfferingEligibility(offeringId) {
  const response = await api.get(`/offerings/${offeringId}/eligibility`);
  return response.data.data.eligibility;
}

export async function createOffering(payload) {
  const response = await api.post('/offerings', payload);
  return {
    offering: response.data.data.offering,
    message: response.data.message,
  };
}

export async function updateOffering(offeringId, payload) {
  const response = await api.put(`/offerings/${offeringId}`, payload);
  return {
    offering: response.data.data.offering,
    message: response.data.message,
  };
}

export async function deleteOffering(offeringId) {
  const response = await api.delete(`/offerings/${offeringId}`);
  return response.data;
}

export async function fetchOfferingReservations(offeringId, params = {}) {
  const response = await api.get(`/offerings/${offeringId}/reservations`, { params });
  return {
    items: response.data.data.items || [],
    meta: response.data.meta || { page: 1, per_page: 15, total: 0, total_pages: 1 },
  };
}

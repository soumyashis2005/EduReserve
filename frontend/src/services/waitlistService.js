import api from './api';

export async function fetchMyWaitlist(params = {}) {
  const response = await api.get('/waitlist/my', { params });
  return {
    items: response.data.data.items || [],
    meta: response.data.meta || { page: 1, per_page: 12, total: 0, total_pages: 1 },
  };
}

export async function joinWaitlist(offeringId) {
  const response = await api.post('/waitlist', { offering_id: offeringId });
  return {
    waitlistEntry: response.data.data.waitlist_entry,
    reservation: response.data.data.reservation,
    message: response.data.message,
  };
}

export async function leaveWaitlist(entryId) {
  const response = await api.delete(`/waitlist/${entryId}`);
  return {
    waitlistEntry: response.data.data.waitlist_entry,
    message: response.data.message,
  };
}

export async function fetchOfferingWaitlist(offeringId, params = {}) {
  const response = await api.get(`/waitlist/offering/${offeringId}`, { params });
  return {
    items: response.data.data.items || [],
    offering: response.data.data.offering || null,
    meta: response.data.meta || { page: 1, per_page: 25, total: 0, total_pages: 1 },
  };
}

export async function promoteNextWaitlisted(offeringId) {
  const response = await api.post(`/waitlist/offering/${offeringId}/promote`);
  return {
    promoted: Boolean(response.data.data.promoted),
    waitlistEntry: response.data.data.waitlist_entry || null,
    offering: response.data.data.offering || null,
    message: response.data.message,
  };
}

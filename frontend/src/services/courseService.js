import api from './api';

export async function fetchCategories() {
  const response = await api.get('/categories');
  return response.data.data.items || [];
}

export async function fetchCourses(params = {}) {
  const response = await api.get('/courses', { params });
  return {
    items: response.data.data.items || [],
    meta: response.data.meta || { page: 1, per_page: 9, total: 0, total_pages: 1 },
  };
}

export async function fetchCourseById(courseId) {
  const response = await api.get(`/courses/${courseId}`);
  return response.data.data.course;
}

export async function updateCourse(courseId, payload) {
  const response = await api.put(`/courses/${courseId}`, payload);
  return {
    course: response.data.data.course,
    message: response.data.message,
  };
}

export async function createCourse(payload) {
  const response = await api.post('/courses', payload);
  return {
    course: response.data.data.course,
    message: response.data.message,
  };
}

export async function publishCourse(courseId) {
  const response = await api.patch(`/courses/${courseId}/publish`);
  return {
    course: response.data.data.course,
    message: response.data.message,
  };
}

export async function unpublishCourse(courseId) {
  const response = await api.patch(`/courses/${courseId}/unpublish`);
  return {
    course: response.data.data.course,
    message: response.data.message,
  };
}

export async function deleteCourse(courseId) {
  const response = await api.delete(`/courses/${courseId}`);
  return response.data;
}

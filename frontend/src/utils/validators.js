const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export function isValidEmail(email) {
  return EMAIL_REGEX.test(String(email || '').trim());
}

export function validatePassword(password) {
  const value = String(password || '');
  if (value.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(value)) {
    return 'Password must contain at least one uppercase letter.';
  }
  if (!/[a-z]/.test(value)) {
    return 'Password must contain at least one lowercase letter.';
  }
  if (!/[0-9]/.test(value)) {
    return 'Password must contain at least one digit.';
  }
  return null;
}

export function extractApiError(error, fallbackMessage = 'Something went wrong. Please try again.') {
  if (!error?.response) {
    return {
      message: 'Unable to reach the server. Please verify the backend service is running.',
      fieldErrors: {},
      code: 'NETWORK_ERROR',
    };
  }

  const data = error.response.data || {};
  return {
    message: data.message || fallbackMessage,
    fieldErrors: data.errors && typeof data.errors === 'object' ? data.errors : {},
    code: data.code || null,
  };
}

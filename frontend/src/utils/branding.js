export const BRAND_NAME = 'EduReserve';
export const BRAND_TAGLINE = 'Learn. Explore. Reserve.';
export const BRAND_DESCRIPTION = 'A Smart Online Course Reservation Platform';

export function getBrandName() {
  const configured = import.meta.env.VITE_APP_NAME;
  if (!configured || /^course\s*reserve$/i.test(configured.trim())) {
    return BRAND_NAME;
  }
  return configured.trim();
}

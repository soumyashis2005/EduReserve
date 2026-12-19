import LoadingSpinner from '../components/LoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import PortalLayout from './PortalLayout';
import PublicLayout from './PublicLayout';

export default function AdaptiveCourseLayout() {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <LoadingSpinner fullPage label="Loading courses..." />;
  }

  if (isAuthenticated && user?.role === 'student') {
    return <PortalLayout />;
  }

  return <PublicLayout />;
}

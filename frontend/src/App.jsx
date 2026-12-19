import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute } from './components';
import { AuthProvider, NotificationProvider } from './context';
import { AdaptiveCourseLayout, PortalLayout, PublicLayout } from './layouts';
import {
  AboutPage,
  AdminAuditLogsPage,
  AdminCategoriesPage,
  AdminCoursesPage,
  AdminDashboardPage,
  AdminReportsPage,
  AdminReservationsPage,
  AdminUsersPage,
  CoordinatorCoursesPage,
  CoordinatorDashboardPage,
  CoordinatorEnrolmentsPage,
  CoordinatorOfferingsPage,
  CoordinatorReportsPage,
  CoordinatorWaitlistsPage,
  CourseDetailPage,
  CoursesPage,
  HomePage,
  LoginPage,
  MyReservationsPage,
  NotFoundPage,
  NotificationsPage,
  ProfilePage,
  RegisterPage,
  ReservationDetailPage,
  StudentDashboardPage,
  UnauthorizedPage,
} from './pages';

export default function App() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />

              <Route element={<PublicOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
              </Route>
            </Route>

            <Route element={<AdaptiveCourseLayout />}>
              <Route path="/courses" element={<CoursesPage />} />
              <Route path="/courses/:id" element={<CourseDetailPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['student', 'coordinator', 'admin']} />}>
              <Route element={<PortalLayout />}>
                <Route path="/profile" element={<ProfilePage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['student']} />}>
              <Route element={<PortalLayout />}>
                <Route path="/student/dashboard" element={<StudentDashboardPage />} />
                <Route path="/student/courses" element={<CoursesPage />} />
                <Route path="/student/courses/:id" element={<CourseDetailPage />} />
                <Route path="/student/reservations" element={<MyReservationsPage />} />
                <Route path="/student/reservations/:id" element={<ReservationDetailPage />} />
                <Route path="/student/notifications" element={<NotificationsPage />} />
                <Route path="/student/profile" element={<ProfilePage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['coordinator']} />}>
              <Route element={<PortalLayout />}>
                <Route path="/coordinator/dashboard" element={<CoordinatorDashboardPage />} />
                <Route path="/coordinator/courses" element={<CoordinatorCoursesPage />} />
                <Route path="/coordinator/offerings" element={<CoordinatorOfferingsPage />} />
                <Route path="/coordinator/enrolments" element={<CoordinatorEnrolmentsPage />} />
                <Route path="/coordinator/waitlists" element={<CoordinatorWaitlistsPage />} />
                <Route path="/coordinator/reports" element={<CoordinatorReportsPage />} />
                <Route path="/coordinator/profile" element={<ProfilePage />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
              <Route element={<PortalLayout />}>
                <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                <Route path="/admin/users" element={<AdminUsersPage />} />
                <Route path="/admin/categories" element={<AdminCategoriesPage />} />
                <Route path="/admin/courses" element={<AdminCoursesPage />} />
                <Route path="/admin/reservations" element={<AdminReservationsPage />} />
                <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
                <Route path="/admin/reports" element={<AdminReportsPage />} />
                <Route path="/admin/profile" element={<ProfilePage />} />
              </Route>
            </Route>

            <Route element={<PublicLayout />}>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </NotificationProvider>
    </AuthProvider>
  );
}

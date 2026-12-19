import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertBanner,
  ConfirmModal,
  EmptyState,
  FormInput,
  LoadingSpinner,
  PaginationBar,
  StatusBadge,
} from '../../components';
import { useAuth } from '../../hooks/useAuth';
import {
  createStaffAccount,
  fetchAdminUserDetail,
  fetchAdminUsers,
  updateUserRole,
  updateUserStatus,
} from '../../services/adminService';
import { formatDateTime, getRoleLabel } from '../../utils/formatters';
import { extractApiError, isValidEmail, validatePassword } from '../../utils/validators';

export default function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState(searchParams.get('role') || '');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(1);

  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, per_page: 12, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [detailUser, setDetailUser] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [staffForm, setStaffForm] = useState({
    role: 'coordinator',
    full_name: '',
    email: '',
    password: '',
    department: '',
    designation: 'Course Coordinator',
    employee_id: '',
  });
  const [staffErrors, setStaffErrors] = useState({});
  const [staffApiError, setStaffApiError] = useState('');
  const [creatingStaff, setCreatingStaff] = useState(false);

  const [statusTarget, setStatusTarget] = useState(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  const [roleTarget, setRoleTarget] = useState(null);
  const [nextRole, setNextRole] = useState('coordinator');
  const [roleDepartment, setRoleDepartment] = useState('General Studies');
  const [roleApiError, setRoleApiError] = useState('');
  const [updatingRole, setUpdatingRole] = useState(false);

  const requestSeqRef = useRef(0);

  useEffect(() => {
    const paramRole = searchParams.get('role') || '';
    setRoleFilter(paramRole);
  }, [searchParams]);

  const loadUsers = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = { page, per_page: 12 };
      if (search.trim()) params.search = search.trim();
      if (roleFilter) params.role = roleFilter;
      if (activeFilter !== '') params.is_active = activeFilter;

      const data = await fetchAdminUsers(params);
      if (seq !== requestSeqRef.current) return;
      setUsers(data.items);
      setMeta(data.meta);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load users.').message);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [page, search, roleFilter, activeFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleViewUser = async (userId) => {
    setDetailLoading(true);
    setDetailUser({ id: userId });
    try {
      const data = await fetchAdminUserDetail(userId);
      setDetailUser(data);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to load user details.').message);
      setDetailUser(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCreateStaff = async (event) => {
    event.preventDefault();
    const errs = {};
    if (staffForm.full_name.trim().length < 2) errs.full_name = 'Full name is required.';
    if (!isValidEmail(staffForm.email)) errs.email = 'Valid email is required.';
    const pwErr = validatePassword(staffForm.password);
    if (pwErr) errs.password = pwErr;
    if (staffForm.role === 'coordinator' && staffForm.department.trim().length < 2) {
      errs.department = 'Department is required for coordinators.';
    }
    if (Object.keys(errs).length > 0) {
      setStaffErrors(errs);
      return;
    }

    setCreatingStaff(true);
    setStaffApiError('');
    try {
      const payload = {
        role: staffForm.role,
        full_name: staffForm.full_name.trim(),
        email: staffForm.email.trim().toLowerCase(),
        password: staffForm.password,
      };
      if (staffForm.role === 'coordinator') {
        payload.department = staffForm.department.trim();
        payload.designation = staffForm.designation.trim() || 'Course Coordinator';
        if (staffForm.employee_id.trim()) payload.employee_id = staffForm.employee_id.trim();
      }
      const res = await createStaffAccount(payload);
      setSuccessMsg(`Created ${res.user.role} account for ${res.user.full_name} (${res.user.email}).`);
      setCreateOpen(false);
      setStaffForm({
        role: 'coordinator',
        full_name: '',
        email: '',
        password: '',
        department: '',
        designation: 'Course Coordinator',
        employee_id: '',
      });
      await loadUsers();
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to create staff account.');
      setStaffApiError(parsed.message);
      setStaffErrors(parsed.fieldErrors);
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (!statusTarget) return;
    setTogglingStatus(true);
    setErrorMsg('');
    try {
      const res = await updateUserStatus(statusTarget.id, !statusTarget.is_active);
      setSuccessMsg(
        `${res.user.full_name} is now ${res.user.is_active ? 'Active' : 'Inactive'}.`
      );
      setStatusTarget(null);
      await loadUsers();
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to update account status.').message);
      setStatusTarget(null);
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleRoleSubmit = async (event) => {
    event.preventDefault();
    if (!roleTarget) return;
    setUpdatingRole(true);
    setRoleApiError('');
    try {
      const res = await updateUserRole(roleTarget.id, {
        role: nextRole,
        department: roleDepartment.trim() || 'General Studies',
      });
      setSuccessMsg(`Updated role for ${res.user.full_name} to ${getRoleLabel(res.user.role)}.`);
      setRoleTarget(null);
      await loadUsers();
    } catch (err) {
      setRoleApiError(extractApiError(err, 'Unable to update user role.').message);
    } finally {
      setUpdatingRole(false);
    }
  };

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">User &amp; Role Management</h1>
          <p className="text-muted mb-0">
            Search users, activate or deactivate accounts, manage staff roles, and provision Coordinator/Admin accounts.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-brand align-self-start"
          onClick={() => {
            setStaffErrors({});
            setStaffApiError('');
            setCreateOpen(true);
          }}
        >
          <i className="bi bi-person-plus me-2" />
          New Staff Account
        </button>
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      {/* Filters */}
      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-end">
          <div className="col-md-5">
            <label htmlFor="userSearch" className="form-label small fw-semibold">
              Search Name, Email, or ID
            </label>
            <input
              id="userSearch"
              type="search"
              className="form-control"
              placeholder="e.g. Aarav, STU-2026, EMP-101"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="col-md-3">
            <label htmlFor="userRoleFilter" className="form-label small fw-semibold">
              Role
            </label>
            <select
              id="userRoleFilter"
              className="form-select"
              value={roleFilter}
              onChange={(e) => {
                const val = e.target.value;
                setRoleFilter(val);
                setPage(1);
                setSearchParams(val ? { role: val } : {});
              }}
            >
              <option value="">All Roles</option>
              <option value="student">Student</option>
              <option value="coordinator">Coordinator</option>
              <option value="admin">Administrator</option>
            </select>
          </div>
          <div className="col-md-2">
            <label htmlFor="userActiveFilter" className="form-label small fw-semibold">
              Status
            </label>
            <select
              id="userActiveFilter"
              className="form-select"
              value={activeFilter}
              onChange={(e) => {
                setActiveFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          </div>
          <div className="col-md-2 d-grid">
            <button
              type="button"
              className="btn btn-brand-outline"
              onClick={() => {
                setSearch('');
                setRoleFilter('');
                setActiveFilter('');
                setPage(1);
                setSearchParams({});
              }}
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading user directory..." />
      ) : users.length === 0 ? (
        <EmptyState
          icon="bi-people"
          title="No Users Found"
          description="No user accounts matched your search or filter criteria."
        />
      ) : (
        <>
          <div className="surface-card overflow-hidden">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th className="ps-4">User</th>
                    <th>Role</th>
                    <th>Identifier / Profile</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th className="text-end pe-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    const canChangeRole = !isSelf && u.role !== 'student';
                    return (
                      <tr key={u.id}>
                        <td className="ps-4">
                          <div className="fw-bold" style={{ color: 'var(--ink-heading)' }}>
                            {u.full_name} {isSelf && <span className="small text-muted">(You)</span>}
                          </div>
                          <div className="small text-muted">{u.email}</div>
                        </td>
                        <td>
                          <span className="badge rounded-pill badge-soft-purple">
                            {getRoleLabel(u.role)}
                          </span>
                        </td>
                        <td className="small">
                          {u.role === 'student' && u.student
                            ? `${u.student.student_number} · ${u.student.programme} (Sem ${u.student.semester})`
                            : u.role === 'coordinator' && u.coordinator
                            ? `${u.coordinator.employee_id} · ${u.coordinator.department}`
                            : 'System Administrator'}
                        </td>
                        <td>
                          <StatusBadge status={u.is_active ? 'Active' : 'Inactive'} />
                        </td>
                        <td className="small text-muted">{formatDateTime(u.created_at)}</td>
                        <td className="text-end pe-4">
                          <div className="d-inline-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-sm btn-brand-outline"
                              onClick={() => handleViewUser(u.id)}
                            >
                              Details
                            </button>
                            {canChangeRole && (
                              <button
                                type="button"
                                className="btn btn-sm btn-brand-outline"
                                onClick={() => {
                                  setRoleTarget(u);
                                  setNextRole(u.role === 'coordinator' ? 'admin' : 'coordinator');
                                  setRoleDepartment(u.coordinator?.department || 'General Studies');
                                  setRoleApiError('');
                                }}
                              >
                                Role
                              </button>
                            )}
                            {!isSelf && (
                              <button
                                type="button"
                                className={`btn btn-sm ${
                                  u.is_active ? 'btn-outline-danger' : 'btn-outline-success'
                                }`}
                                onClick={() => setStatusTarget(u)}
                              >
                                {u.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <PaginationBar
            page={meta.page}
            totalPages={meta.total_pages}
            total={meta.total}
            onPageChange={setPage}
          />
        </>
      )}

      {/* User Details Modal */}
      {detailUser && (
        <>
          <div
            className="modal-backdrop fade show"
            style={{ backgroundColor: 'rgba(33, 11, 58, 0.45)' }}
            onClick={() => setDetailUser(null)}
          />
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 rounded-4 shadow-lg">
                <div className="modal-header border-bottom">
                  <h2 className="modal-title h5 fw-bold mb-0">
                    {detailUser.full_name || 'User Details'}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    onClick={() => setDetailUser(null)}
                  />
                </div>
                <div className="modal-body p-4 small">
                  {detailLoading ? (
                    <LoadingSpinner label="Loading user profile..." />
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Email</span>
                        <span className="fw-semibold">{detailUser.email}</span>
                      </div>
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Role</span>
                        <span className="fw-semibold">{getRoleLabel(detailUser.role)}</span>
                      </div>
                      <div className="d-flex justify-content-between">
                        <span className="text-muted">Account Status</span>
                        <StatusBadge status={detailUser.is_active ? 'Active' : 'Inactive'} />
                      </div>
                      {detailUser.student && (
                        <>
                          <div className="d-flex justify-content-between">
                            <span className="text-muted">Student ID</span>
                            <span>{detailUser.student.student_number}</span>
                          </div>
                          <div className="d-flex justify-content-between">
                            <span className="text-muted">Programme &amp; Semester</span>
                            <span>
                              {detailUser.student.programme} · Sem {detailUser.student.semester}
                            </span>
                          </div>
                          <div className="d-flex justify-content-between">
                            <span className="text-muted">Reservations (Confirmed)</span>
                            <span>
                              {detailUser.reservation_count ?? 0} ({detailUser.confirmed_count ?? 0} confirmed)
                            </span>
                          </div>
                        </>
                      )}
                      {detailUser.coordinator && (
                        <>
                          <div className="d-flex justify-content-between">
                            <span className="text-muted">Employee ID</span>
                            <span>{detailUser.coordinator.employee_id}</span>
                          </div>
                          <div className="d-flex justify-content-between">
                            <span className="text-muted">Department</span>
                            <span>{detailUser.coordinator.department}</span>
                          </div>
                          <div className="d-flex justify-content-between">
                            <span className="text-muted">Assigned Offerings</span>
                            <span>{detailUser.assigned_offerings_count ?? 0}</span>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
                <div className="modal-footer border-top">
                  <button
                    type="button"
                    className="btn btn-brand-outline"
                    onClick={() => setDetailUser(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Create Staff Account Modal */}
      {createOpen && (
        <>
          <div
            className="modal-backdrop fade show"
            style={{ backgroundColor: 'rgba(33, 11, 58, 0.45)' }}
            onClick={creatingStaff ? undefined : () => setCreateOpen(false)}
          />
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 rounded-4 shadow-lg">
                <div className="modal-header border-bottom">
                  <h2 className="modal-title h5 fw-bold mb-0">Create Staff Account</h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    disabled={creatingStaff}
                    onClick={() => setCreateOpen(false)}
                  />
                </div>
                <form onSubmit={handleCreateStaff} noValidate>
                  <div className="modal-body p-4">
                    <AlertBanner
                      variant="danger"
                      message={staffApiError}
                      onClose={() => setStaffApiError('')}
                    />
                    <div className="mb-3">
                      <label htmlFor="staffRoleSelect" className="form-label fw-medium text-dark">
                        Account Role <span className="text-danger">*</span>
                      </label>
                      <select
                        id="staffRoleSelect"
                        className="form-select"
                        value={staffForm.role}
                        onChange={(e) =>
                          setStaffForm((prev) => ({ ...prev, role: e.target.value }))
                        }
                      >
                        <option value="coordinator">Course Coordinator</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </div>
                    <FormInput
                      name="staff_full_name"
                      label="Full Name"
                      value={staffForm.full_name}
                      onChange={(e) =>
                        setStaffForm((prev) => ({ ...prev, full_name: e.target.value }))
                      }
                      error={staffErrors.full_name}
                      required
                    />
                    <FormInput
                      name="staff_email"
                      label="Email Address"
                      type="email"
                      value={staffForm.email}
                      onChange={(e) =>
                        setStaffForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      error={staffErrors.email}
                      required
                    />
                    <FormInput
                      name="staff_password"
                      label="Initial Password"
                      type="password"
                      value={staffForm.password}
                      onChange={(e) =>
                        setStaffForm((prev) => ({ ...prev, password: e.target.value }))
                      }
                      error={staffErrors.password}
                      helpText="Min 8 chars with uppercase, lowercase, and digit."
                      required
                    />
                    {staffForm.role === 'coordinator' && (
                      <>
                        <FormInput
                          name="staff_department"
                          label="Department"
                          value={staffForm.department}
                          onChange={(e) =>
                            setStaffForm((prev) => ({ ...prev, department: e.target.value }))
                          }
                          error={staffErrors.department}
                          required
                        />
                        <FormInput
                          name="staff_designation"
                          label="Designation"
                          value={staffForm.designation}
                          onChange={(e) =>
                            setStaffForm((prev) => ({ ...prev, designation: e.target.value }))
                          }
                        />
                      </>
                    )}
                  </div>
                  <div className="modal-footer border-top">
                    <button
                      type="button"
                      className="btn btn-brand-outline"
                      disabled={creatingStaff}
                      onClick={() => setCreateOpen(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-brand" disabled={creatingStaff}>
                      {creatingStaff ? 'Creating...' : 'Create Staff Account'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Role Update Modal */}
      {roleTarget && (
        <>
          <div
            className="modal-backdrop fade show"
            style={{ backgroundColor: 'rgba(33, 11, 58, 0.45)' }}
            onClick={updatingRole ? undefined : () => setRoleTarget(null)}
          />
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 rounded-4 shadow-lg">
                <div className="modal-header border-bottom">
                  <h2 className="modal-title h5 fw-bold mb-0">
                    Manage Role — {roleTarget.full_name}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    disabled={updatingRole}
                    onClick={() => setRoleTarget(null)}
                  />
                </div>
                <form onSubmit={handleRoleSubmit}>
                  <div className="modal-body p-4">
                    <AlertBanner
                      variant="danger"
                      message={roleApiError}
                      onClose={() => setRoleApiError('')}
                    />
                    <div className="mb-3">
                      <label htmlFor="nextRoleSelect" className="form-label fw-medium text-dark">
                        New Staff Role
                      </label>
                      <select
                        id="nextRoleSelect"
                        className="form-select"
                        value={nextRole}
                        onChange={(e) => setNextRole(e.target.value)}
                      >
                        <option value="coordinator">Course Coordinator</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </div>
                    {nextRole === 'coordinator' && !roleTarget.coordinator && (
                      <FormInput
                        name="role_department"
                        label="Coordinator Department"
                        value={roleDepartment}
                        onChange={(e) => setRoleDepartment(e.target.value)}
                      />
                    )}
                  </div>
                  <div className="modal-footer border-top">
                    <button
                      type="button"
                      className="btn btn-brand-outline"
                      disabled={updatingRole}
                      onClick={() => setRoleTarget(null)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-brand" disabled={updatingRole}>
                      {updatingRole ? 'Updating...' : 'Save Role'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(statusTarget)}
        title={statusTarget?.is_active ? 'Deactivate User Account' : 'Activate User Account'}
        message={
          statusTarget
            ? `${statusTarget.is_active ? 'Deactivate' : 'Activate'} ${statusTarget.full_name} (${
                statusTarget.email
              })? Deactivated accounts cannot log in or use existing JWT tokens.`
            : ''
        }
        confirmLabel={statusTarget?.is_active ? 'Deactivate Account' : 'Activate Account'}
        confirmVariant={statusTarget?.is_active ? 'danger' : 'success'}
        cancelLabel="Cancel"
        loading={togglingStatus}
        onConfirm={handleConfirmStatusToggle}
        onClose={() => setStatusTarget(null)}
      />
    </div>
  );
}

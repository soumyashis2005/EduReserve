import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertBanner,
  ConfirmModal,
  EmptyState,
  FormInput,
  LoadingSpinner,
} from '../../components';
import {
  createCategory,
  deleteCategory,
  fetchAdminCategories,
  updateCategory,
} from '../../services/adminService';
import { extractApiError } from '../../utils/validators';

export default function AdminCategoriesPage() {
  const [search, setSearch] = useState('');
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [form, setForm] = useState({ name: '', slug: '', description: '' });
  const [formErrors, setFormErrors] = useState({});
  const [modalApiError, setModalApiError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const seqRef = useRef(0);

  const loadCategories = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setErrorMsg('');
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      const items = await fetchAdminCategories(params);
      if (seq !== seqRef.current) return;
      setCategories(items);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setErrorMsg(extractApiError(err, 'Unable to load categories.').message);
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
      }
    }
  }, [search]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const openCreateModal = () => {
    setEditingCat(null);
    setForm({ name: '', slug: '', description: '' });
    setFormErrors({});
    setModalApiError('');
    setModalOpen(true);
  };

  const openEditModal = (cat) => {
    setEditingCat(cat);
    setForm({
      name: cat.name || '',
      slug: cat.slug || '',
      description: cat.description || '',
    });
    setFormErrors({});
    setModalApiError('');
    setModalOpen(true);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Category name must be at least 2 characters.';
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSaving(true);
    setModalApiError('');
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || undefined,
        description: form.description.trim(),
      };
      if (editingCat) {
        const res = await updateCategory(editingCat.id, payload);
        setSuccessMsg(`Updated category "${res.category.name}".`);
      } else {
        const res = await createCategory(payload);
        setSuccessMsg(`Created category "${res.category.name}".`);
      }
      setModalOpen(false);
      await loadCategories();
    } catch (err) {
      const parsed = extractApiError(err, 'Unable to save category.');
      setModalApiError(parsed.message);
      setFormErrors(parsed.fieldErrors);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg('');
    try {
      await deleteCategory(deleteTarget.id);
      setSuccessMsg(`Deleted category "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadCategories();
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Unable to delete category.').message);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <div className="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3 mb-4">
        <div>
          <h1 className="h3 fw-bold mb-1">Manage Categories</h1>
          <p className="text-muted mb-0">
            Organize academic course subjects. Categories with assigned courses cannot be deleted.
          </p>
        </div>
        <button type="button" className="btn btn-brand align-self-start" onClick={openCreateModal}>
          <i className="bi bi-plus-lg me-2" />
          New Category
        </button>
      </div>

      <AlertBanner variant="success" message={successMsg} onClose={() => setSuccessMsg('')} />
      <AlertBanner variant="danger" message={errorMsg} onClose={() => setErrorMsg('')} />

      <div className="surface-card p-3 p-md-4 mb-4">
        <div className="row g-3 align-items-center">
          <div className="col-md-6">
            <input
              id="catSearch"
              type="search"
              className="form-control"
              placeholder="Search categories by name, slug, or description..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="col-md-6 text-md-end small text-muted">
            {categories.length} category(ies) found
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading categories..." />
      ) : categories.length === 0 ? (
        <EmptyState
          icon="bi-tags"
          title="No Categories Found"
          description="Create a course category or clear your search filter."
          actionLabel="New Category"
          onAction={openCreateModal}
        />
      ) : (
        <div className="surface-card overflow-hidden">
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th className="ps-4">Category Name</th>
                  <th>Slug</th>
                  <th>Description</th>
                  <th className="text-end">Courses</th>
                  <th className="text-end pe-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.id}>
                    <td className="ps-4 fw-bold" style={{ color: 'var(--ink-heading)' }}>
                      {cat.name}
                    </td>
                    <td className="small text-muted">{cat.slug}</td>
                    <td className="small">{cat.description || '—'}</td>
                    <td className="text-end">
                      <span className="badge rounded-pill badge-soft-purple">
                        {cat.course_count ?? 0}
                      </span>
                    </td>
                    <td className="text-end pe-4">
                      <div className="d-inline-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-brand-outline"
                          onClick={() => openEditModal(cat)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => setDeleteTarget(cat)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalOpen && (
        <>
          <div
            className="modal-backdrop fade show"
            style={{ backgroundColor: 'rgba(33, 11, 58, 0.45)' }}
            onClick={saving ? undefined : () => setModalOpen(false)}
          />
          <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content border-0 rounded-4 shadow-lg">
                <div className="modal-header border-bottom">
                  <h2 className="modal-title h5 fw-bold mb-0">
                    {editingCat ? `Edit Category — ${editingCat.name}` : 'Create Category'}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label="Close"
                    disabled={saving}
                    onClick={() => setModalOpen(false)}
                  />
                </div>
                <form onSubmit={handleSubmit} noValidate>
                  <div className="modal-body p-4">
                    <AlertBanner
                      variant="danger"
                      message={modalApiError}
                      onClose={() => setModalApiError('')}
                    />
                    <FormInput
                      name="cat_name"
                      label="Category Name"
                      value={form.name}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, name: e.target.value }));
                        setFormErrors((prev) => ({ ...prev, name: '' }));
                      }}
                      error={formErrors.name}
                      required
                    />
                    <FormInput
                      name="cat_slug"
                      label="Slug (Optional)"
                      value={form.slug}
                      onChange={(e) => setForm((prev) => ({ ...prev, slug: e.target.value }))}
                      error={formErrors.slug}
                      helpText="Auto-generated from name if left blank."
                    />
                    <div>
                      <label htmlFor="catDesc" className="form-label fw-medium text-dark">
                        Description
                      </label>
                      <textarea
                        id="catDesc"
                        className="form-control"
                        rows="3"
                        value={form.description}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, description: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                  <div className="modal-footer border-top">
                    <button
                      type="button"
                      className="btn btn-brand-outline"
                      disabled={saving}
                      onClick={() => setModalOpen(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-brand" disabled={saving}>
                      {saving ? 'Saving...' : editingCat ? 'Save Category' : 'Create Category'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Category"
        message={
          deleteTarget
            ? `Delete category "${deleteTarget.name}"? Categories with linked courses are protected by database integrity.`
            : ''
        }
        confirmLabel="Yes, Delete Category"
        cancelLabel="Cancel"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

/**
 * ACROCARE — Admin User Management
 */
import React, { useEffect, useState } from 'react';
import { adminApi } from '../../services/api';
import { Button, Spinner, EmptyState, Alert, Badge, Avatar, Modal, FormField } from '../../components/UI';
import { formatDate, roleLabel } from '../../utils/format';

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [editModal, setEditModal] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    adminApi.users()
      .then(({ data }) => setUsers(data.users || []))
      .catch(() => setError('Failed to load users'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleToggle = async (u) => {
    const action = u.is_active ? 'Deactivate' : 'Reactivate';
    if (!window.confirm(`${action} this user account?`)) return;
    try {
      await adminApi.toggleUser(u.id);
      setSuccess(`User ${action.toLowerCase()}d successfully`);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update user');
    }
  };

  const handleSaveEdit = async () => {
    setSaving(true);
    try {
      await adminApi.updateUser(editModal.id, { is_active: editModal.is_active, role: editModal.role });
      setSuccess('User updated');
      setEditModal(null);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="page-container"><Spinner size="lg" /></div>;

  const filtered = users.filter((u) => {
    const matchSearch = [u.name, u.email].join(' ').toLowerCase().includes(search.toLowerCase());
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-desc">{users.length} total accounts</p>
        </div>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />
      <Alert type="success" message={success} onClose={() => setSuccess('')} />

      <div className="filter-row">
        <input id="user-search" className="input" placeholder="Search by name or email…" value={search}
          onChange={(e) => setSearch(e.target.value)} aria-label="Search users" style={{ maxWidth: '320px' }} />
        <select id="role-filter" className="input" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} style={{ width: 'auto' }}>
          <option value="all">All Roles</option>
          <option value="student">Students</option>
          <option value="counsellor">Counsellors</option>
          <option value="admin">Admins</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="👥" title="No users found" description="Try adjusting your search." />
      ) : (
        <div className="slot-table-wrap">
          <table className="data-table" aria-label="User accounts">
            <thead>
              <tr><th>User</th><th>Email</th><th>Role</th><th>Joined</th><th>Status</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Avatar name={u.name} size="sm" />
                      {u.name}
                    </div>
                  </td>
                  <td>{u.email}</td>
                  <td><Badge label={roleLabel(u.role)} color="var(--color-primary)" /></td>
                  <td>{formatDate(u.created_at)}</td>
                  <td>
                    <span className={`inline-badge ${u.is_active ? 'badge-free' : 'badge-booked'}`}>
                      {u.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Button id={`edit-user-${u.id}`} variant="ghost" size="sm"
                        onClick={() => setEditModal({ ...u })}>Edit</Button>
                      {u.role !== 'admin' && (
                        <Button id={`toggle-user-${u.id}`} variant={u.is_active ? 'danger' : 'secondary'} size="sm"
                          onClick={() => handleToggle(u)}>{u.is_active ? 'Deactivate' : 'Reactivate'}</Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit modal */}
      <Modal open={!!editModal} onClose={() => setEditModal(null)} title="Edit User">
        {editModal && (
          <div>
            <p><strong>{editModal.name}</strong> — {editModal.email}</p>
            <FormField label="Role" required>
              <select id="edit-role" className="input" value={editModal.role}
                onChange={(e) => setEditModal((m) => ({ ...m, role: e.target.value }))}>
                <option value="student">Student</option>
                <option value="counsellor">Counsellor</option>
                <option value="admin">Admin</option>
              </select>
            </FormField>
            <FormField label="Status">
              <label className="form-label checkbox-label">
                <input type="checkbox" id="edit-active" checked={editModal.is_active}
                  onChange={(e) => setEditModal((m) => ({ ...m, is_active: e.target.checked }))}
                  style={{ marginRight: '0.5rem' }} />
                Active account
              </label>
            </FormField>
            <div className="modal-actions">
              <Button id="save-user-btn" variant="primary" loading={saving} onClick={handleSaveEdit}>Save Changes</Button>
              <Button variant="ghost" onClick={() => setEditModal(null)} id="cancel-edit-btn">Cancel</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

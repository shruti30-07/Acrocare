/**
 * ACROCARE — Admin Counsellor Management
 */
import React, { useEffect, useState } from 'react';
import { adminApi } from '../../services/api';
import { Card, Button, Spinner, EmptyState, Alert, Avatar, Modal, FormField, Input } from '../../components/UI';

export default function AdminCounsellors() {
  const [counsellors, setCounsellors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editModal, setEditModal] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () => {
    adminApi.counsellors()
      .then(({ data }) => setCounsellors(data.counsellors || []))
      .catch(() => setError('Failed to load counsellors'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await adminApi.updateCounsellor(editModal.id, {
        buffer_minutes: parseInt(editModal.buffer_minutes),
        max_appointments_per_day: parseInt(editModal.max_appointments_per_day),
        specialization: editModal.specialization,
        bio: editModal.bio,
      });
      setSuccess('Counsellor updated');
      setEditModal(null);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="page-container"><Spinner size="lg" /></div>;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Counsellor Management</h1>
          <p className="page-desc">Configure counsellor profiles, buffer times, and limits</p>
        </div>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />
      <Alert type="success" message={success} onClose={() => setSuccess('')} />

      {counsellors.length === 0 ? (
        <EmptyState icon="🎓" title="No counsellors" description="No counsellor accounts exist yet." />
      ) : (
        <div className="counsellor-grid">
          {counsellors.map((c) => (
            <Card key={c.id} className="counsellor-card">
              <div className="counsellor-top">
                <Avatar name={c.name} size="lg" />
                <div>
                  <h3 className="counsellor-name">{c.name}</h3>
                  <p className="counsellor-spec">{c.specialization}</p>
                  <p className="counsellor-dept">{c.department}</p>
                </div>
              </div>
              <div className="counsellor-meta">
                <span className="meta-chip">⚙️ {c.buffer_minutes} min buffer</span>
                <span className="meta-chip">📅 {c.max_appointments_per_day} slots/day</span>
                <span className="meta-chip">📊 {c.total_sessions || 0} sessions</span>
              </div>
              {c.avg_overrun_minutes > 0 && (
                <div className="overrun-warning" style={{ marginTop: '0.5rem' }}>
                  ⚠ Avg overrun: {Math.round(c.avg_overrun_minutes)} min
                </div>
              )}
              <Button
                id={`edit-counsellor-${c.id}`}
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => setEditModal({ ...c })}
              >
                Edit Configuration
              </Button>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!editModal} onClose={() => setEditModal(null)} title="Edit Counsellor" size="lg">
        {editModal && (
          <div>
            <p className="modal-subtitle">{editModal.name} — {editModal.email}</p>
            <FormField label="Specialization">
              <Input id="edit-spec" value={editModal.specialization}
                onChange={(e) => setEditModal((m) => ({ ...m, specialization: e.target.value }))} />
            </FormField>
            <FormField label="Buffer Time (minutes)">
              <Input id="edit-buffer" type="number" min="0" max="60"
                value={editModal.buffer_minutes}
                onChange={(e) => setEditModal((m) => ({ ...m, buffer_minutes: e.target.value }))} />
            </FormField>
            <FormField label="Max Appointments per Day">
              <Input id="edit-max" type="number" min="1" max="20"
                value={editModal.max_appointments_per_day}
                onChange={(e) => setEditModal((m) => ({ ...m, max_appointments_per_day: e.target.value }))} />
            </FormField>
            <FormField label="Bio">
              <textarea id="edit-bio" className="input textarea" rows={3} value={editModal.bio || ''}
                onChange={(e) => setEditModal((m) => ({ ...m, bio: e.target.value }))} />
            </FormField>
            <div className="modal-actions">
              <Button id="save-counsellor-btn" variant="primary" loading={saving} onClick={handleSave}>Save Changes</Button>
              <Button variant="ghost" onClick={() => setEditModal(null)} id="cancel-counsellor-btn">Cancel</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

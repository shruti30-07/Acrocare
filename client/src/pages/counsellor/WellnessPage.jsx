/**
 * ACROCARE — Wellness Records (Counsellor)
 * Private session notes — isolated, not visible to admin.
 */
import React, { useEffect, useState } from 'react';
import { wellnessApi, appointmentsApi } from '../../services/api';
import { Card, Button, Spinner, EmptyState, Alert, Modal, Textarea, FormField } from '../../components/UI';
import { formatDateTime } from '../../utils/format';

export default function WellnessPage() {
  const [appointments, setAppointments] = useState([]);
  const [records, setRecords] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [modal, setModal] = useState(null); // { apptId, existing, notes, mood, followUpRequired, followUpDate }
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [apptRes, wellnessRes] = await Promise.all([
        appointmentsApi.list(),
        wellnessApi.listMine().catch(() => ({ data: { records: [] } })),
      ]);
      const completed = (apptRes.data.appointments || []).filter((a) => a.status === 'COMPLETED');
      setAppointments(completed);

      // Pre-populate records map from DB so saved records survive navigation
      const savedMap = {};
      (wellnessRes.data.records || []).forEach((r) => {
        savedMap[r.appointment_id] = true;
      });
      setRecords(savedMap);
    } catch {
      setError('Failed to load appointments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openModal = async (appt) => {
    try {
      const { data } = await wellnessApi.get(appt.id);
      const rec = data.record;
      setModal({
        apptId: appt.id,
        apptLabel: `${appt.student_name} — ${formatDateTime(appt.scheduled_start)}`,
        existing: !!rec,
        notes: rec?.session_notes || '',
        mood_at_session: rec?.mood_at_session || '',
        follow_up_required: rec?.follow_up_needed || false,
        follow_up_date: rec?.follow_up_date?.split('T')[0] || '',
      });
    } catch {
      // No record yet — open blank
      setModal({
        apptId: appt.id,
        apptLabel: `${appt.student_name} — ${formatDateTime(appt.scheduled_start)}`,
        existing: false,
        notes: '',
        mood_at_session: '',
        follow_up_required: false,
        follow_up_date: '',
      });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        appointment_id: modal.apptId,
        session_notes: modal.notes,
        mood_at_session: modal.mood_at_session,
        follow_up_needed: modal.follow_up_required,
        follow_up_date: modal.follow_up_date || null,
      };
      if (modal.existing) {
        await wellnessApi.update(modal.apptId, payload);
      } else {
        await wellnessApi.create(payload);
      }
      setSuccess('Wellness record saved');
      setRecords((r) => ({ ...r, [modal.apptId]: true }));
      setModal(null);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save record');
    } finally {
      setSaving(false);
    }
  };

  const setField = (k) => (e) => setModal((m) => ({ ...m, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  if (loading) return <div className="page-container"><Spinner size="lg" /></div>;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Wellness Records</h1>
          <p className="page-desc">
            Private session notes — <strong>not accessible to administrators</strong>
          </p>
        </div>
      </div>

      <div className="privacy-notice">
        🛡 <strong>Privacy Protected:</strong> These records are stored in an isolated system. No administrator, including system admins, can view the content of these notes.
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />
      <Alert type="success" message={success} onClose={() => setSuccess('')} />

      {appointments.length === 0 ? (
        <EmptyState icon="💚" title="No completed sessions" description="Wellness records are created after a session is completed." />
      ) : (
        <div className="appointment-list">
          {appointments.map((a) => (
            <Card key={a.id} className="appointment-card">
              <div className="appt-row">
                <div className="appt-info">
                  <p className="appt-counsellor">{a.student_name}</p>
                  <p className="appt-spec">{a.enrollment_no} · {a.department}</p>
                  <p className="appt-time">{formatDateTime(a.scheduled_start)}</p>
                </div>
                <div className="appt-right">
                  <span className={`inline-badge ${records[a.id] ? 'badge-booked' : 'badge-free'}`}>
                    {records[a.id] ? '✓ Record Saved' : 'No Record'}
                  </span>
                  <Button
                    id={`wellness-${a.id}`}
                    variant={records[a.id] ? 'outline' : 'primary'}
                    size="sm"
                    onClick={() => openModal(a)}
                  >
                    {records[a.id] ? 'Edit Record' : 'Add Record'}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Wellness Modal */}
      <Modal open={!!modal} onClose={() => setModal(null)} title="Wellness Record" size="lg">
        {modal && (
          <div>
            <p className="modal-subtitle">{modal.apptLabel}</p>
            <FormField label="Session Notes" required>
              <Textarea
                id="wellness-notes"
                value={modal.notes}
                onChange={setField('notes')}
                placeholder="Session observations, concerns, recommendations…"
                rows={6}
              />
            </FormField>
            <FormField label="Student's Mood at Session">
              <select id="wellness-mood" className="input" value={modal.mood_at_session} onChange={setField('mood_at_session')}>
                <option value="">Select…</option>
                {['Calm', 'Anxious', 'Distressed', 'Positive', 'Neutral', 'Withdrawn'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </FormField>
            <div className="form-field">
              <label className="form-label checkbox-label">
                <input
                  id="wellness-followup"
                  type="checkbox"
                  checked={modal.follow_up_required}
                  onChange={setField('follow_up_required')}
                  style={{ marginRight: '0.5rem' }}
                />
                Follow-up required
              </label>
            </div>
            {modal.follow_up_required && (
              <FormField label="Follow-up Date">
                <input
                  id="wellness-followup-date"
                  type="date"
                  className="input"
                  value={modal.follow_up_date}
                  onChange={setField('follow_up_date')}
                />
              </FormField>
            )}
            <div className="modal-actions">
              <Button id="save-wellness-btn" variant="primary" loading={saving} onClick={handleSave}>
                Save Record
              </Button>
              <Button variant="ghost" onClick={() => setModal(null)} id="cancel-wellness-btn">Cancel</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

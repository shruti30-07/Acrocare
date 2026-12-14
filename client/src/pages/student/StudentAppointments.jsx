/**
 * ACROCARE — Student Appointments Page
 */
import React, { useEffect, useState } from 'react';
import { appointmentsApi } from '../../services/api';
import { Card, Badge, Button, Spinner, EmptyState, Alert, Modal } from '../../components/UI';
import { formatDateTime, formatTime, durationMin } from '../../utils/format';
import { Link } from 'react-router-dom';

export default function StudentAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [cancelModal, setCancelModal] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const load = () => {
    setLoading(true);
    appointmentsApi.list()
      .then(({ data }) => setAppointments(data.appointments || []))
      .catch(() => setError('Failed to load appointments'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await appointmentsApi.cancel(cancelModal.id, cancelModal.reason);
      setCancelModal(null);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Cancellation failed');
    } finally {
      setCancelling(false);
    }
  };

  const filters = ['all', 'SCHEDULED', 'IN_PROGRESS', 'OVERRUN', 'ESCALATED', 'COMPLETED', 'CANCELLED'];
  const filtered = filter === 'all' ? appointments : appointments.filter((a) => a.status === filter);

  if (loading) return <div className="page-container"><Spinner size="lg" label="Loading appointments…" /></div>;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Appointments</h1>
          <p className="page-desc">{appointments.length} total appointments</p>
        </div>
        <Link to="/student/counsellors" className="btn btn-primary" id="new-booking-btn">+ New Booking</Link>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />

      {/* Filters */}
      <div className="filter-tabs" role="tablist" aria-label="Filter appointments">
        {filters.map((f) => (
          <button
            key={f}
            id={`filter-${f}`}
            role="tab"
            aria-selected={filter === f}
            className={`filter-tab ${filter === f ? 'filter-tab-active' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'All' : f.replace('_', ' ')}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="📅" title="No appointments" description="No appointments matching this filter." />
      ) : (
        <div className="appointment-list">
          {filtered.map((a) => (
            <Card key={a.id} className="appointment-card">
              <div className="appt-row">
                <div className="appt-info">
                  <p className="appt-counsellor">{a.counsellor_name}</p>
                  <p className="appt-spec">{a.specialization}</p>
                  <p className="appt-time">
                    {formatDateTime(a.scheduled_start)} – {formatTime(a.scheduled_end)}
                    &nbsp;({durationMin(a.scheduled_start, a.scheduled_end)} min)
                  </p>
                  {a.notes && <p className="appt-notes">📝 {a.notes}</p>}
                </div>
                <div className="appt-right">
                  <Badge status={a.status} />
                  {a.status === 'SCHEDULED' && (
                    <Button
                      id={`cancel-${a.id}`}
                      variant="danger"
                      size="sm"
                      onClick={() => setCancelModal({ id: a.id, reason: '' })}
                    >
                      Cancel
                    </Button>
                  )}
                  {['OVERRUN', 'ESCALATED'].includes(a.status) && (
                    <span className="overrun-warning">⚠ Session overrunning</span>
                  )}
                  {a.status === 'COMPLETED' && a.actual_end && (
                    <span className="completed-info">
                      Duration: {durationMin(a.actual_start, a.actual_end)} min
                    </span>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Cancel modal */}
      <Modal open={!!cancelModal} onClose={() => setCancelModal(null)} title="Cancel Appointment">
        {cancelModal && (
          <div>
            <p>Are you sure you want to cancel this appointment?</p>
            <div className="form-field" style={{ marginTop: '1rem' }}>
              <label className="form-label">Reason (optional)</label>
              <textarea
                className="input textarea"
                rows={3}
                value={cancelModal.reason}
                onChange={(e) => setCancelModal((m) => ({ ...m, reason: e.target.value }))}
                placeholder="Briefly explain why you are cancelling…"
              />
            </div>
            <div className="modal-actions">
              <Button id="confirm-cancel-btn" variant="danger" loading={cancelling} onClick={handleCancel}>
                Yes, Cancel
              </Button>
              <Button variant="ghost" onClick={() => setCancelModal(null)} id="dismiss-cancel-btn">Keep Appointment</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

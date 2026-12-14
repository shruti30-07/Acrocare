/**
 * ACROCARE — Admin Appointment Management
 */
import React, { useEffect, useState } from 'react';
import { adminApi, appointmentsApi } from '../../services/api';
import { Button, Spinner, EmptyState, Alert, Badge, Modal } from '../../components/UI';
import { formatDateTime, formatTime, durationMin } from '../../utils/format';

export default function AdminAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [cancelModal, setCancelModal] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const load = () => {
    adminApi.appointments()
      .then(({ data }) => setAppointments(data.appointments || []))
      .catch(() => setError('Failed to load appointments'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await appointmentsApi.cancel(cancelModal.id, cancelModal.reason);
      setSuccess('Appointment cancelled');
      setCancelModal(null);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Cancellation failed');
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <div className="page-container"><Spinner size="lg" /></div>;

  const statuses = ['all', 'SCHEDULED', 'IN_PROGRESS', 'OVERRUN', 'ESCALATED', 'COMPLETED', 'CANCELLED'];

  const filtered = appointments.filter((a) => {
    const matchStatus = filter === 'all' || a.status === filter;
    const matchSearch = [a.student_name, a.counsellor_name, a.enrollment_no].join(' ')
      .toLowerCase().includes(search.toLowerCase());
    return matchStatus && matchSearch;
  });

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">All Appointments</h1>
          <p className="page-desc">{appointments.length} total records</p>
        </div>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />
      <Alert type="success" message={success} onClose={() => setSuccess('')} />

      <div className="filter-row">
        <input
          id="appt-search"
          className="input"
          placeholder="Search student, counsellor, enrollment…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: '340px' }}
        />
      </div>

      <div className="filter-tabs" role="tablist">
        {statuses.map((s) => (
          <button key={s} id={`admin-filter-${s}`} role="tab" aria-selected={filter === s}
            className={`filter-tab ${filter === s ? 'filter-tab-active' : ''}`}
            onClick={() => setFilter(s)}>
            {s === 'all' ? 'All' : s.replace('_', ' ')}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="📅" title="No appointments found" description="Try adjusting your filters." />
      ) : (
        <div className="slot-table-wrap">
          <table className="data-table" aria-label="All appointments">
            <thead>
              <tr>
                <th>Student</th>
                <th>Counsellor</th>
                <th>Scheduled Start</th>
                <th>Duration</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.id} className={['OVERRUN', 'ESCALATED'].includes(a.status) ? 'row-warning' : ''}>
                  <td>
                    <div>
                      <strong>{a.student_name}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>{a.enrollment_no}</div>
                    </div>
                  </td>
                  <td>{a.counsellor_name}</td>
                  <td>{formatDateTime(a.scheduled_start)}</td>
                  <td>{durationMin(a.scheduled_start, a.scheduled_end)} min</td>
                  <td><Badge status={a.status} /></td>
                  <td>
                    {a.status === 'SCHEDULED' && (
                      <Button
                        id={`admin-cancel-${a.id}`}
                        variant="danger"
                        size="sm"
                        onClick={() => setCancelModal({ id: a.id, reason: '' })}
                      >
                        Cancel
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={!!cancelModal} onClose={() => setCancelModal(null)} title="Cancel Appointment">
        {cancelModal && (
          <div>
            <p>Cancel this appointment? This will trigger waitlist matching for the freed slot.</p>
            <div className="form-field" style={{ marginTop: '1rem' }}>
              <label className="form-label">Reason</label>
              <textarea className="input textarea" rows={3} value={cancelModal.reason}
                onChange={(e) => setCancelModal((m) => ({ ...m, reason: e.target.value }))}
                placeholder="Admin cancellation reason…" />
            </div>
            <div className="modal-actions">
              <Button id="admin-confirm-cancel-btn" variant="danger" loading={cancelling} onClick={handleCancel}>
                Confirm Cancellation
              </Button>
              <Button variant="ghost" onClick={() => setCancelModal(null)} id="admin-dismiss-cancel-btn">Keep</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

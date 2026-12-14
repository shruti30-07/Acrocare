/**
 * ACROCARE — Availability Management (Counsellor)
 */
import React, { useEffect, useState } from 'react';
import { counsellorsApi } from '../../services/api';
import { Card, Button, Spinner, EmptyState, Alert, FormField, Input } from '../../components/UI';
import { formatDate, formatTime } from '../../utils/format';

const today = new Date().toISOString().split('T')[0];

export default function AvailabilityPage() {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ date: today, start_time: '09:00', end_time: '10:00' });
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState({});

  const load = () => {
    counsellorsApi.getMySlots()
      .then(({ data }) => setSlots(data.slots || []))
      .catch(() => setError('Failed to load slots'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleCreate = async (e) => {
    e.preventDefault();
    setError(''); setSuccess('');
    if (form.start_time >= form.end_time) { setError('End time must be after start time'); return; }
    setCreating(true);
    try {
      await counsellorsApi.createSlot({ date: form.date, start_time: form.start_time, end_time: form.end_time });
      setSuccess('Slot created successfully');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create slot');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id) => {
    setDeleting((d) => ({ ...d, [id]: true }));
    try {
      await counsellorsApi.deleteSlot(id);
      setSuccess('Slot deleted');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete slot');
    } finally {
      setDeleting((d) => ({ ...d, [id]: false }));
    }
  };

  if (loading) return <div className="page-container"><Spinner size="lg" /></div>;

  const upcoming = slots.filter((s) => s.slot_date >= today).sort((a, b) => a.slot_date.localeCompare(b.slot_date));
  const past = slots.filter((s) => s.slot_date < today);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Availability Management</h1>
          <p className="page-desc">Create and manage your availability slots</p>
        </div>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />
      <Alert type="success" message={success} onClose={() => setSuccess('')} />

      {/* Create form */}
      <Card className="create-slot-card">
        <h2 className="card-title">Add New Slot</h2>
        <form onSubmit={handleCreate} className="slot-form">
          <FormField label="Date" required>
            <Input id="slot-date" type="date" value={form.date} onChange={set('date')} min={today} required />
          </FormField>
          <FormField label="Start Time" required>
            <Input id="slot-start" type="time" value={form.start_time} onChange={set('start_time')} required />
          </FormField>
          <FormField label="End Time" required>
            <Input id="slot-end" type="time" value={form.end_time} onChange={set('end_time')} required />
          </FormField>
          <div className="form-field" style={{ alignSelf: 'flex-end' }}>
            <Button id="create-slot-btn" type="submit" variant="primary" loading={creating}>
              Add Slot
            </Button>
          </div>
        </form>
      </Card>

      {/* Upcoming slots */}
      <section aria-labelledby="upcoming-slots-heading">
        <h2 id="upcoming-slots-heading" className="section-title">Upcoming Slots ({upcoming.length})</h2>
        {upcoming.length === 0 ? (
          <EmptyState icon="🗓" title="No upcoming slots" description="Add slots above to open your schedule." />
        ) : (
          <div className="slot-table-wrap">
            <table className="data-table" aria-label="Upcoming availability slots">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Start</th>
                  <th>End</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.map((s) => (
                  <tr key={s.id}>
                    <td>{formatDate(s.slot_date)}</td>
                    <td>{s.start_time}</td>
                    <td>{s.end_time}</td>
                    <td>
                      <span className={`inline-badge ${s.is_booked ? 'badge-booked' : 'badge-free'}`}>
                        {s.is_booked ? 'Booked' : 'Available'}
                      </span>
                    </td>
                    <td>
                      {!s.is_booked && (
                        <Button
                          id={`delete-slot-${s.id}`}
                          variant="danger"
                          size="sm"
                          loading={deleting[s.id]}
                          onClick={() => handleDelete(s.id)}
                        >
                          Delete
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section aria-labelledby="past-slots-heading">
          <h2 id="past-slots-heading" className="section-title" style={{ opacity: 0.6 }}>Past Slots ({past.length})</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>Past slots are shown for reference only.</p>
        </section>
      )}
    </div>
  );
}

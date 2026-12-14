/**
 * ACROCARE — Booking Page (Student)
 * Shows counsellor availability slots for a selected counsellor and books one.
 */
import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { counsellorsApi, appointmentsApi, waitlistApi } from '../../services/api';
import { Card, Button, Spinner, Alert, Avatar, EmptyState, Textarea, FormField } from '../../components/UI';
import { formatDate, formatTime, durationMin } from '../../utils/format';

export default function BookingPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [counsellor, setCounsellor] = useState(null);
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [notes, setNotes] = useState('');
  const [booking, setBooking] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    Promise.all([
      counsellorsApi.get(id),
      counsellorsApi.getAvailability(id),
    ]).then(([cRes, sRes]) => {
      setCounsellor(cRes.data.counsellor);
      setSlots(sRes.data.slots || []);
    }).catch(() => setError('Failed to load availability'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleBook = async () => {
    if (!selected) return;
    setError(''); setSuccess('');
    setBooking(true);
    try {
      await appointmentsApi.book({ slot_id: selected.id, notes });
      setSuccess('Appointment booked successfully! Redirecting…');
      setTimeout(() => navigate('/student/appointments'), 2000);
    } catch (err) {
      const e = err.response?.data;
      if (e?.code === 'SLOT_CONFLICT') {
        setError('That slot was just booked by someone else. Please choose another.');
      } else {
        setError(e?.error || 'Booking failed. Please try again.');
      }
    } finally {
      setBooking(false);
    }
  };

  const handleJoinWaitlist = async () => {
    setError(''); setSuccess('');
    setJoining(true);
    try {
      await waitlistApi.join({ counsellor_id: id });
      setSuccess("Added to waitlist! You'll be notified when a slot opens.");
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to join waitlist');
    } finally {
      setJoining(false);
    }
  };

  if (loading) return <div className="page-container"><Spinner size="lg" label="Loading availability…" /></div>;

  const availableSlots = slots.filter((s) => !s.is_booked);

  return (
    <div className="page-container">
      <button className="back-btn" onClick={() => navigate(-1)} aria-label="Go back">← Back</button>

      {counsellor && (
        <div className="counsellor-profile-banner">
          <Avatar name={counsellor.name} size="xl" />
          <div>
            <h1 className="page-title">{counsellor.name}</h1>
            <p className="page-desc">{counsellor.specialization} · {counsellor.department}</p>
            {counsellor.bio && <p className="counsellor-bio-inline">{counsellor.bio}</p>}
            <div className="counsellor-meta" style={{ marginTop: '0.5rem' }}>
              <span className="meta-chip">⚙️ {counsellor.buffer_minutes} min buffer</span>
            </div>
          </div>
        </div>
      )}

      <Alert type="error" message={error} onClose={() => setError('')} />
      <Alert type="success" message={success} />

      <div className="booking-layout">
        {/* Slot picker */}
        <div>
          <h2 className="section-title">Available Slots</h2>
          {availableSlots.length === 0 ? (
            <div>
              <EmptyState
                icon="📭"
                title="No available slots"
                description="All slots are booked. Join the waitlist to be notified when one opens."
                action={
                  <Button id="join-waitlist-btn" variant="secondary" loading={joining} onClick={handleJoinWaitlist}>
                    Join Waitlist
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="slot-grid">
              {slots.map((slot) => (
                <button
                  key={slot.id}
                  id={`slot-${slot.id}`}
                  className={`slot-btn ${slot.is_booked ? 'slot-booked' : ''} ${selected?.id === slot.id ? 'slot-selected' : ''}`}
                  disabled={slot.is_booked}
                  onClick={() => !slot.is_booked && setSelected(slot)}
                  aria-label={`${formatDate(slot.slot_date)} ${formatTime(slot.start_time)} ${slot.is_booked ? '(booked)' : ''}`}
                  aria-pressed={selected?.id === slot.id}
                >
                  <span className="slot-date">{formatDate(slot.slot_date)}</span>
                  <span className="slot-time">{formatTime(slot.start_time)} – {formatTime(slot.end_time)}</span>
                  <span className="slot-dur">{durationMin(slot.start_time, slot.end_time)} min</span>
                  {slot.is_booked && <span className="slot-booked-label">Booked</span>}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Booking form */}
        {selected && (
          <Card className="booking-form-card">
            <h2 className="card-title">Confirm Booking</h2>
            <div className="booking-summary">
              <div className="booking-row">
                <span>Date</span><strong>{formatDate(selected.slot_date)}</strong>
              </div>
              <div className="booking-row">
                <span>Time</span><strong>{formatTime(selected.start_time)} – {formatTime(selected.end_time)}</strong>
              </div>
              <div className="booking-row">
                <span>Duration</span><strong>{durationMin(selected.start_time, selected.end_time)} minutes</strong>
              </div>
            </div>
            <FormField label="Notes (optional)" >
              <Textarea
                id="booking-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Briefly describe what you'd like to discuss…"
                rows={3}
              />
            </FormField>
            <Button id="confirm-book-btn" variant="primary" size="lg" loading={booking} onClick={handleBook} className="w-full">
              Confirm Booking
            </Button>
            <Button variant="ghost" onClick={() => setSelected(null)} className="w-full" id="cancel-select-btn">
              Cancel
            </Button>
          </Card>
        )}
      </div>

      {availableSlots.length > 0 && !selected && (
        <div className="waitlist-alt">
          <p>Can't find a suitable slot?</p>
          <Button id="waitlist-alt-btn" variant="ghost" size="sm" loading={joining} onClick={handleJoinWaitlist}>
            Join Waitlist Instead
          </Button>
        </div>
      )}
    </div>
  );
}

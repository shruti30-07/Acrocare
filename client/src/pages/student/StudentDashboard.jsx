/**
 * ACROCARE — Student Dashboard
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useWs } from '../../context/WsContext';
import { appointmentsApi, waitlistApi } from '../../services/api';
import { StatCard, Card, Badge, EmptyState, Spinner, Alert } from '../../components/UI';
import { formatDateTime, formatTime, durationMin, statusColor } from '../../utils/format';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { subscribe } = useWs();
  const [appointments, setAppointments] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [aRes, wRes, oRes] = await Promise.all([
        appointmentsApi.list(),
        waitlistApi.mine(),
        waitlistApi.myOffers(),
      ]);
      setAppointments(aRes.data.appointments || []);
      setWaitlist(wRes.data.entries || []);
      setOffers(oRes.data.offers || []);
    } catch {
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // Real-time updates
  useEffect(() => {
    const unsub = subscribe('*', (msg) => {
      if (['SESSION_OVERRUN', 'SESSION_ESCALATED', 'SLOT_FREED', 'WAITLIST_OFFER', 'APPOINTMENT_CANCELLED'].includes(msg.type)) {
        load();
      }
    });
    return unsub;
  }, [subscribe]);

  if (loading) return <div className="page-container"><Spinner size="lg" label="Loading dashboard…" /></div>;

  const upcoming = appointments.filter((a) => ['SCHEDULED', 'IN_PROGRESS', 'OVERRUN', 'ESCALATED'].includes(a.status));
  const past = appointments.filter((a) => ['COMPLETED', 'CANCELLED'].includes(a.status));

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Hello, {user.name.split(' ')[0]} 👋</h1>
          <p className="page-desc">Your counselling overview</p>
        </div>
        <Link to="/student/counsellors" className="btn btn-primary" id="dashboard-book-btn">
          + Book Appointment
        </Link>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />

      {/* Pending offers */}
      {offers.length > 0 && (
        <div className="offer-banner">
          <div className="offer-icon">🎯</div>
          <div>
            <strong>Slot Offer Available!</strong>
            <p>A counsellor has offered you a free slot. <Link to="/student/waitlist">View &amp; Accept →</Link></p>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="stats-grid">
        <StatCard icon="📅" label="Total Appointments" value={appointments.length} color="var(--color-primary)" />
        <StatCard icon="⏳" label="Upcoming" value={upcoming.length} color="var(--color-scheduled)" />
        <StatCard icon="✅" label="Completed" value={past.filter((a) => a.status === 'COMPLETED').length} color="var(--color-completed)" />
        <StatCard icon="📋" label="On Waitlist" value={waitlist.length} color="var(--color-waiting)" />
      </div>

      {/* Upcoming appointments */}
      <section aria-labelledby="upcoming-heading">
        <div className="section-header">
          <h2 id="upcoming-heading" className="section-title">Upcoming Appointments</h2>
          <Link to="/student/appointments" className="text-link">View all →</Link>
        </div>

        {upcoming.length === 0 ? (
          <EmptyState
            icon="📅"
            title="No upcoming appointments"
            description="Book a session with a counsellor to get started."
            action={<Link to="/student/counsellors" className="btn btn-primary btn-sm">Browse Counsellors</Link>}
          />
        ) : (
          <div className="appointment-list">
            {upcoming.slice(0, 5).map((a) => (
              <Card key={a.id} className="appointment-card">
                <div className="appt-row">
                  <div className="appt-info">
                    <p className="appt-counsellor">{a.counsellor_name}</p>
                    <p className="appt-spec">{a.specialization}</p>
                    <p className="appt-time">
                      {formatDateTime(a.scheduled_start)}
                      &nbsp;— {formatTime(a.scheduled_end)} ({durationMin(a.scheduled_start, a.scheduled_end)} min)
                    </p>
                  </div>
                  <div className="appt-right">
                    <Badge status={a.status} />
                    {['OVERRUN', 'ESCALATED'].includes(a.status) && (
                      <span className="overrun-warning">⚠ Session overrunning</span>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Waitlist entries */}
      {waitlist.length > 0 && (
        <section aria-labelledby="waitlist-heading">
          <div className="section-header">
            <h2 id="waitlist-heading" className="section-title">Waitlist Entries</h2>
            <Link to="/student/waitlist" className="text-link">Manage →</Link>
          </div>
          <div className="appointment-list">
            {waitlist.slice(0, 3).map((w) => (
              <Card key={w.id} className="appointment-card">
                <div className="appt-row">
                  <div className="appt-info">
                    <p className="appt-counsellor">{w.counsellor_name}</p>
                    <p className="appt-time">Priority: {w.priority_score}</p>
                  </div>
                  <Badge status="WAITING" label="Waitlisted" />
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

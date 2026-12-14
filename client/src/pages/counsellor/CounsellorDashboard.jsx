/**
 * ACROCARE — Counsellor Dashboard
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useWs } from '../../context/WsContext';
import { appointmentsApi, sessionsApi } from '../../services/api';
import { StatCard, Card, Badge, Spinner, EmptyState, Alert, Button, LiveTimer } from '../../components/UI';
import { formatDateTime, formatTime, durationMin } from '../../utils/format';

export default function CounsellorDashboard() {
  const { user } = useAuth();
  const { subscribe } = useWs();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState({});
  const [ending, setEnding] = useState({});

  const load = async () => {
    try {
      const { data } = await appointmentsApi.list();
      setAppointments(data.appointments || []);
    } catch {
      setError('Failed to load appointments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    const unsub = subscribe('*', (msg) => {
      if (['SESSION_STARTED', 'SESSION_COMPLETED', 'SESSION_OVERRUN', 'SESSION_ESCALATED'].includes(msg.type)) {
        load();
      }
    });
    return unsub;
  }, [subscribe]);

  const handleStart = async (apptId) => {
    setStarting((s) => ({ ...s, [apptId]: true }));
    try {
      await sessionsApi.start(apptId);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to start session');
    } finally {
      setStarting((s) => ({ ...s, [apptId]: false }));
    }
  };

  const handleEnd = async (apptId) => {
    setEnding((e) => ({ ...e, [apptId]: true }));
    try {
      await sessionsApi.end(apptId);
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to end session');
    } finally {
      setEnding((e) => ({ ...e, [apptId]: false }));
    }
  };

  if (loading) return <div className="page-container"><Spinner size="lg" label="Loading dashboard…" /></div>;

  const today = new Date().toDateString();
  const todayAppts = appointments.filter((a) => new Date(a.scheduled_start).toDateString() === today);
  const upcoming = appointments.filter((a) => ['SCHEDULED', 'IN_PROGRESS', 'OVERRUN', 'ESCALATED'].includes(a.status));
  const active = appointments.filter((a) => ['IN_PROGRESS', 'OVERRUN', 'ESCALATED'].includes(a.status));
  const completed = appointments.filter((a) => a.status === 'COMPLETED');

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Hello, {user.name.split(' ')[0]} 👋</h1>
          <p className="page-desc">Counsellor dashboard — manage your sessions</p>
        </div>
        <Link to="/counsellor/availability" className="btn btn-primary" id="manage-availability-btn">Manage Availability</Link>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />

      {/* Stats */}
      <div className="stats-grid">
        <StatCard icon="📅" label="Today's Appointments" value={todayAppts.length} color="var(--color-primary)" />
        <StatCard icon="▶" label="Active Sessions" value={active.length} color="var(--color-in-progress)" />
        <StatCard icon="⚠️" label="Overruns" value={appointments.filter((a) => ['OVERRUN', 'ESCALATED'].includes(a.status)).length} color="var(--color-overrun)" />
        <StatCard icon="✅" label="Completed Today" value={todayAppts.filter((a) => a.status === 'COMPLETED').length} color="var(--color-completed)" />
      </div>

      {/* Active sessions with live timer */}
      {active.length > 0 && (
        <section aria-labelledby="active-sessions-heading">
          <h2 id="active-sessions-heading" className="section-title">🔴 Active Sessions</h2>
          <div className="appointment-list">
            {active.map((a) => (
              <Card key={a.id} className="appointment-card active-session-card">
                <div className="appt-row">
                  <div className="appt-info">
                    <p className="appt-counsellor">{a.student_name}</p>
                    <p className="appt-spec">{a.enrollment_no} · {a.department}</p>
                    <p className="appt-time">{formatDateTime(a.scheduled_start)} – {formatTime(a.scheduled_end)}</p>
                  </div>
                  <div className="appt-right">
                    <Badge status={a.status} />
                    <Button
                      id={`end-session-${a.id}`}
                      variant="secondary"
                      size="sm"
                      loading={ending[a.id]}
                      onClick={() => handleEnd(a.id)}
                    >
                      End Session
                    </Button>
                  </div>
                </div>
                {a.actual_start && (
                  <LiveTimer startIso={a.actual_start} scheduledEndIso={a.scheduled_end} />
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Upcoming appointments */}
      <section aria-labelledby="upcoming-heading">
        <div className="section-header">
          <h2 id="upcoming-heading" className="section-title">Upcoming Appointments</h2>
          <Link to="/counsellor/sessions" className="text-link">Full schedule →</Link>
        </div>
        {upcoming.filter((a) => !['IN_PROGRESS', 'OVERRUN', 'ESCALATED'].includes(a.status)).length === 0 ? (
          <EmptyState icon="📅" title="No upcoming appointments" description="Your schedule is clear." />
        ) : (
          <div className="appointment-list">
            {upcoming.filter((a) => a.status === 'SCHEDULED').map((a) => (
              <Card key={a.id} className="appointment-card">
                <div className="appt-row">
                  <div className="appt-info">
                    <p className="appt-counsellor">{a.student_name}</p>
                    <p className="appt-spec">{a.enrollment_no} · {a.department}</p>
                    <p className="appt-time">{formatDateTime(a.scheduled_start)} – {formatTime(a.scheduled_end)}</p>
                  </div>
                  <div className="appt-right">
                    <Badge status={a.status} />
                    <Button
                      id={`start-session-${a.id}`}
                      variant="primary"
                      size="sm"
                      loading={starting[a.id]}
                      onClick={() => handleStart(a.id)}
                    >
                      Start Session
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

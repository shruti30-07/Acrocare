/**
 * ACROCARE — Sessions Management (Counsellor)
 * Full schedule view with start/end controls and live timer.
 */
import React, { useEffect, useState } from 'react';
import { appointmentsApi, sessionsApi } from '../../services/api';
import { Card, Badge, Button, Spinner, EmptyState, Alert, LiveTimer } from '../../components/UI';
import { formatDateTime, formatTime, durationMin } from '../../utils/format';
import { useWs } from '../../context/WsContext';

export default function SessionsPage() {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState({});
  const [ending, setEnding] = useState({});
  const [filter, setFilter] = useState('all');
  const { subscribe } = useWs();

  const load = async () => {
    try {
      const { data } = await appointmentsApi.list();
      setAppointments(data.appointments || []);
    } catch {
      setError('Failed to load sessions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    const unsub = subscribe('*', () => load());
    return unsub;
  }, [subscribe]);

  const handleStart = async (id) => {
    setStarting((s) => ({ ...s, [id]: true }));
    try { await sessionsApi.start(id); load(); }
    catch (err) { setError(err.response?.data?.error || 'Failed to start'); }
    finally { setStarting((s) => ({ ...s, [id]: false })); }
  };

  const handleEnd = async (id) => {
    setEnding((s) => ({ ...s, [id]: true }));
    try { await sessionsApi.end(id); load(); }
    catch (err) { setError(err.response?.data?.error || 'Failed to end'); }
    finally { setEnding((s) => ({ ...s, [id]: false })); }
  };

  if (loading) return <div className="page-container"><Spinner size="lg" /></div>;

  const filters = ['all', 'SCHEDULED', 'IN_PROGRESS', 'OVERRUN', 'ESCALATED', 'COMPLETED', 'CANCELLED'];
  const filtered = filter === 'all' ? appointments : appointments.filter((a) => a.status === filter);

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Session Management</h1>
          <p className="page-desc">Start and end sessions; monitor overruns live</p>
        </div>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />

      <div className="filter-tabs" role="tablist">
        {filters.map((f) => (
          <button key={f} id={`session-filter-${f}`} role="tab" aria-selected={filter === f}
            className={`filter-tab ${filter === f ? 'filter-tab-active' : ''}`}
            onClick={() => setFilter(f)}>
            {f === 'all' ? 'All' : f.replace('_', ' ')}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="📋" title="No sessions" description="No appointments matching this filter." />
      ) : (
        <div className="appointment-list">
          {filtered.map((a) => (
            <Card key={a.id} className={`appointment-card ${['IN_PROGRESS', 'OVERRUN', 'ESCALATED'].includes(a.status) ? 'active-session-card' : ''}`}>
              <div className="appt-row">
                <div className="appt-info">
                  <p className="appt-counsellor">{a.student_name}</p>
                  <p className="appt-spec">{a.enrollment_no} · {a.department}</p>
                  <p className="appt-time">
                    {formatDateTime(a.scheduled_start)} – {formatTime(a.scheduled_end)}
                    &nbsp;({durationMin(a.scheduled_start, a.scheduled_end)} min)
                  </p>
                  {a.status === 'COMPLETED' && a.actual_start && a.actual_end && (
                    <p className="appt-time" style={{ color: 'var(--color-completed)' }}>
                      Actual: {durationMin(a.actual_start, a.actual_end)} min
                    </p>
                  )}
                </div>
                <div className="appt-right">
                  <Badge status={a.status} />
                  {a.status === 'SCHEDULED' && (
                    <Button id={`start-${a.id}`} variant="primary" size="sm" loading={starting[a.id]} onClick={() => handleStart(a.id)}>
                      Start
                    </Button>
                  )}
                  {['IN_PROGRESS', 'OVERRUN', 'ESCALATED'].includes(a.status) && (
                    <Button id={`end-${a.id}`} variant="secondary" size="sm" loading={ending[a.id]} onClick={() => handleEnd(a.id)}>
                      End Session
                    </Button>
                  )}
                </div>
              </div>
              {['IN_PROGRESS', 'OVERRUN', 'ESCALATED'].includes(a.status) && a.actual_start && (
                <LiveTimer startIso={a.actual_start} scheduledEndIso={a.scheduled_end} />
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

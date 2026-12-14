/**
 * ACROCARE — Admin Dashboard
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../services/api';
import { StatCard, Card, Badge, Spinner, Alert } from '../../components/UI';
import { formatDateTime } from '../../utils/format';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi.stats()
      .then(({ data }) => setStats(data))
      .catch(() => setError('Failed to load stats'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="page-container"><Spinner size="lg" /></div>;

  const appointmentChart = stats?.appointmentsByDay || [];
  const statusChart = stats?.statusBreakdown || [];
  const counsellorChart = stats?.counsellorLoad || [];

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Admin Dashboard</h1>
          <p className="page-desc">System-wide overview and analytics</p>
        </div>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />

      {/* Stats */}
      <div className="stats-grid stats-grid-5">
        <StatCard icon="👥" label="Total Users" value={stats?.totalUsers} color="var(--color-primary)" />
        <StatCard icon="🎓" label="Students" value={stats?.totalStudents} color="var(--color-secondary)" />
        <StatCard icon="👨‍⚕️" label="Counsellors" value={stats?.totalCounsellors} color="var(--color-accent)" />
        <StatCard icon="📅" label="Total Appointments" value={stats?.totalAppointments} color="var(--color-scheduled)" />
        <StatCard icon="⚠️" label="Active Overruns" value={stats?.activeOverruns} color="var(--color-escalated)" />
      </div>

      {/* Charts row */}
      <div className="charts-row">
        {/* Appointments over time */}
        <Card className="chart-card">
          <h2 className="card-title">Appointments (Last 14 Days)</h2>
          {appointmentChart.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={appointmentChart} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="var(--color-secondary)" strokeWidth={2} dot={false} name="Appointments" />
              </LineChart>
            </ResponsiveContainer>
          ) : <p style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: '2rem' }}>No data yet</p>}
        </Card>

        {/* Counsellor load */}
        <Card className="chart-card">
          <h2 className="card-title">Counsellor Session Load</h2>
          {counsellorChart.length > 0 ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={counsellorChart} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="sessions" fill="var(--color-primary-light)" name="Sessions" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <p style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: '2rem' }}>No data yet</p>}
        </Card>
      </div>

      {/* Quick links */}
      <div className="admin-quick-links">
        {[
          { to: '/admin/users', icon: '👥', label: 'Manage Users', desc: `${stats?.totalUsers || 0} accounts` },
          { to: '/admin/counsellors', icon: '🎓', label: 'Manage Counsellors', desc: `${stats?.totalCounsellors || 0} counsellors` },
          { to: '/admin/appointments', icon: '📅', label: 'All Appointments', desc: `${stats?.totalAppointments || 0} records` },
        ].map((l) => (
          <Link key={l.to} to={l.to} className="admin-quick-card">
            <div className="quick-icon">{l.icon}</div>
            <div>
              <strong>{l.label}</strong>
              <p>{l.desc}</p>
            </div>
          </Link>
        ))}
      </div>

      {/* Recent appointments */}
      {stats?.recentAppointments?.length > 0 && (
        <Card>
          <h2 className="card-title">Recent Appointments</h2>
          <div className="slot-table-wrap">
            <table className="data-table" aria-label="Recent appointments">
              <thead>
                <tr><th>Student</th><th>Counsellor</th><th>Scheduled</th><th>Status</th></tr>
              </thead>
              <tbody>
                {stats.recentAppointments.map((a) => (
                  <tr key={a.id}>
                    <td>{a.student_name}</td>
                    <td>{a.counsellor_name}</td>
                    <td>{formatDateTime(a.scheduled_start)}</td>
                    <td><Badge status={a.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

/**
 * ACROCARE — Counsellor List (Student view)
 */
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { counsellorsApi } from '../../services/api';
import { Card, Spinner, EmptyState, Avatar, Alert } from '../../components/UI';

export default function CounsellorList() {
  const [counsellors, setCounsellors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    counsellorsApi.list()
      .then(({ data }) => setCounsellors(data.counsellors || []))
      .catch(() => setError('Failed to load counsellors'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = counsellors.filter((c) =>
    [c.name, c.specialization, c.bio].join(' ').toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="page-container"><Spinner size="lg" label="Loading counsellors…" /></div>;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Counsellors</h1>
          <p className="page-desc">Select a counsellor to book a session</p>
        </div>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />

      <div className="search-bar">
        <input
          id="counsellor-search"
          className="input"
          placeholder="Search by name or specialization…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search counsellors"
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon="👥" title="No counsellors found" description="Try adjusting your search." />
      ) : (
        <div className="counsellor-grid">
          {filtered.map((c) => (
            <Card key={c.id} className="counsellor-card" hover>
              <div className="counsellor-top">
                <Avatar name={c.name} size="lg" />
                <div>
                  <h3 className="counsellor-name">{c.name}</h3>
                  <p className="counsellor-spec">{c.specialization}</p>
                  <p className="counsellor-dept">{c.department}</p>
                </div>
              </div>
              {c.bio && <p className="counsellor-bio">{c.bio}</p>}
              <div className="counsellor-meta">
                <span className="meta-chip">⚙️ {c.buffer_minutes} min buffer</span>
                <span className="meta-chip">📅 {c.max_appointments_per_day} slots/day</span>
              </div>
              <button
                id={`book-btn-${c.id}`}
                className="btn btn-primary w-full"
                onClick={() => navigate(`/student/counsellors/${c.id}/book`)}
              >
                View Availability &amp; Book
              </button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

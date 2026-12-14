/**
 * ACROCARE — Waitlist Page (Student)
 */
import React, { useEffect, useState } from 'react';
import { waitlistApi } from '../../services/api';
import { Card, Button, Badge, Spinner, EmptyState, Alert } from '../../components/UI';
import { formatTimeAgo } from '../../utils/format';
import { useWs } from '../../context/WsContext';

export default function WaitlistPage() {
  const [entries, setEntries] = useState([]);
  const [offers, setOffers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { subscribe } = useWs();

  const load = async () => {
    try {
      const [eRes, oRes] = await Promise.all([waitlistApi.mine(), waitlistApi.myOffers()]);
      setEntries(eRes.data.entries || []);
      setOffers(oRes.data.offers || []);
    } catch {
      setError('Failed to load waitlist data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // Real-time offer notifications
  useEffect(() => {
    const unsub = subscribe('WAITLIST_OFFER', () => load());
    return unsub;
  }, [subscribe]);

  const handleLeave = async (id) => {
    try {
      await waitlistApi.leave(id);
      setSuccess('Removed from waitlist');
      load();
    } catch {
      setError('Failed to remove from waitlist');
    }
  };

  const handleAccept = async (offerId) => {
    try {
      await waitlistApi.acceptOffer(offerId);
      setSuccess('Appointment booked from waitlist offer!');
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to accept offer');
    }
  };

  const handleDecline = async (offerId) => {
    try {
      await waitlistApi.declineOffer(offerId);
      setSuccess('Offer declined');
      load();
    } catch {
      setError('Failed to decline offer');
    }
  };

  if (loading) return <div className="page-container"><Spinner size="lg" label="Loading waitlist…" /></div>;

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Waitlist</h1>
          <p className="page-desc">You'll be notified when a slot becomes available</p>
        </div>
      </div>

      <Alert type="error" message={error} onClose={() => setError('')} />
      <Alert type="success" message={success} onClose={() => setSuccess('')} />

      {/* Pending offers */}
      {offers.length > 0 && (
        <section aria-labelledby="offers-heading">
          <h2 id="offers-heading" className="section-title" style={{ color: 'var(--color-secondary)' }}>
            🎯 Slot Offers ({offers.length})
          </h2>
          <div className="appointment-list">
            {offers.map((o) => (
              <Card key={o.id} className="appointment-card offer-card">
                <div className="appt-row">
                  <div className="appt-info">
                    <p className="appt-counsellor">Offer from {o.counsellor_name}</p>
                    <p className="appt-time">Expires: {formatTimeAgo(o.expires_at)}</p>
                  </div>
                  <div className="appt-right">
                    <Badge status="OFFERED" label="Slot Offered" />
                    <Button id={`accept-offer-${o.id}`} variant="primary" size="sm" onClick={() => handleAccept(o.id)}>
                      Accept
                    </Button>
                    <Button id={`decline-offer-${o.id}`} variant="ghost" size="sm" onClick={() => handleDecline(o.id)}>
                      Decline
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Waitlist entries */}
      <section aria-labelledby="waitlist-entries-heading">
        <h2 id="waitlist-entries-heading" className="section-title">Waitlist Entries</h2>
        {entries.length === 0 ? (
          <EmptyState
            icon="⏳"
            title="Not on any waitlist"
            description="When you join a waitlist, your entries appear here. You can join a waitlist from the booking page."
          />
        ) : (
          <div className="appointment-list">
            {entries.map((e) => (
              <Card key={e.id} className="appointment-card">
                <div className="appt-row">
                  <div className="appt-info">
                    <p className="appt-counsellor">{e.counsellor_name}</p>
                    <p className="appt-spec">{e.specialization}</p>
                    <p className="appt-time">Joined {formatTimeAgo(e.created_at)} · Priority: {e.priority_score}</p>
                  </div>
                  <div className="appt-right">
                    <Badge status="WAITING" label="Waiting" />
                    <Button
                      id={`leave-waitlist-${e.id}`}
                      variant="ghost"
                      size="sm"
                      onClick={() => handleLeave(e.id)}
                    >
                      Leave Waitlist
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

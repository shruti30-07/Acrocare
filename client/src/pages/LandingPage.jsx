/**
 * ACROCARE — Landing Page
 */
import React from 'react';
import { Link } from 'react-router-dom';

const features = [
  { icon: '🔒', title: 'Conflict-Free Booking', desc: 'Database-level exclusion constraints guarantee zero double-bookings, even under concurrent load.' },
  { icon: '⏱', title: 'Session Overrun Detection', desc: 'Background workers detect overruns in real time. Students are notified and expected wait times are recalculated instantly.' },
  { icon: '📡', title: 'Live WebSocket Updates', desc: 'All status changes — session start, overrun, cancellation, slot offer — are pushed instantly via WebSocket.' },
  { icon: '📋', title: 'Automatic Waitlist Matching', desc: 'When a slot opens, the system automatically offers it to the highest-priority student on the waitlist.' },
  { icon: '⚙️', title: 'Adaptive Buffer Time', desc: "Buffer time between sessions is calculated from each counsellor's historical overrun data — no manual adjustment needed." },
  { icon: '🛡', title: 'Private Wellness Records', desc: 'Counselling notes are isolated at the service layer. Even administrators cannot access session wellness content.' },
];

export default function LandingPage() {
  return (
    <div className="landing">
      {/* Hero */}
      <section className="landing-hero" aria-labelledby="hero-heading">
        <div className="landing-nav">
          <div className="brand-mark-lg">AC</div>
          <span className="landing-brand">ACROCARE</span>
          <div className="landing-nav-actions">
            <Link to="/login" className="btn btn-ghost btn-sm" id="landing-login-btn">Sign In</Link>
            <Link to="/register" className="btn btn-primary btn-sm" id="landing-register-btn">Get Started</Link>
          </div>
        </div>

        <div className="hero-content">
          <div className="hero-badge">🎓 Acropolis Institute of Technology &amp; Research, Indore</div>
          <h1 id="hero-heading" className="hero-heading">
            Real-Time Conflict-Free<br />
            <span className="hero-gradient">Counselling Scheduling</span>
          </h1>
          <p className="hero-sub">
            ACROCARE eliminates double-bookings, detects session overruns, automatically matches waitlisted students
            to free slots, and keeps sensitive wellness records private — all in real time.
          </p>
          <div className="hero-actions">
            <Link to="/register" className="btn btn-primary btn-lg" id="hero-cta-register">Book a Session</Link>
            <Link to="/login" className="btn btn-outline btn-lg" id="hero-cta-login">Sign In →</Link>
          </div>
        </div>

        {/* Animated status cards preview */}
        <div className="hero-preview" aria-hidden="true">
          <div className="preview-card preview-card-1">
            <span className="preview-dot dot-green" />
            <span>Dr. Priya Sharma — Available</span>
          </div>
          <div className="preview-card preview-card-2">
            <span className="preview-dot dot-amber" />
            <span>Session Overrun: 4 min</span>
          </div>
          <div className="preview-card preview-card-3">
            <span className="preview-dot dot-blue" />
            <span>Waitlist offer sent to Ravi K.</span>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="landing-features" aria-labelledby="features-heading">
        <h2 id="features-heading" className="features-heading">Everything your counselling desk needs</h2>
        <p className="features-sub">Built on PostgreSQL exclusion constraints + Redis Pub/Sub for zero-compromise reliability.</p>
        <div className="features-grid">
          {features.map((f) => (
            <article key={f.title} className="feature-card">
              <div className="feature-icon">{f.icon}</div>
              <h3 className="feature-title">{f.title}</h3>
              <p className="feature-desc">{f.desc}</p>
            </article>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="landing-cta" aria-labelledby="cta-heading">
        <h2 id="cta-heading">Ready to get started?</h2>
        <p>Register as a student or sign in to your counsellor or admin account.</p>
        <div className="hero-actions">
          <Link to="/register" className="btn btn-primary btn-lg" id="cta-register">Register as Student</Link>
          <Link to="/login" className="btn btn-outline btn-lg" id="cta-login">Sign In</Link>
        </div>
      </section>

      <footer className="landing-footer">
        <p>© 2024 ACROCARE — Acropolis Institute of Technology &amp; Research, Indore</p>
      </footer>
    </div>
  );
}

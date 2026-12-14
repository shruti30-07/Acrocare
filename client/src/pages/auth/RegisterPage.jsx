/**
 * ACROCARE — Register Page (Student or Counsellor)
 */
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, FormField, Input, Alert } from '../../components/UI';

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Electronics & Communication',
  'Mechanical Engineering',
  'Civil Engineering',
  'Information Technology',
  'Electrical Engineering',
  'MBA',
  'MCA',
  'Other',
];

const SPECIALIZATIONS = [
  'Academic Stress & Anxiety',
  'Career Counselling',
  'Relationship & Family',
  'Depression & Mental Health',
  'Substance Abuse',
  'Grief & Loss',
  'General Counselling',
];

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState('student');
  const [form, setForm] = useState({
    name: '', email: '', password: '', confirm: '',
    // student
    enrollment_no: '', department: DEPARTMENTS[0], year_of_study: '',
    // counsellor
    specialization: SPECIALIZATIONS[0], bio: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) { setError('Passwords do not match'); return; }
    if (form.password.length < 8) { setError('Password must be at least 8 characters'); return; }
    setLoading(true);
    try {
      const payload = { name: form.name, email: form.email, password: form.password, role };
      if (role === 'student') {
        payload.enrollment_no = form.enrollment_no;
        payload.department = form.department;
        payload.year_of_study = form.year_of_study || undefined;
      } else {
        payload.specialization = form.specialization;
        payload.bio = form.bio;
      }
      await register(payload);
      navigate('/login', { state: { registered: true } });
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.errors?.[0]?.msg || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-panel auth-panel-wide">
        <div className="auth-brand">
          <div className="brand-mark">AC</div>
          <h1 className="auth-title">Create account</h1>
          <p className="auth-sub">Join ACROCARE as a {role}</p>
        </div>

        {/* Role toggle */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', background: 'var(--color-surface-alt, #f1f5f9)', borderRadius: '10px', padding: '4px' }}>
          {['student', 'counsellor'].map((r) => (
            <button
              key={r}
              type="button"
              id={`role-${r}`}
              onClick={() => setRole(r)}
              style={{
                flex: 1, padding: '0.5rem', border: 'none', borderRadius: '8px', cursor: 'pointer',
                fontWeight: 600, fontSize: '0.9rem', transition: 'all 0.2s',
                background: role === r ? 'var(--color-primary)' : 'transparent',
                color: role === r ? '#fff' : 'var(--color-text-muted)',
              }}
            >
              {r === 'student' ? '🎓 Student' : '👨‍⚕️ Counsellor'}
            </button>
          ))}
        </div>

        <Alert type="error" message={error} onClose={() => setError('')} />

        <form onSubmit={handleSubmit} className="auth-form auth-form-grid" noValidate>
          <FormField label="Full Name" required>
            <Input id="reg-name" placeholder="Your full name" value={form.name} onChange={set('name')} required autoComplete="name" />
          </FormField>

          <FormField label="Email Address" required>
            <Input id="reg-email" type="email" placeholder="you@acropolis.edu" value={form.email} onChange={set('email')} required autoComplete="email" />
          </FormField>

          {/* Student-only fields */}
          {role === 'student' && (
            <>
              <FormField label="Enrollment Number" required>
                <Input id="reg-enrollment" placeholder="0801CS211001" value={form.enrollment_no} onChange={set('enrollment_no')} required />
              </FormField>

              <FormField label="Department" required>
                <select id="reg-department" className="input" value={form.department} onChange={set('department')} required>
                  {DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}
                </select>
              </FormField>

              <FormField label="Year of Study">
                <select id="reg-year" className="input" value={form.year_of_study} onChange={set('year_of_study')}>
                  <option value="">Select year</option>
                  {[1,2,3,4,5,6].map((y) => <option key={y} value={y}>Year {y}</option>)}
                </select>
              </FormField>
            </>
          )}

          {/* Counsellor-only fields */}
          {role === 'counsellor' && (
            <>
              <FormField label="Specialization" required>
                <select id="reg-specialization" className="input" value={form.specialization} onChange={set('specialization')} required>
                  {SPECIALIZATIONS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </FormField>

              <FormField label="Bio / Introduction">
                <textarea
                  id="reg-bio"
                  className="input"
                  placeholder="Brief description of your experience and approach…"
                  value={form.bio}
                  onChange={set('bio')}
                  rows={3}
                  style={{ resize: 'vertical' }}
                />
              </FormField>
            </>
          )}

          <FormField label="Password" required>
            <Input id="reg-password" type="password" placeholder="Min. 8 characters" value={form.password} onChange={set('password')} required autoComplete="new-password" />
          </FormField>

          <FormField label="Confirm Password" required>
            <Input id="reg-confirm" type="password" placeholder="Repeat password" value={form.confirm} onChange={set('confirm')} required autoComplete="new-password" />
          </FormField>

          <div className="form-full-row">
            <Button id="reg-submit" type="submit" variant="primary" size="lg" loading={loading} className="w-full">
              Create {role === 'student' ? 'Student' : 'Counsellor'} Account
            </Button>
          </div>
        </form>

        <p className="auth-footer">
          Already have an account?{' '}
          <Link to="/login" className="auth-link" id="reg-login-link">Sign in</Link>
        </p>
      </div>

      <div className="auth-visual" aria-hidden="true">
        <div className="auth-visual-content">
          <div className="visual-quote">"Seeking support is a sign of strength, not weakness."</div>
          <div className="visual-brand">ACROCARE</div>
        </div>
      </div>
    </div>
  );
}

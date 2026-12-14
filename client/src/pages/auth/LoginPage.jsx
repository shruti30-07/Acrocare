/**
 * ACROCARE — Login Page
 */
import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Button, FormField, Input, Alert } from '../../components/UI';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || null;

  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(form.email, form.password);
      const dest = from || `/${user.role}`;
      navigate(dest, { replace: true });
    } catch (err) {
      const apiError = err.response?.data?.error;
      const status = err.response?.status;
      if (apiError) {
        setError(apiError);
      } else if (!err.response || status >= 500) {
        setError('Unable to reach server. Please ensure the backend API is running.');
      } else {
        setError('Invalid email or password');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="auth-brand">
          <div className="brand-mark">AC</div>
          <h1 className="auth-title">Welcome back</h1>
          <p className="auth-sub">Sign in to your ACROCARE account</p>
        </div>

        <Alert type="error" message={error} onClose={() => setError('')} />

        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          <FormField label="Email address" required>
            <Input
              id="login-email"
              type="email"
              placeholder="you@acropolis.edu"
              value={form.email}
              onChange={set('email')}
              autoComplete="email"
              required
            />
          </FormField>

          <FormField label="Password" required>
            <Input
              id="login-password"
              type="password"
              placeholder="••••••••"
              value={form.password}
              onChange={set('password')}
              autoComplete="current-password"
              required
            />
          </FormField>

          <Button id="login-submit" type="submit" variant="primary" size="lg" loading={loading} className="w-full">
            Sign In
          </Button>
        </form>

        <p className="auth-footer">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="auth-link" id="login-register-link">Register here</Link>
        </p>

        {/* Demo credentials helper */}
        <div className="demo-creds">
          <p><strong>Demo credentials:</strong></p>
          <code>admin@acrocare.edu / Admin@123456</code><br />
          <code>dr.sharma@acrocare.edu / Counsellor@123456</code><br />
          <code>student1@acrocare.edu / Student@123456</code>
        </div>
      </div>

      <div className="auth-visual" aria-hidden="true">
        <div className="auth-visual-content">
          <div className="visual-quote">"Mental wellness is the foundation of academic excellence."</div>
          <div className="visual-brand">ACROCARE</div>
        </div>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Field } from './Field';

type Errors = Partial<Record<'username' | 'password', string>>;

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'The username or password is incorrect.',
  admin_use_cms: 'Administrators sign in to the CMS directly, not here.',
};

/**
 * Sign-in form (S10, AC-S10-01). Posts to the BFF, which sets the httpOnly session cookie;
 * then a full navigation to `next`, so the header and pages render for the user. On
 * failure the username is kept and the error is announced (role="alert").
 */
export function LoginForm({ next }: { next: string }) {
  const [errors, setErrors] = useState<Errors>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const values = {
      username: String(data.get('username') ?? '').trim(),
      password: String(data.get('password') ?? ''),
    };
    const found: Errors = {};
    if (!values.username) found.username = 'Enter your username';
    if (!values.password) found.password = 'Enter your password';
    setErrors(found);
    if (found.username || found.password) {
      setAlert(null);
      document.getElementById(found.username ? 'username' : 'password')?.focus();
      return;
    }
    setBusy(true);
    setAlert(null);
    // Mask the password again before it leaves the page (browsers only offer to save masked fields).
    setShowPassword(false);
    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (res.ok) {
        window.location.assign(next);
        return;
      }
      const body = (await res.json().catch(() => null)) as {
        error?: { code?: string; message?: string };
      } | null;
      const code = body?.error?.code ?? '';
      setAlert(
        MESSAGES[code] ??
          (res.status >= 500
            ? 'Signing in is not possible right now. Try again in a minute.'
            : (body?.error?.message ?? 'Sign-in failed.')),
      );
      const pw = document.getElementById('password');
      if (pw instanceof HTMLInputElement) pw.value = '';
      setBusy(false);
    } catch {
      setAlert('Signing in is not possible right now. Check your connection and try again.');
      setBusy(false);
    }
  }

  return (
    <form className="vf-form kh-form" noValidate onSubmit={onSubmit}>
      <div id="login-alert" role="alert" className={alert ? 'kh-alert kh-alert--error' : undefined}>
        {alert && <p>{alert}</p>}
      </div>
      <Field
        id="username"
        name="username"
        label="Username"
        autoComplete="username"
        error={errors.username}
      />
      <Field
        id="password"
        name="password"
        type={showPassword ? 'text' : 'password'}
        label="Password"
        autoComplete="current-password"
        error={errors.password}
      />
      <div className="vf-form__item vf-form__item--checkbox kh-show-password">
        <input
          type="checkbox"
          id="show-password"
          className="vf-form__checkbox"
          checked={showPassword}
          onChange={(e) => setShowPassword(e.target.checked)}
          aria-controls="password"
        />
        <label htmlFor="show-password" className="vf-form__label">
          Show password
        </label>
      </div>
      <button
        type="submit"
        className="vf-button vf-button--primary"
        disabled={busy}
        aria-disabled={busy}
      >
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { X, Mail, LockKeyhole, User, Store } from 'lucide-react';
import { UserRole } from '../../types';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { requestPushPermission } from '../../lib/pushNotifications';

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: {
        sitekey: string;
        callback: (token: string) => void;
        'expired-callback': () => void;
        'error-callback': () => void;
      }) => string;
      remove: (widgetId: string) => void;
      reset: (widgetId: string) => void;
    };
  }
}

export type AuthModalMode = 'signin' | 'signup' | 'reset' | 'updatePassword';

interface AuthModalProps {
  isOpen: boolean;
  mode: AuthModalMode;
  onClose: () => void;
}

interface PendingSignup {
  role: 'customer' | 'vendor';
  notificationsOptIn: boolean;
}

const PENDING_SIGNUP_KEY = 'sagala_pending_signup';

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, mode: initialMode, onClose }) => {
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [role, setRole] = useState<'customer' | 'vendor'>('customer');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notificationsOptIn, setNotificationsOptIn] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const captchaContainer = useRef<HTMLDivElement>(null);
  const captchaWidgetId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMessage('');
      setNotice('');
    }
  }, [initialMode, isOpen]);

  useEffect(() => {
    const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
    if (!isOpen || !siteKey || mode === 'updatePassword' || !captchaContainer.current) return;

    let widgetId: string | null = null;
    const renderCaptcha = () => {
      if (!captchaContainer.current || !window.turnstile || widgetId) return;
      widgetId = window.turnstile.render(captchaContainer.current, {
        sitekey: siteKey,
        callback: setCaptchaToken,
        'expired-callback': () => setCaptchaToken(''),
        'error-callback': () => setCaptchaToken('')
      });
      captchaWidgetId.current = widgetId;
    };

    let script = document.querySelector<HTMLScriptElement>('script[data-sagala-turnstile]');
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.sagalaTurnstile = 'true';
      document.head.appendChild(script);
    }
    script.addEventListener('load', renderCaptcha);
    renderCaptcha();

    return () => {
      script?.removeEventListener('load', renderCaptcha);
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
      captchaWidgetId.current = null;
      setCaptchaToken('');
    };
  }, [isOpen, mode]);

  const resetCaptcha = () => {
    setCaptchaToken('');
    if (captchaWidgetId.current && window.turnstile) {
      window.turnstile.reset(captchaWidgetId.current);
    }
  };

  if (!isOpen) return null;

  const promptForPushPermission = async () => {
    if (!notificationsOptIn) return;
    try {
      await requestPushPermission();
    } catch {
      // Push permission failure should not block account creation or sign-in.
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage('');
    setNotice('');
    if (!isSupabaseConfigured() || !supabase) {
      setErrorMessage('Authentication is not configured yet. Add the Supabase URL and publishable key to .env.');
      return;
    }
    if (import.meta.env.VITE_TURNSTILE_SITE_KEY && mode !== 'updatePassword' && !captchaToken) {
      setErrorMessage('Complete the CAPTCHA before continuing.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'reset') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
          redirectTo: window.location.origin,
          captchaToken: captchaToken || undefined
        });
        if (error) {
          resetCaptcha();
          setErrorMessage('Could not send a reset email. Wait a moment and try again.');
          return;
        }
        setNotice('If an account matches that email, password reset instructions will arrive shortly.');
        return;
      }

      if (mode === 'updatePassword') {
        if (password.length < 8) {
          setErrorMessage('Use a password with at least 8 characters.');
          return;
        }
        const { error } = await supabase.auth.updateUser({ password });
        if (error) {
          setErrorMessage('Could not update your password. Request a new reset link and try again.');
          return;
        }
        setNotice('Your password has been updated.');
        window.history.replaceState(null, '', window.location.pathname);
        return;
      }

      if (mode === 'signup') {
        if (name.trim().length < 1 || name.trim().length > 80) {
          setErrorMessage('Enter a name between 1 and 80 characters.');
          return;
        }
        if (password.length < 8) {
          setErrorMessage('Use a password with at least 8 characters.');
          return;
        }
        await promptForPushPermission();
        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              name: name.trim(),
              signup_role: role,
              notifications_opt_in: notificationsOptIn
            },
            captchaToken: captchaToken || undefined
          }
        });
        if (error) {
          resetCaptcha();
          setErrorMessage(
            error.message.toLowerCase().includes('captcha')
              ? 'CAPTCHA verification failed. Complete the check and try again.'
              : 'Unable to create the account. Check the details and try again.'
          );
          return;
        }
        if (data.session) {
          setNotice(role === 'vendor'
            ? 'Account created. Vendor access is pending admin approval.'
            : 'Account created successfully.');
        } else {
          setNotice('Check your email for a confirmation link to finish creating your account.');
        }
        setPassword('');
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
        options: { captchaToken: captchaToken || undefined }
      });
      if (error) {
        resetCaptcha();
        setErrorMessage(
          error.message.toLowerCase().includes('captcha')
            ? 'CAPTCHA verification failed. Complete the check and try again.'
            : error.message.toLowerCase().includes('email not confirmed')
            ? 'Please confirm your email using the link we sent before signing in.'
            : 'Email or password is incorrect.'
        );
        return;
      }
      setPassword('');
      onClose();
    } catch {
      setErrorMessage('The request could not be completed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage('');
    setNotice('');
    if (!isSupabaseConfigured() || !supabase) {
      setErrorMessage('Authentication is not configured yet. Add the Supabase URL and publishable key to .env.');
      return;
    }

    setBusy(true);
    try {
      await promptForPushPermission();
      const pendingSignup: PendingSignup = { role, notificationsOptIn };
      sessionStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify(pendingSignup));
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: { prompt: 'select_account' }
        }
      });
      if (error) {
        resetCaptcha();
        sessionStorage.removeItem(PENDING_SIGNUP_KEY);
        setErrorMessage('Google sign-in is unavailable. Please try email sign-in or try again later.');
      }
    } catch {
      setErrorMessage('Google sign-in is unavailable. Please try again later.');
    } finally {
      setBusy(false);
    }
  };

  const heading = mode === 'signup'
    ? 'Create your SAGALA account'
    : mode === 'reset'
    ? 'Reset your password'
    : mode === 'updatePassword'
    ? 'Choose a new password'
    : 'Welcome back';

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setErrorMessage('');
    setNotice('');
  };

  const availableRoles: Array<{ value: UserRole; label: string; icon: typeof User }> = [
    { value: 'customer', label: 'Customer', icon: User },
    { value: 'vendor', label: 'Shop vendor', icon: Store }
  ];

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-7"
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-modal-title" className="text-xl font-extrabold text-brand-deep">{heading}</h2>
            <p className="mt-1 text-sm text-slate-500">
              {mode === 'signup'
                ? 'Create an account to save shops and offers.'
                : mode === 'reset'
                ? 'We’ll email you a secure password reset link.'
                : mode === 'updatePassword'
                ? 'Use a new password with at least 8 characters.'
                : 'Sign in to sync your account across devices.'}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode !== 'reset' && mode !== 'updatePassword' && (
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <span className="font-black text-brand-primary">G</span>
            Continue with Google
          </button>
        )}

        {mode !== 'reset' && mode !== 'updatePassword' && (
          <div className="mb-4 rounded-xl border border-slate-200 p-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              {mode === 'signup' ? 'I am joining as' : 'For a new Google account'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {availableRoles.map(({ value, label, icon: Icon }) => (
                <button
                  type="button"
                  key={value}
                  onClick={() => setRole(value as 'customer' | 'vendor')}
                  className={`flex items-center justify-center gap-2 rounded-lg border px-2 py-2 text-sm font-semibold ${
                    role === value ? 'border-brand-primary bg-brand-light text-brand-primary' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
            {role === 'vendor' && (
              <p className="mt-2 text-xs text-amber-700">Vendor tools unlock after admin approval.</p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <label className="block text-sm font-semibold text-slate-700">
              Name
              <span className="relative mt-1 block">
                <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm focus:border-brand-primary focus:outline-none"
                  placeholder="Your name"
                />
              </span>
            </label>
          )}

            {import.meta.env.VITE_TURNSTILE_SITE_KEY && mode !== 'updatePassword' && (
              <div ref={captchaContainer} className="flex min-h-[65px] justify-center" />
            )}

          {mode !== 'updatePassword' && (
            <label className="block text-sm font-semibold text-slate-700">
              Email
              <span className="relative mt-1 block">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm focus:border-brand-primary focus:outline-none"
                  placeholder="you@example.com"
                />
              </span>
            </label>
          )}

          {mode !== 'reset' && (
            <label className="block text-sm font-semibold text-slate-700">
              {mode === 'updatePassword' ? 'New password' : 'Password'}
              <span className="relative mt-1 block">
                <LockKeyhole className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  required
                  type="password"
                  minLength={8}
                  autoComplete={mode === 'signup' ? 'new-password' : mode === 'updatePassword' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm focus:border-brand-primary focus:outline-none"
                  placeholder="At least 8 characters"
                />
              </span>
            </label>
          )}

          {(mode === 'signup' || mode === 'signin') && (
            <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={notificationsOptIn}
                onChange={(event) => setNotificationsOptIn(event.target.checked)}
                className="mt-0.5 accent-brand-primary"
              />
              <span>
                Get offers and updates from us?
                {mode === 'signin' && <span className="block text-xs text-slate-500">For new Google accounts; existing accounts can change this in Profile.</span>}
              </span>
            </label>
          )}

          {errorMessage && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}
          {notice && (
            <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 space-y-2">
              <p>{notice}</p>
              {(mode === 'signup' || mode === 'updatePassword') && (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  Continue
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-brand-primary px-4 py-3 text-sm font-bold text-white hover:bg-brand-deep disabled:opacity-60"
          >
            {busy
              ? 'Please wait…'
              : mode === 'signup'
              ? 'Create account'
              : mode === 'reset'
              ? 'Send reset link'
              : mode === 'updatePassword'
              ? 'Update password'
              : 'Sign in'}
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
          {mode === 'signin' && (
            <>
              <button type="button" onClick={() => switchMode('reset')} className="font-semibold text-brand-primary hover:underline">
                Forgot password?
              </button>
              <button type="button" onClick={() => switchMode('signup')} className="font-semibold text-brand-primary hover:underline">
                Create account
              </button>
            </>
          )}
          {(mode === 'signup' || mode === 'reset') && (
            <button type="button" onClick={() => switchMode('signin')} className="font-semibold text-brand-primary hover:underline">
              Back to sign in
            </button>
          )}
        </div>
      </section>
    </div>
  );
};

import React, { useState } from 'react';
import { Bell, Send, Users } from 'lucide-react';
import { supabase } from '../../lib/supabase';

type Audience = 'everyone' | 'customers' | 'vendors';

const drafts: Record<Exclude<Audience, 'everyone'>, { title: string; body: string }> = {
  customers: {
    title: 'SAGALA update',
    body: 'sagalai oda service venuma? Pudhu offers unga pakkathula!'
  },
  vendors: {
    title: 'Vendor update',
    body: 'Add your latest offer to reach more shoppers in Madurai.'
  }
};

export const AdminNotificationsPanel: React.FC = () => {
  const [audience, setAudience] = useState<Audience>('customers');
  const [title, setTitle] = useState(drafts.customers.title);
  const [body, setBody] = useState(drafts.customers.body);
  const [reviewing, setReviewing] = useState(false);
  const [requestId, setRequestId] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const selectAudience = (nextAudience: Audience) => {
    setAudience(nextAudience);
    if (nextAudience !== 'everyone') {
      setTitle(drafts[nextAudience].title);
      setBody(drafts[nextAudience].body);
    }
    setReviewing(false);
    setRequestId('');
  };

  const beginReview = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage('');
    setMessage('');
    if (!title.trim() || title.trim().length > 100 || !body.trim() || body.trim().length > 500) {
      setErrorMessage('Title must be 1–100 characters and message must be 1–500 characters.');
      return;
    }
    setRequestId(crypto.randomUUID());
    setReviewing(true);
  };

  const sendNotification = async () => {
    if (!supabase || !requestId) {
      setErrorMessage('Supabase is not configured. This notification was not sent.');
      return;
    }
    setBusy(true);
    setErrorMessage('');
    setMessage('');
    const { data, error } = await supabase.functions.invoke('send-notification', {
      body: {
        id: requestId,
        audience,
        title: title.trim(),
        body: body.trim()
      }
    });
    setBusy(false);
    if (error) {
      let detail = '';
      try {
        const context = (error as { context?: Response }).context;
        if (context && typeof context.json === 'function') {
          const parsed = await context.json() as { error?: string };
          if (typeof parsed?.error === 'string') detail = parsed.error;
        }
      } catch {
        // Ignore parse failures and keep safe default.
      }
      setErrorMessage(
        detail
          ? `${detail} Retry using the same confirmation if needed.`
          : 'Notification was not confirmed as sent. Retry using the same confirmation.'
      );
      return;
    }
    const recipients = typeof data?.recipientCount === 'number' ? data.recipientCount : 0;
    const pushAttempted = typeof data?.pushAttempted === 'number' ? data.pushAttempted : 0;
    setMessage(
      `Notification sent to ${recipients} opted-in account${recipients === 1 ? '' : 's'}${
        pushAttempted > 0 ? ` (${pushAttempted} browser push${pushAttempted === 1 ? '' : 'es'} queued)` : ''
      }.`
    );
    setReviewing(false);
    setRequestId('');
  };

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-4 shadow-card">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-light text-brand-primary">
          <Bell className="h-5 w-5" />
        </div>
        <div>
          <h3 className="font-extrabold text-sm text-brand-deep">Send a notification</h3>
          <p className="text-xs text-slate-500">Only opted-in users are included.</p>
        </div>
      </div>

      <form onSubmit={beginReview} className="space-y-3">
        <label className="block text-xs font-bold text-slate-600">
          Audience
          <select
            value={audience}
            onChange={(event) => selectAudience(event.target.value as Audience)}
            disabled={reviewing || busy}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800"
          >
            <option value="everyone">Everyone (opted-in accounts)</option>
            <option value="customers">Customers</option>
            <option value="vendors">Vendors</option>
          </select>
        </label>

        <label className="block text-xs font-bold text-slate-600">
          Title
          <input
            required
            maxLength={100}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            disabled={reviewing || busy}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium"
          />
        </label>

        <label className="block text-xs font-bold text-slate-600">
          Message
          <textarea
            required
            maxLength={500}
            rows={3}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            disabled={reviewing || busy}
            className="mt-1 w-full resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-medium"
          />
        </label>

        {!reviewing ? (
          <button type="submit" className="flex items-center gap-2 rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-brand-deep">
            <Users className="h-4 w-4" />
            Preview notification
          </button>
        ) : (
          <div className="rounded-xl border border-brand-primary/20 bg-brand-light p-4">
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-brand-primary">Preview</p>
            <h4 className="font-bold text-slate-900">{title.trim()}</h4>
            <p className="mt-1 text-sm text-slate-700">{body.trim()}</p>
            <p className="mt-3 text-xs text-slate-600">Audience: {audience === 'everyone' ? 'Everyone opted in' : audience}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendNotification()}
                className="flex items-center gap-2 rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {busy ? 'Sending…' : 'Confirm and send'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setReviewing(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700"
              >
                Edit
              </button>
            </div>
          </div>
        )}
      </form>

      {errorMessage && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{errorMessage}</p>}
      {message && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
    </section>
  );
};

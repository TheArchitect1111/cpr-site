'use client';

import { useState, type FormEvent } from 'react';
import { CPR_INTERESTS } from '@/lib/cpr-parent-inquiry';

export default function ParentInquiryForm({ enabled }: { enabled: boolean }) {
  const [state, setState] = useState<'idle' | 'sending' | 'saved' | 'error'>('idle');
  const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === 'sending') return;
    const f = new FormData(e.currentTarget);
    setState('sending');
    try {
      const res = await fetch('/api/cpr-campaign/inquiry', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guardianName: f.get('guardianName'), email: f.get('email'), phone: f.get('phone'),
          graduationYear: f.get('graduationYear'), interest: f.get('interest'),
          guardianConsent: f.get('guardianConsent') === 'on', marketingOptIn: f.get('marketingOptIn') === 'on',
          website: f.get('website'),
        }),
      });
      const result = await res.json();
      if (!res.ok || !result.ok) throw new Error(result.error || 'Unable to submit your inquiry.');
      setState('saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your inquiry.'); setState('error');
    }
  }
  return <section className="cw-inquiry" id="parent-inquiry" aria-labelledby="cw-inquiry-title">
    <h2 id="cw-inquiry-title">Parents: take the first step.</h2>
    {state === 'saved' ? <p role="status">Thank you. Your inquiry was received. <a href="/apply?utm_source=cpr_qr&utm_campaign=street_anthem">Continue to the application</a>.</p>
    : !enabled ? <p>Contact <a href="mailto:mikecprglobal@mississaugamagic.com">Coach Mike</a> directly while online inquiries are unavailable.</p>
    : <form onSubmit={submit}>
      <p>Request recruiting information. No payment is required to send an inquiry.</p>
      <label>Parent or guardian name<input name="guardianName" autoComplete="name" required maxLength={80}/></label>
      <label>Parent email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
      <label>Phone (optional)<input name="phone" type="tel" autoComplete="tel" maxLength={30}/></label>
      <label>Athlete graduation year (optional)<input name="graduationYear" inputMode="numeric" pattern="20[2-4][0-9]" maxLength={4}/></label>
      <label>What are you interested in?<select name="interest" required defaultValue=""><option value="" disabled>Select an interest</option>{CPR_INTERESTS.map(i => <option key={i}>{i}</option>)}</select></label>
      <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off"/></div>
      <label className="cw-check"><input name="guardianConsent" type="checkbox" required/>I am a parent or legal guardian aged 18 or older, and I authorize CPR to use my contact information to respond to this inquiry.</label>
      <label className="cw-check"><input name="marketingOptIn" type="checkbox"/>Optional: I would also like recruiting updates by email. I can opt out at any time.</label>
      <p className="cw-note">Please do not submit an athlete's name, birth date or other sensitive information. CPR uses these details to respond to your request; contact Coach Mike to request removal.</p>
      {state === 'error' && <p role="alert">{error}</p>}
      <button type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Request recruiting information'}</button>
    </form>}
  </section>;
}

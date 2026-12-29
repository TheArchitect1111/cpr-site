import { NextRequest, NextResponse } from 'next/server';
import { createHmac } from 'node:crypto';
import { getAdminSessionSecret } from '@/lib/admin-session-secret';
import { sendEmail, emailPage } from '@/lib/email';
import { CPR_QR_CAMPAIGN, CPR_INQUIRY_CONSENT_VERSION, validateParentInquiry } from '@/lib/cpr-parent-inquiry';

export const runtime = 'nodejs';
const url = 'https://api.airtable.com/v0/appvVr6MVrJvEY0YJ/tblMUza0Z4ank8w1X';
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c);

export async function POST(req: NextRequest) {
  // Keep provider writes disabled in preview and until production acceptance explicitly enables this feature.
  const secret = getAdminSessionSecret();
  const token = process.env.AIRTABLE_TOKEN;
  if (process.env.VERCEL_ENV !== 'production' || process.env.CPR_QR_INQUIRY_ENABLED !== 'true' || !secret || !token) {
    return NextResponse.json({ error: 'Online inquiries are not available right now. Please contact CPR directly.' }, { status: 503 });
  }
  if (req.headers.get('origin') !== req.nextUrl.origin || !req.headers.get('content-type')?.startsWith('application/json')) {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 403 });
  }
  try {
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 4096) return NextResponse.json({ error: 'Request too large.' }, { status: 413 });
    const data = validateParentInquiry(JSON.parse(raw));
    if (!data) return NextResponse.json({ error: 'Please enter valid parent contact details and confirm consent.' }, { status: 400 });
    const headers = { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
    const key = createHmac('sha256', secret).update('cpr-qr-v1:' + data.email).digest('hex');
    const search = new URLSearchParams({ maxRecords: '1', filterByFormula: "{Inquiry Key}='" + key + "'" });
    const lookup = await fetch(url + '?' + search, { headers, cache: 'no-store' });
    if (!lookup.ok) throw new Error('lookup failed');
    const previous = await lookup.json() as { records: { id: string }[] };
    if (previous.records?.length) {
      // Do not reveal whether a contact exists or resubscribe an opted-out parent.
      return NextResponse.json({ ok: true });
    }
    const saved = await fetch(url, {
      method: 'PATCH', headers, body: JSON.stringify({
        performUpsert: { fieldsToMergeOn: ['Inquiry Key'] },
        records: [{ fields: {
          'Inquiry Key': key, Campaign: CPR_QR_CAMPAIGN, 'Guardian Name': data.guardianName,
          Email: data.email, ...(data.phone ? { Phone: data.phone } : {}),
          ...(data.graduationYear ? { 'Graduation Year': data.graduationYear } : {}),
          Interest: data.interest, 'Consent Version': CPR_INQUIRY_CONSENT_VERSION,
          'Marketing Opt In': data.marketingOptIn, 'Submitted At': new Date().toISOString(),
        } }]
      })
    });
    if (!saved.ok) throw new Error('save failed');
    const receipt = await saved.json() as { createdRecords?: string[]; records?: { id: string }[] };
    const id = receipt.records?.[0]?.id;
    if (!id) throw new Error('missing save receipt');
    if (!receipt.createdRecords?.includes(id)) return NextResponse.json({ ok: true });
    // Emails only after a durable write; no sensitive athlete information in messages.
    const notify = await Promise.allSettled([
      sendEmail({ to: 'mikecprglobal@mississaugamagic.com', subject: 'New CPR campaign parent inquiry',
        idempotencyKey: 'cpr-qr-coach-' + id,
        html: emailPage('New parent inquiry', '<p>Parent: ' + escapeHtml(data.guardianName) + '</p><p>Email: ' + escapeHtml(data.email) + '</p><p>Interest: ' + escapeHtml(data.interest) + '</p><p>Review the CPR Campaign Parent Inquiries table.</p>') }),
      sendEmail({ to: data.email, subject: 'Your CPR recruiting inquiry', idempotencyKey: 'cpr-qr-parent-' + id,
        html: emailPage('Thank you for contacting CPR', '<p>We received your inquiry. CPR will review your request.</p><p><a href="https://www.cprglobalsports.com/apply">Explore the player application</a></p><p>The standard profile creation fee is $100 unless an approved complimentary code applies.</p>') }),
    ]);
    const fields: Record<string, string> = { Status: 'New' };
    if (notify[0].status === 'fulfilled' && notify[0].value.id) fields['Coach Notification ID'] = notify[0].value.id;
    if (notify[1].status === 'fulfilled' && notify[1].value.id) fields['Confirmation ID'] = notify[1].value.id;
    const updated = await fetch(url + '/' + id, { method: 'PATCH', headers, body: JSON.stringify({ fields }) }).catch(() => null);
    if (!updated?.ok || notify.some(n => n.status === 'rejected')) console.error('CPR QR inquiry requires notification reconciliation', id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Unable to process your inquiry. Please try again or contact CPR directly.' }, { status: 503 });
  }
}

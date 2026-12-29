import 'server-only';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { getAdminSessionSecret } from '@/lib/admin-session-secret';

export const engagementEvents = ['visit', 'play', 'complete', 'apply', 'inquiry'] as const;
export type EngagementEvent = typeof engagementEvents[number];
type Source = 'qr' | 'direct';
const ENDPOINT = 'https://api.airtable.com/v0/appvVr6MVrJvEY0YJ/tblskd5rrCqrysK25';

function sign(value: string, secret: string) {
  return createHmac('sha256', secret).update('cpr-qr-engagement-v1:' + value).digest('base64url');
}
export function engagementEnabled() {
  return process.env.VERCEL_ENV === 'production' && process.env.CPR_QR_ENGAGEMENT_ENABLED === 'true' &&
    Boolean(process.env.AIRTABLE_TOKEN && getAdminSessionSecret());
}
export function newEngagementToken(source: Source) {
  const secret = getAdminSessionSecret();
  if (!secret || !engagementEnabled()) return null;
  const body = Buffer.from(JSON.stringify({ id: randomUUID(), source, exp: Date.now() + 3600000 })).toString('base64url');
  return body + '.' + sign(body, secret);
}
function parseToken(token: string) {
  const secret = getAdminSessionSecret();
  if (!secret || token.length > 512) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  const expected = sign(body, secret);
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as { id: string; source: Source; exp: number };
    return /^[0-9a-f-]{36}$/.test(p.id) && ['qr', 'direct'].includes(p.source) &&
      Number.isFinite(p.exp) && p.exp >= Date.now() && p.exp <= Date.now() + 3600000 ? p : null;
  } catch { return null; }
}
export async function recordEngagement(token: string, event: string) {
  if (!engagementEnabled() || !engagementEvents.some(e => e === event)) return false;
  const p = parseToken(token);
  if (!p) return false;
  const res = await fetch(ENDPOINT, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + process.env.AIRTABLE_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ performUpsert: { fieldsToMergeOn: ['Event Key'] }, records: [{ fields: {
      'Event Key': p.id + ':' + event, Campaign: 'street_anthem', Event: event, Source: p.source,
      Day: new Date(p.exp - 3600000).toISOString().slice(0, 10),
    } }] }),
  });
  if (!res.ok) throw new Error('engagement write failed');
  return true;
}
export async function readEngagement() {
  if (!engagementEnabled()) return null;
  const counts = { visit: 0, play: 0, complete: 0, apply: 0, inquiry: 0, qrVisits: 0 };
  let offset: string | undefined;
  do {
    const q = new URLSearchParams({ filterByFormula: "{Campaign}='street_anthem'", pageSize: '100' });
    q.append('fields[]', 'Event'); q.append('fields[]', 'Source');
    if (offset) q.set('offset', offset);
    const res = await fetch(ENDPOINT + '?' + q, { headers: { Authorization: 'Bearer ' + process.env.AIRTABLE_TOKEN }, cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json() as { records?: { fields: { Event?: string; Source?: string } }[]; offset?: string };
    if (!Array.isArray(data.records)) return null;
    for (const row of data.records) {
      const event = engagementEvents.find(e => e === row.fields.Event);
      if (event) counts[event]++;
      if (event === 'visit' && row.fields.Source === 'qr') counts.qrVisits++;
    }
    offset = data.offset;
  } while (offset);
  return counts;
}

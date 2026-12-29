import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getAdminSessionSecret } from '@/lib/admin-session-secret';
import { emailPage, sendEmail } from '@/lib/email';

const ENDPOINT = 'https://api.airtable.com/v0/appvVr6MVrJvEY0YJ/tblMUza0Z4ank8w1X';
const COACH = 'mikecprglobal@mississaugamagic.com';
const SITE = 'https://www.cprglobalsports.com';
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c] || c);
type Row = { id: string; fields: Record<string, unknown> };
const day = 86400000;
const str = (v: unknown) => typeof v === 'string' ? v : '';
const validId = (v: string) => /^rec[A-Za-z0-9]{14}$/.test(v);
function headers() { return { Authorization: 'Bearer ' + process.env.AIRTABLE_TOKEN, 'Content-Type':'application/json' }; }
function signature(id: string) {
  const secret = getAdminSessionSecret();
  return secret && validId(id) ? createHmac('sha256', secret).update('cpr-qr-unsubscribe-v1:' + id).digest('base64url') : '';
}
export function validUnsubscribe(id: string, supplied: string) {
  const expected = signature(id);
  return Boolean(expected && supplied.length === expected.length && timingSafeEqual(Buffer.from(supplied), Buffer.from(expected)));
}
export async function optOut(id: string, token: string) {
  if (process.env.VERCEL_ENV !== 'production' || !process.env.AIRTABLE_TOKEN || !validUnsubscribe(id, token)) return false;
  const res = await fetch(ENDPOINT + '/' + id, { method:'PATCH', headers:headers(), body:JSON.stringify({fields:{'Marketing Opt Out':true,'Marketing Opt Out At':new Date().toISOString()}}) });
  return res.ok;
}
export function followupEnabled() {
  return process.env.VERCEL_ENV === 'production' && process.env.CPR_QR_FOLLOWUP_ENABLED === 'true' &&
    Boolean(getAdminSessionSecret() && process.env.AIRTABLE_TOKEN && process.env.RESEND_API_KEY && process.env.CRON_SECRET && process.env.CPR_QR_MAILING_ADDRESS?.trim());
}
export function dueActions(fields: Record<string, unknown>, now = Date.now()) {
  const age = now - Date.parse(str(fields['Submitted At']));
  const status = str(fields.Status) || 'New';
  if (!Number.isFinite(age) || age < day || !['New','Contacted'].includes(status)) return [];
  const actions: ('reminder'|'day3'|'day7')[] = [];
  if (status === 'New' && !fields['Coach 24h Reminder ID']) actions.push('reminder');
  if (fields['Marketing Opt In'] === true && fields['Marketing Opt Out'] !== true) {
    if (age >= 7*day && !fields['Day 7 Email ID']) actions.push('day7');
    else if (age >= 3*day && age < 7*day && !fields['Day 3 Email ID']) actions.push('day3');
  }
  return actions;
}
export async function runFollowup() {
  if (!followupEnabled()) throw new Error('followup disabled');
  let offset: string | undefined;
  const rows: Row[] = [];
  // Fetch only pending inquiries, not all athlete or customer records.
  do {
    const q = new URLSearchParams({pageSize:'100',filterByFormula:"AND({Campaign}='street_anthem',OR({Status}='New',{Status}='Contacted',{Status}=''))"});
    if (offset) q.set('offset',offset);
    const res = await fetch(ENDPOINT+'?'+q,{headers:headers(),cache:'no-store'});
    if(!res.ok) throw new Error('followup list failed');
    const data = await res.json() as {records: Row[];offset?:string};
    rows.push(...data.records);
    offset=data.offset;
  } while(offset);
  let accepted=0, failed=0, attempted=0;
  for(const row of rows) {
    if(attempted>=20) break;
    if(!validId(row.id)||!dueActions(row.fields).length) continue;
    try {
      const fresh=await fetch(ENDPOINT+'/'+row.id,{headers:headers(),cache:'no-store'});
      if(!fresh.ok) { failed++; continue; }
      const current=await fresh.json() as Row;
      const email=str(current.fields.Email);
      const unsubscribe=SITE+'/cpr-unsubscribe?id='+row.id+'&token='+encodeURIComponent(signature(row.id));
      for(const action of dueActions(current.fields)) {
        if(attempted>=20) break;
        attempted++;
        try {
          const field=action==='reminder'?'Coach 24h Reminder ID':action==='day3'?'Day 3 Email ID':'Day 7 Email ID';
          const marketing=action!=='reminder';
          if(marketing && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) { failed++; continue; }
          const title=action==='reminder'?'CPR parent inquiry: follow-up due':action==='day3'?'Explore the CPR recruiting journey':'Ready to take the next step with CPR?';
          const body=action==='reminder'
            ? '<p>A parent inquiry has been waiting for follow-up. Please review the CPR Campaign Parent Inquiries table.</p>'
            : (action==='day3'?'<p>Explore CPR programs, family testimonials and athlete stories on the <a href="'+SITE+'">CPR website</a>.</p>':'<p>If your family is ready, you can <a href="'+SITE+'/apply?utm_source=cpr_qr&utm_campaign=street_anthem">start the player application</a>. Standard profile creation fee: $100 unless an approved complimentary code applies.</p>')+
            '<p>CPR Global Prospects · '+escape(process.env.CPR_QR_MAILING_ADDRESS!.trim())+'</p><p><a href="'+unsubscribe+'">Unsubscribe from recruiting updates</a></p>';
          const sent=await sendEmail({to:marketing?email:COACH,subject:title,idempotencyKey:'cpr-qr-'+action+'-'+row.id,html:emailPage(title,body)});
          if(!sent.id) { failed++;continue; }
          const updated=await fetch(ENDPOINT+'/'+row.id,{method:'PATCH',headers:headers(),body:JSON.stringify({fields:{[field]:sent.id}})});
          if(updated.ok) accepted++; else failed++;
        } catch { failed++; }
      }
    } catch { failed++; }
  }
  return {attempted,accepted,failed};
}

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyAdminSession } from '@/lib/admin-auth';
import { readEngagement } from '@/lib/cpr-qr-engagement';
import '../admin.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'CPR QR Campaign | Admin', robots: { index: false, follow: false } };

type Lead = { fields: Record<string, unknown> };
async function readCampaign() {
  const token = process.env.AIRTABLE_TOKEN;
  if (!token || process.env.VERCEL_ENV !== 'production') return null;
  const rows: Lead[] = [];
  let offset: string | undefined;
  do {
    const q = new URLSearchParams({ filterByFormula: "{Campaign}='street_anthem'", pageSize: '100' });
    for (const field of ['Status', 'Coach Notification ID', 'Confirmation ID', 'Marketing Opt In', 'Marketing Opt Out']) q.append('fields[]', field);
    if (offset) q.set('offset', offset);
    const res = await fetch('https://api.airtable.com/v0/appvVr6MVrJvEY0YJ/tblMUza0Z4ank8w1X?' + q,
      { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
    if (!res.ok) return null;
    const payload = await res.json() as { records?: Lead[]; offset?: string };
    if (!Array.isArray(payload.records)) return null;
    rows.push(...payload.records);
    offset = payload.offset;
  } while (offset);
  return rows;
}

export default async function CampaignAdminPage() {
  const admin = verifyAdminSession((await cookies()).get('cpr_admin_session')?.value || '');
  if (!admin) redirect('/admin/login?next=/admin/campaigns');
  const [rows, engagement] = await Promise.all([readCampaign().catch(() => null), readEngagement().catch(() => null)]);
  const count = (fn: (f: Record<string, unknown>) => boolean) => rows?.filter(row => fn(row.fields)).length ?? null;
  const clients = count(f => f.Status === 'Client');
  const stats = [
    ['QR-tagged visits', engagement?.qrVisits ?? null],
    ['All page visits', engagement?.visit ?? null],
    ['Video starts', engagement?.play ?? null],
    ['Video completions', engagement?.complete ?? null],
    ['Application CTA clicks', engagement?.apply ?? null],
    ['Parent inquiry CTA clicks', engagement?.inquiry ?? null],
    ['Parent inquiries', rows?.length ?? null],
    ['New inquiries', count(f => !f.Status || f.Status === 'New')],
    ['Contacted', count(f => f.Status === 'Contacted')],
    ['Applied', count(f => f.Status === 'Applied')],
    ['Clients (staff-confirmed)', clients],
    ['Coach notification accepted by provider', count(f => Boolean(f['Coach Notification ID']))],
    ['Parent confirmation accepted by provider', count(f => Boolean(f['Confirmation ID']))],
    ['Marketing consent recorded', count(f => f['Marketing Opt In'] === true && f['Marketing Opt Out'] !== true)],
  ] as const;
  return <main style={{maxWidth:900,margin:'auto',padding:24,color:'#fff',background:'#101114',minHeight:'100vh'}}>
    <a href="/admin">Back to CPR admin</a>
    <h1>Street Anthem · campaign performance</h1>
    <p>{rows === null ? 'Live inquiry data unavailable. No sample numbers are shown.' : 'Live inquiry records from the CPR database. Client status is confirmed by staff, not inferred from clicks.'}</p>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))',gap:16}}>
      {stats.map(([label,value]) => <section key={label} style={{background:'#222329',padding:16,borderRadius:12}}>
        <p>{label}</p><strong style={{fontSize:30}}>{value ?? 'Unavailable'}</strong>
      </section>)}
    </div>
    <p>Inquiry-to-client rate: {rows?.length && clients !== null ? (clients / rows.length * 100).toFixed(1) + '%' : 'Unavailable'}</p>
    <p>Engagement counts are deduplicated per anonymous page session, not unique people. A QR-tagged link may have been shared rather than scanned. Provider acceptance is not proof of inbox delivery.</p>
    <p>Visit-to-client rate: {engagement?.visit && clients !== null ? (clients / engagement.visit * 100).toFixed(1) + '%' : 'Unavailable'}</p>
    <p>Marketing follow-up requires a separately verified consent, unsubscribe and delivery workflow before activation.</p>
    <a href="https://airtable.com/appvVr6MVrJvEY0YJ/tblMUza0Z4ank8w1X">Manage parent inquiries in CPR's restricted Airtable base</a>
  </main>;
}

import { validUnsubscribe } from '@/lib/cpr-qr-followup';
export const dynamic='force-dynamic';
export const metadata={title:'CPR recruiting updates',robots:{index:false,follow:false}};
export default async function Unsubscribe({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const p=await searchParams;
  const id=typeof p.id==='string'?p.id:'';
  const token=typeof p.token==='string'?p.token:'';
  const valid=validUnsubscribe(id,token);
  return <main style={{maxWidth:520,margin:'60px auto',padding:24}}>
    <h1>CPR recruiting updates</h1>
    {valid?<form action="/api/cpr-campaign/unsubscribe" method="post"><input type="hidden" name="id" value={id}/><input type="hidden" name="token" value={token}/><p>Confirm that you no longer want recruiting marketing emails from CPR. This does not cancel an athlete application.</p><button type="submit">Unsubscribe</button></form>:<p>{p.result==='success'?'You have unsubscribed from recruiting updates.':'This link could not be verified. Contact CPR to update your preferences.'}</p>}
  </main>;
}

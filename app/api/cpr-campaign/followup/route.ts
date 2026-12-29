import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { followupEnabled, runFollowup } from '@/lib/cpr-qr-followup';

export const runtime = 'nodejs';
export const maxDuration = 60;
export async function GET(req: NextRequest) {
  const secret=process.env.CRON_SECRET;
  const expected=secret?'Bearer '+secret:'';
  const supplied=req.headers.get('authorization')||'';
  if(!expected||supplied.length!==expected.length||!timingSafeEqual(Buffer.from(supplied),Buffer.from(expected))) return new NextResponse(null,{status:401});
  if(!followupEnabled()) return NextResponse.json({enabled:false},{status:503});
  try { return NextResponse.json(await runFollowup()); }
  catch { return NextResponse.json({error:'Follow-up run failed'},{status:503}); }
}

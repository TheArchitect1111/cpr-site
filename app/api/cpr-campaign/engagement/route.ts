import { NextRequest, NextResponse } from 'next/server';
import { recordEngagement, engagementEnabled } from '@/lib/cpr-qr-engagement';

export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  if (!engagementEnabled()) return new NextResponse(null, { status: 503 });
  if (req.headers.get('origin') !== req.nextUrl.origin || !req.headers.get('content-type')?.startsWith('application/json')) return new NextResponse(null, { status: 403 });
  try {
    const raw = await req.text();
    if (Buffer.byteLength(raw) > 1024) return new NextResponse(null, { status: 413 });
    const data = JSON.parse(raw);
    if (!data || typeof data.token !== 'string' || typeof data.event !== 'string' || Object.keys(data).some(k => !['token','event'].includes(k))) return new NextResponse(null, { status: 400 });
    return new NextResponse(null, { status: await recordEngagement(data.token, data.event) ? 204 : 400 });
  } catch { return new NextResponse(null, { status: 503 }); }
}

import { NextRequest, NextResponse } from 'next/server';
import { optOut } from '@/lib/cpr-qr-followup';
export const runtime='nodejs';
export async function POST(req:NextRequest){
  if(req.headers.get('origin')!==req.nextUrl.origin) return new NextResponse(null,{status:403});
  try {
    const form=await req.formData();
    const id=form.get('id'),token=form.get('token');
    if(typeof id!=='string'||typeof token!=='string'||!await optOut(id,token)) return new NextResponse('Unable to update preferences. Contact CPR.',{status:400});
    return NextResponse.redirect(new URL('/cpr-unsubscribe?result=success',req.url),303);
  }catch{return new NextResponse('Unable to update preferences. Contact CPR.',{status:503});}
}

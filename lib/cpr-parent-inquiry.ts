export const CPR_QR_CAMPAIGN = 'street_anthem';
export const CPR_INQUIRY_CONSENT_VERSION = 'cpr-parent-inquiry-v1';
export const CPR_INTERESTS = ['Recruiting guidance', 'Player development', 'Camps and exposure', 'General information'] as const;
export type CPRParentInquiry = {
  guardianName: string; email: string; phone: string; graduationYear: string; interest: string; marketingOptIn: boolean;
};

export function validateParentInquiry(input: unknown): CPRParentInquiry | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const b = input as Record<string, unknown>;
  const allowed = new Set(['guardianName', 'email', 'phone', 'graduationYear', 'interest', 'guardianConsent', 'marketingOptIn', 'website']);
  if (Object.keys(b).some(k => !allowed.has(k))) return null;
  if (b.guardianConsent !== true || (b.website !== undefined && b.website !== '') ||
      (b.marketingOptIn !== undefined && typeof b.marketingOptIn !== 'boolean')) return null;
  const trim = (v: unknown) => typeof v === 'string' ? v.trim() : '';
  const guardianName = trim(b.guardianName);
  const email = trim(b.email).toLowerCase();
  const phone = trim(b.phone);
  const graduationYear = trim(b.graduationYear);
  const interest = trim(b.interest);
  if (!guardianName || guardianName.length > 80 || /[\u0000-\u001f\u007f]/.test(guardianName) ||
      email.length > 254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) ||
      (phone && !/^[+0-9().\s-]{7,30}$/.test(phone)) ||
      (graduationYear && !/^(20[2-4][0-9])$/.test(graduationYear)) ||
      !CPR_INTERESTS.some(v => v === interest)) return null;
  return { guardianName, email, phone, graduationYear, interest, marketingOptIn: b.marketingOptIn === true };
}

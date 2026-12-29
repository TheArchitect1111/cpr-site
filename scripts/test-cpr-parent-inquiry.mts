import { test } from 'node:test';
import assert from 'node:assert/strict';
const modulePath = '../lib/cpr-parent-inquiry.ts';
const { validateParentInquiry } = await import(modulePath) as typeof import('../lib/cpr-parent-inquiry');

const good = { guardianName: 'Example Parent', email: 'PARENT@example.invalid', phone: '', graduationYear: '2030', interest: 'Recruiting guidance', guardianConsent: true, website: '' };
test('accepts valid parent request and normalizes email', () => {
  assert.deepEqual(validateParentInquiry(good), { guardianName: 'Example Parent', email: 'parent@example.invalid', phone: '', graduationYear: '2030', interest: 'Recruiting guidance', marketingOptIn: false });
});
test('separate optional marketing consent', () => assert.equal(validateParentInquiry({...good, marketingOptIn: true})?.marketingOptIn, true));
test('rejects missing guardian consent', () => assert.equal(validateParentInquiry({...good, guardianConsent: false}), null));
test('rejects child-identifying fields', () => assert.equal(validateParentInquiry({...good, athleteName: 'Example'}), null));
test('rejects honeypot', () => assert.equal(validateParentInquiry({...good, website: 'bot'}), null));
test('rejects malformed email', () => assert.equal(validateParentInquiry({...good, email: 'invalid'}), null));
test('rejects invalid year', () => assert.equal(validateParentInquiry({...good, graduationYear: '1900'}), null));
test('rejects invalid interest', () => assert.equal(validateParentInquiry({...good, interest: 'invalid'}), null));
test('rejects overlong guardian name', () => assert.equal(validateParentInquiry({...good, guardianName: 'a'.repeat(81)}), null));
test('rejects invalid phone', () => assert.equal(validateParentInquiry({...good, phone: '<script>'}), null));

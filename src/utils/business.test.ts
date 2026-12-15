import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderBreakdown,
  computeBusinessMrrInr,
  formatInr,
  generateReferenceCode,
  isAdminEmail,
  validateBusinessInquiryInput,
} from './business.ts';

describe('business operations helpers', () => {
  it('computes 18% GST and totals cleanly in INR', () => {
    assert.deepEqual(calculateOrderBreakdown(29), {
      subtotalInr: 29,
      gstInr: 5,
      totalInr: 34,
    });
    assert.deepEqual(calculateOrderBreakdown(9), {
      subtotalInr: 9,
      gstInr: 2,
      totalInr: 11,
    });
    assert.deepEqual(calculateOrderBreakdown(0), {
      subtotalInr: 0,
      gstInr: 0,
      totalInr: 0,
    });
    assert.equal(formatInr(1299), '₹1,299');
  });

  it('generates clean uppercase reference codes', () => {
    const code = generateReferenceCode('INV-SOC', 42);
    assert.match(code, /^INV-SOC-[A-Z0-9]{4}0042$/);
  });

  it('validates partner and campus launch inquiry inputs strictly', () => {
    const invalid = validateBusinessInquiryInput({
      inquiryType: 'partner_venue',
      organizationName: 'A',
      contactName: 'Riya',
      contactEmail: 'not-an-email',
      message: 'Short',
    });
    assert.equal(invalid.ok, false);

    const valid = validateBusinessInquiryInput({
      inquiryType: 'partner_venue',
      organizationName: 'Campus Coffee Cart',
      contactName: 'Riya Kapoor',
      contactEmail: 'partners@campuscart.example.com',
      contactPhone: '+91 98765 43210',
      cityOrCampus: 'Sonipat, NCR',
      message: 'We want to collaborate on a late-evening student hangout.',
    });
    assert.equal(valid.ok, true);
    if (valid.ok) {
      assert.equal(valid.value.contactEmail, 'partners@campuscart.example.com');
      assert.equal(valid.value.organizationName, 'Campus Coffee Cart');
    }
  });

  it('checks admin emails and computes monthly recurring revenue accurately', () => {
    assert.equal(isAdminEmail('founder@ashoka.edu.in'), true);
    assert.equal(isAdminEmail('padhyeshaunak@gmail.com'), false);
    assert.equal(isAdminEmail('student@ashoka.edu.in'), false);
    assert.equal(isAdminEmail('ops@socialise.in', 'ops@socialise.in'), true);
    assert.equal(computeBusinessMrrInr({ plusSubscribers: 10, proSubscribers: 4 }), 290 + 236);
  });
});

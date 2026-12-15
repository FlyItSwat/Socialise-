export type BusinessInquiryType =
  | 'partner_venue'
  | 'sponsor_event'
  | 'campus_launch'
  | 'support';

export type BusinessInquiryStatus = 'new' | 'contacted' | 'approved' | 'archived';

export type PaymentMethodType = 'upi' | 'card' | 'netbanking' | 'campus_wallet';

export interface OrderBreakdown {
  subtotalInr: number;
  gstInr: number;
  totalInr: number;
}

export interface BusinessInquiryInput {
  inquiryType?: string;
  organizationName?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  cityOrCampus?: string;
  message?: string;
}

export interface ValidatedBusinessInquiry {
  inquiryType: BusinessInquiryType;
  organizationName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  cityOrCampus: string;
  message: string;
}

const VALID_INQUIRY_TYPES = new Set<BusinessInquiryType>([
  'partner_venue',
  'sponsor_event',
  'campus_launch',
  'support',
]);

export function calculateOrderBreakdown(subtotalInr: number): OrderBreakdown {
  const safeSubtotal = Math.max(0, Math.round(Number(subtotalInr) || 0));
  const gstInr = Math.round(safeSubtotal * 0.18);
  return {
    subtotalInr: safeSubtotal,
    gstInr,
    totalInr: safeSubtotal + gstInr,
  };
}

export function formatInr(amountInr: number): string {
  const safe = Math.round(Number(amountInr) || 0);
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function generateReferenceCode(prefix: string, seedValue?: number): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'SOC';
  const timePart = Date.now().toString(36).toUpperCase().slice(-4);
  const randPart =
    typeof seedValue === 'number'
      ? Math.abs(Math.floor(seedValue) % 10000)
          .toString()
          .padStart(4, '0')
      : Math.floor(1000 + Math.random() * 9000).toString();
  return `${cleanPrefix}-${timePart}${randPart}`;
}

export function validateBusinessInquiryInput(
  raw: BusinessInquiryInput
): { ok: true; value: ValidatedBusinessInquiry } | { ok: false; error: string } {
  const inquiryType = String(raw.inquiryType || '').trim() as BusinessInquiryType;
  if (!VALID_INQUIRY_TYPES.has(inquiryType)) {
    return { ok: false, error: 'Please select a valid inquiry category.' };
  }

  const organizationName = String(raw.organizationName || '').trim().slice(0, 120);
  const contactName = String(raw.contactName || '').trim().slice(0, 80);
  const contactEmail = String(raw.contactEmail || '').trim().toLowerCase().slice(0, 140);
  const contactPhone = String(raw.contactPhone || '').trim().slice(0, 24);
  const cityOrCampus = String(raw.cityOrCampus || '').trim().slice(0, 100);
  const message = String(raw.message || '').trim().slice(0, 1500);

  if (contactName.length < 2) {
    return { ok: false, error: 'Please enter your contact name (at least 2 characters).' };
  }

  if (inquiryType !== 'support' && organizationName.length < 2) {
    return { ok: false, error: 'Please enter your venue, brand, or campus organization name.' };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactEmail)) {
    return { ok: false, error: 'Please enter a valid business or campus email address.' };
  }

  if (contactPhone && !/^[+\d\s()-]{7,20}$/.test(contactPhone)) {
    return { ok: false, error: 'Please enter a valid phone number or leave it blank.' };
  }

  if (message.length < 10) {
    return { ok: false, error: 'Please include at least 10 characters describing your inquiry.' };
  }

  return {
    ok: true,
    value: {
      inquiryType,
      organizationName: organizationName || 'Individual Student / Support',
      contactName,
      contactEmail,
      contactPhone,
      cityOrCampus: cityOrCampus || 'Sonipat / NCR',
      message,
    },
  };
}

export function isAdminEmail(email?: string | null, configuredAdminEmail?: string | null): boolean {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return false;
  const adminCandidates = [
    'founder@ashoka.edu.in',
    'admin.socialise@ashoka.edu.in',
    ...(configuredAdminEmail ? configuredAdminEmail.split(',') : []),
  ]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return adminCandidates.includes(normalized);
}

export function computeBusinessMrrInr(counts: {
  plusSubscribers: number;
  proSubscribers: number;
}): number {
  const plus = Math.max(0, Math.floor(counts.plusSubscribers || 0));
  const pro = Math.max(0, Math.floor(counts.proSubscribers || 0));
  return plus * 29 + pro * 59;
}

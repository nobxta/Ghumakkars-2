/** Checks for the seller forms. Each returns the cleaned value, or an error to show. */

export const MIN_PASSWORD = 8;
const GST = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;

export const passwordError = (password: unknown): string | null => {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for the password.`;
  return password.length > 200 ? 'That password is too long.' : null;
};

const text = (value: unknown, max = 120) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '');

const GENDERS = ['male', 'female', 'other'];
export const MAX_TRAVELLERS = 20;

const phone = (value: unknown) => text(value, 20).replace(/\D/g, '').replace(/^(?:0|91)(?=\d{10}$)/, '');
const isPhone = (value: string) => /^[6-9]\d{9}$/.test(value);
const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/** A cleaned email address, or null when it can't be one. */
export const readEmail = (value: unknown): string | null => {
  const email = text(value, 200).toLowerCase();
  return isEmail(email) ? email : null;
};

export interface ProfileInput {
  first_name: string;
  last_name: string;
  phone: string;
  company: string;
  gst_number: string | null;
}

export function readProfileForm(body: any): { error: string } | { value: ProfileInput } {
  const value = {
    first_name: text(body?.first_name, 60),
    last_name: text(body?.last_name, 60),
    phone: phone(body?.phone),
    company: text(body?.company),
    gst_number: text(body?.gst_number, 20).toUpperCase().replace(/\s/g, '') || null,
  };
  if (!value.first_name || !value.last_name) return { error: 'Enter your first and last name.' };
  if (!value.company) return { error: 'Enter your company name.' };
  if (!isPhone(value.phone)) return { error: 'Enter a 10-digit Indian mobile number.' };
  if (value.gst_number && !GST.test(value.gst_number)) return { error: 'That GST number doesn’t look right. It has 15 letters and digits.' };
  return { value };
}

export function readJoinForm(body: any): { error: string } | { value: ProfileInput & { email: string } } {
  const profile = readProfileForm(body);
  if ('error' in profile) return profile;
  const email = readEmail(body?.email);
  if (!email) return { error: 'Enter a valid email address.' };
  return { value: { ...profile.value, email } };
}

export interface Traveller {
  name: string;
  age: number;
  gender: string;
  phone: string | null;
}

/** What the customer pays the seller. It is printed on the ticket. Null: the seller didn't say. */
export interface CustomerPayment {
  customer_price: number | null;
  customer_paid: number | null;
}

/** "12,500.50" or 12500.5. NaN when it isn't an amount, null when it is empty. */
const amount = (value: unknown): number | null => {
  const written = typeof value === 'number' ? String(value) : text(value, 20).replace(/[₹,\s]/g, '');
  if (!written) return null;
  return /^\d+(\.\d{1,2})?$/.test(written) ? Number(written) : NaN;
};

export function readCustomerPayment(body: any, required: boolean): { error: string } | { value: CustomerPayment } {
  const price = amount(body?.customer_price);
  const paid = amount(body?.customer_paid);
  if (price === null) {
    return required || paid !== null ? { error: 'Enter the total price your customer pays you.' } : { value: { customer_price: null, customer_paid: null } };
  }
  if (!(price > 0) || price > 10_000_000) return { error: 'Enter the customer’s total price in rupees, like 12000.' };
  if (paid === null) return { error: 'Enter how much your customer has paid. Write 0 if they have paid nothing yet.' };
  if (Number.isNaN(paid)) return { error: 'Enter the amount paid in rupees, like 5000.' };
  if (paid > price) return { error: 'The amount paid is more than the total price.' };
  return { value: { customer_price: price, customer_paid: paid } };
}

export interface BookingInput extends CustomerPayment {
  trip_id: string;
  departure_date: string;
  /** The first one is the lead traveller, and always has a phone number. */
  travellers: Traveller[];
  email: string | null;
  pickup_point: string | null;
  reference: string | null;
}

/** A booking from the panel or the API. `needEmail`: we send the ticket, so we need somewhere to send it. */
export function readBookingForm(body: any, needEmail: boolean, needPrice = false): { error: string } | { value: BookingInput } {
  const rows: any[] = Array.isArray(body?.travellers) ? body.travellers : [];
  const travellers = rows.map((t) => ({
    name: text(t?.name), age: Number(t?.age), gender: text(t?.gender, 10).toLowerCase(), phone: phone(t?.phone) || null,
  }));
  const value = {
    trip_id: text(body?.trip_id),
    departure_date: text(body?.departure_date, 10),
    travellers,
    email: text(body?.email, 200).toLowerCase() || null,
    pickup_point: text(body?.pickup_point, 200) || null,
    reference: text(body?.reference, 80) || null,
  };
  if (!value.trip_id) return { error: 'Choose a trip.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.departure_date)) return { error: 'Choose a departure date.' };
  if (!travellers.length) return { error: 'Add at least one traveller.' };
  if (travellers.length > MAX_TRAVELLERS) return { error: `One booking can have ${MAX_TRAVELLERS} travellers at most.` };
  for (const [i, t] of Array.from(travellers.entries())) {
    if (!t.name) return { error: `Enter the name of traveller ${i + 1}.` };
    if (!Number.isInteger(t.age) || t.age < 1 || t.age > 110) return { error: `Enter the age of ${t.name}.` };
    if (!GENDERS.includes(t.gender)) return { error: `Choose the gender of ${t.name}: male, female or other.` };
    if (i === 0 ? !isPhone(t.phone || '') : t.phone && !isPhone(t.phone)) return { error: `Enter a 10-digit Indian mobile number for ${t.name}.` };
  }
  if (value.email ? !isEmail(value.email) : needEmail) {
    return { error: value.email ? 'Enter a valid email address for the traveller.' : 'Enter the traveller’s email. We send the ticket there.' };
  }
  const payment = readCustomerPayment(body, needPrice);
  return 'error' in payment ? payment : { value: { ...value, ...payment.value } };
}

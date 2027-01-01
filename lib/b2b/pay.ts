import { b2bDb } from './db';

/** How a seller pays us: the default UPI of Admin → Settings → Payments, with the amount filled in. */
export interface PayTo {
  upi_id: string;
  name: string;
}

export async function getPayTo(): Promise<PayTo | null> {
  const db = b2bDb();
  const { data, error } = await db.from('manual_payment_methods').select('upi_id, payee_name').eq('is_enabled', true)
    .order('is_default', { ascending: false }).order('display_order', { ascending: true }).limit(1).maybeSingle();
  if (error) throw error;
  if (data?.upi_id) return { upi_id: data.upi_id, name: data.payee_name || 'Ghumakkars' };
  const { data: old, error: oldError } = await db.from('payment_settings').select('payment_upi_id').order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (oldError) throw oldError;
  return old?.payment_upi_id ? { upi_id: old.payment_upi_id, name: 'Ghumakkars' } : null;
}

/** Opens a UPI app with everything filled in. `note` lets us find the payment. */
export function upiLink(to: PayTo, amount: number, note: string): string {
  const parts = { pa: to.upi_id, pn: to.name, am: amount.toFixed(2), cu: 'INR', tn: note };
  return `upi://pay?${Object.entries(parts).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

export async function upiQr(link: string): Promise<string> {
  const QRCode = (await import('qrcode')).default;
  return QRCode.toDataURL(link, { margin: 0, width: 360, errorCorrectionLevel: 'M', color: { dark: '#1b1036', light: '#ffffff' } });
}

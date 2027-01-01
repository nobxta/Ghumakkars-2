/** Amounts and dates as every B2B page writes them. */

/** "₹4,500", or "₹4,500.50" when there are paise. */
export const rupees = (amount: number) =>
  `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** "12 Jan 2027" for a moment in time. Fixed time zone: the server and the browser must write the same text. */
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });

/** Shared by the mailbox and the automatic mails (lib/emails). */
export const BRAND = {
  name: 'Ghumakkars',
  domain: 'ghumakkars.in',
  url: 'https://www.ghumakkars.in',
  supportEmail: 'support@ghumakkars.in',
  whatsapp: '+91 82180 20972',
  whatsappLink: 'https://wa.me/918218020972',
  instagram: 'https://www.instagram.com/ghumakkars_in',
  tagline: 'Group trips across India',
};

/** Inline styles for text that was written in an editor: mail apps ignore style sheets for these. */
export function styleRichText(html: string): string {
  return html
    .replace(/<p(?:\s[^>]*)?>/gi, '<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:#334155;">')
    .replace(/<h2(?:\s[^>]*)?>/gi, '<h2 style="margin:20px 0 10px;font-size:22px;line-height:1.3;color:#111827;">')
    .replace(/<h3(?:\s[^>]*)?>/gi, '<h3 style="margin:18px 0 8px;font-size:18px;line-height:1.4;color:#111827;">')
    .replace(/<a\s/gi, '<a style="color:#7040dd;text-decoration:underline;" ')
    .replace(/<(ul|ol)(?:\s[^>]*)?>/gi, '<$1 style="margin:0 0 16px;padding-left:24px;color:#334155;">')
    .replace(/<li(?:\s[^>]*)?>/gi, '<li style="margin:5px 0;font-size:15px;line-height:1.6;">');
}

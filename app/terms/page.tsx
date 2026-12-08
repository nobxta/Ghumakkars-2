import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { LegalPolicyPage, LEGAL_LAST_UPDATED_ISO } from '@/components/LegalPolicyPage';

export const metadata: Metadata = pageMetadata({
  title: 'Terms & Conditions',
  description:
    'Terms for booking Ghumakkars trips: booking rules, UPI/online payments, pricing, traveller responsibilities, liability and governing Indian law.',
  path: '/terms',
  type: 'article',
  modifiedTime: LEGAL_LAST_UPDATED_ISO,
});

export default function TermsPage() {
  return <LegalPolicyPage type="terms" />;
}

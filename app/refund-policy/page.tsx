import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { LegalPolicyPage, LEGAL_LAST_UPDATED_ISO } from '@/components/LegalPolicyPage';

export const metadata: Metadata = pageMetadata({
  title: 'Refund & Cancellation Policy',
  description:
    'Ghumakkars cancellation charges, non-refundable seat-lock terms, refund timelines, no-shows and what happens if we cancel a trip.',
  path: '/refund-policy',
  type: 'article',
  modifiedTime: LEGAL_LAST_UPDATED_ISO,
});

export default function RefundPolicyPage() {
  return <LegalPolicyPage type="refund" />;
}

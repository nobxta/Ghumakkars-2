import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { LegalPolicyPage, LEGAL_LAST_UPDATED_ISO } from '@/components/LegalPolicyPage';

export const metadata: Metadata = pageMetadata({
  title: 'Privacy Policy',
  description:
    'How Ghumakkars collects, uses, protects and shares traveller and booking information — payments, cookies, third-party services, retention and your rights under Indian law.',
  path: '/privacy-policy',
  type: 'article',
  modifiedTime: LEGAL_LAST_UPDATED_ISO,
});

export default function PrivacyPolicyPage() {
  return <LegalPolicyPage type="privacy" />;
}

import { Suspense } from 'react';
import { NewsletterSkeleton } from '@/components/admin/PageSkeletons';
import { NewsletterView } from '@/components/admin/newsletter/NewsletterView';

export default function AdminNewsletterPage() {
  return <Suspense fallback={<NewsletterSkeleton />}><NewsletterView /></Suspense>;
}

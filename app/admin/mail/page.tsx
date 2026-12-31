import { Suspense } from 'react';
import MailboxView from '@/components/admin/mail/MailboxView';
import { MailSkeleton } from '@/components/admin/mail/MailSkeleton';
import { ADMIN_EMAIL_SENDERS, ADMIN_SENDER_NAMES } from '@/lib/email';

export default function AdminMailPage() {
  return (
    <Suspense fallback={<MailSkeleton />}>
      <MailboxView senders={ADMIN_EMAIL_SENDERS.map((s) => s.email)} senderNames={[...ADMIN_SENDER_NAMES]} />
    </Suspense>
  );
}

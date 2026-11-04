'use client';

import Link from 'next/link';
import { useSession } from '@/components/session';
import { StaffRecordView } from '@/components/staff-record';

/** The person's own personal file, read only. */
export default function MyStaffRecordPage() {
  const { me } = useSession();
  return (
    <StaffRecordView
      userId={me.user.id}
      editable={false}
      crumbs={<Link href="/personale">Sportello del personale</Link>}
    />
  );
}

'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { StaffRecordView } from '@/components/staff-record';

/** The personal file of a member of the personnel, kept by the office. */
export default function StaffRecordPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <StaffRecordView
      userId={id}
      editable
      crumbs={<Link href="/segreteria/persone">Personale e famiglie</Link>}
    />
  );
}

'use client';

import { type Attachment, AttachmentSchema } from '@registro/contracts';
import { z } from 'zod';
import type { Session } from './session';

type OwnerKind = Attachment['ownerKind'];

/** Uploads a file as an attachment of an act; the API reads its type from the content. */
export function uploadAttachment(
  call: Session['call'],
  ownerKind: OwnerKind,
  ownerId: string,
  file: File,
): Promise<Attachment> {
  const q = new URLSearchParams({ ownerKind, ownerId, filename: file.name });
  return call(`/attachments?${q}`, { method: 'POST', file, schema: AttachmentSchema });
}

export function listAttachments(
  call: Session['call'],
  ownerKind: OwnerKind,
  ownerId: string,
): Promise<Attachment[]> {
  const q = new URLSearchParams({ ownerKind, ownerId });
  return call(`/attachments?${q}`, { schema: z.array(AttachmentSchema) });
}

/**
 * Saves the document of an act: the attachment it cites, or the one attached to it with the
 * fingerprint it registered.
 */
export async function saveDocument(
  session: Pick<Session, 'call' | 'download'>,
  act: {
    ownerKind: OwnerKind;
    ownerId: string;
    attachmentId: string | null;
    sha256: string | null;
  },
  filename: string,
): Promise<void> {
  let id = act.attachmentId;
  if (!id) {
    const files = await listAttachments(session.call, act.ownerKind, act.ownerId);
    id = files.find((f) => !f.cancellation && (!act.sha256 || f.sha256 === act.sha256))?.id ?? null;
  }
  if (!id) throw new Error('Il file non è allegato: resta registrata solo la sua impronta.');
  await session.download(`/attachments/${id}/content`, filename);
}

/** The file chosen in a form field, if any. */
export function fileOf(f: FormData, name = 'file'): File | null {
  const value = f.get(name);
  return value instanceof File && value.size > 0 ? value : null;
}

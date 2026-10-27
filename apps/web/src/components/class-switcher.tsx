'use client';

import { CaretUpDownIcon, CheckIcon } from '@phosphor-icons/react';
import { useRouter } from 'next/navigation';
import { Button, ListBox, ListBoxItem, Popover, Select } from 'react-aria-components';
import { useSession } from './session';

/**
 * Next to the class name: the other classes of the teacher (all of them for the office). Choosing
 * one keeps the section and the query (`/agenda` of 4ª B → `/agenda` of 5ª A, `?ora=3` kept), so a
 * teacher moves between classes without going back to «Le mie classi».
 */
export function ClassSwitcher({ classId, section }: { classId: string; section: string }) {
  const { myClasses } = useSession();
  const router = useRouter();
  if (myClasses.length < 2) return null;
  return (
    <Select
      aria-label="Cambia classe"
      className="class-switcher"
      value={classId}
      onChange={(next) => {
        if (next === null || next === classId) return;
        router.push(`/classi/${String(next)}${section}${window.location.search}`);
      }}
    >
      <Button className="class-switcher-button">
        <CaretUpDownIcon size={16} weight="bold" aria-hidden="true" />
        <span className="sr-only">Cambia classe</span>
      </Button>
      <Popover className="f-popover" offset={6} placement="bottom start">
        <ListBox className="f-list" items={myClasses}>
          {(c) => (
            <ListBoxItem id={c.id} textValue={c.name} className="f-option">
              {({ isSelected }) => (
                <>
                  <span className="f-option-text">{c.name}</span>
                  {isSelected ? <CheckIcon size={14} weight="bold" aria-hidden="true" /> : null}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </Select>
  );
}

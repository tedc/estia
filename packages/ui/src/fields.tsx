'use client';

import { type CalendarDate, parseDate, parseTime, type Time } from '@internationalized/date';
import {
  CalendarDotsIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CaretUpDownIcon,
  CheckIcon,
} from '@phosphor-icons/react';
import { type ReactNode, useState } from 'react';
import {
  Checkbox as AriaCheckbox,
  TimeField as AriaTimeField,
  Button,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  DateInput,
  DatePicker,
  DateSegment,
  Dialog,
  FieldError,
  Group,
  Heading,
  I18nProvider,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
  Text,
} from 'react-aria-components';

/**
 * Form controls drawn by us on top of React Aria: keyboard, screen readers and the Italian
 * calendar come from the library, the look from styles/controls.css (`.f-*`) with the theme
 * variables of each app. Each one carries its label and posts a plain string with `name`, like
 * the native control it replaces, so FormData works.
 */

export type Option<T extends string = string> =
  | readonly [value: T, label: string]
  | { value: T; label: string; hint?: string; disabled?: boolean };

type Common = {
  label: ReactNode;
  /** Visible label hidden, still read out (a filter in a toolbar). */
  hideLabel?: boolean;
  hint?: ReactNode;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
};

function optionOf<T extends string>(o: Option<T>) {
  return Array.isArray(o)
    ? { value: o[0] as T, label: o[1] as string, hint: undefined, disabled: false }
    : (o as { value: T; label: string; hint?: string; disabled?: boolean });
}

export function SelectField<T extends string>({
  label,
  hideLabel,
  hint,
  name,
  required,
  disabled,
  className,
  options,
  value,
  defaultValue,
  onChange,
  placeholder = 'Scegli…',
}: Common & {
  options: readonly Option<T>[];
  value?: T | null;
  defaultValue?: T;
  onChange?: (value: T) => void;
  placeholder?: string;
}) {
  const items = options.map(optionOf);
  return (
    <Select
      // Options that arrive later (loaded after the dialog opened) pick their first one, as a
      // native select does: an uncontrolled select starts again when its first option changes.
      key={value === undefined && defaultValue === undefined ? (items[0]?.value ?? '') : undefined}
      className={`f-field${className ? ` ${className}` : ''}`}
      name={name}
      isRequired={required}
      isDisabled={disabled}
      placeholder={placeholder}
      value={value === undefined ? undefined : value}
      // Like a native select: without a value the first option is chosen.
      defaultValue={defaultValue ?? (value === undefined ? items[0]?.value : undefined)}
      onChange={(key) => key !== null && onChange?.(String(key) as T)}
      disabledKeys={items.filter((i) => i.disabled).map((i) => i.value)}
    >
      <Label className={hideLabel ? 'sr-only' : 'f-label'}>{label}</Label>
      <Button className="f-control f-select">
        {/* Only the label of the choice: its hint would widen the field (no scroll at 320 px). */}
        <SelectValue className="f-value">
          {({ isPlaceholder, selectedText, defaultChildren }) =>
            isPlaceholder || !selectedText ? defaultChildren : selectedText
          }
        </SelectValue>
        <CaretUpDownIcon size={14} aria-hidden="true" className="f-icon" />
      </Button>
      {hint ? (
        <Text slot="description" className="f-hint">
          {hint}
        </Text>
      ) : null}
      <FieldError className="f-error" />
      <Popover className="f-popover" offset={4}>
        <ListBox className="f-list" items={items}>
          {(item) => (
            <ListBoxItem id={item.value} textValue={item.label} className="f-option">
              {({ isSelected }) => (
                <>
                  <span className="f-option-text">
                    {item.label}
                    {item.hint ? <small>{item.hint}</small> : null}
                  </span>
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

const toDate = (iso?: string | null): CalendarDate | null => {
  if (!iso) return null;
  try {
    return parseDate(iso.slice(0, 10));
  } catch {
    return null;
  }
};

/** A date as `YYYY-MM-DD`: typed as gg/mm/aaaa or picked on a calendar that starts on Monday. */
export function DateField({
  label,
  hideLabel,
  hint,
  name,
  required,
  disabled,
  className,
  value,
  defaultValue,
  onChange,
  min,
  max,
  form,
}: Common & {
  /** The id of a `<form>` elsewhere in the page, as for a native input. */
  form?: string;
  value?: string | null;
  defaultValue?: string;
  onChange?: (iso: string | null) => void;
  min?: string;
  max?: string;
}) {
  return (
    <I18nProvider locale="it-IT">
      <DatePicker
        className={`f-field${className ? ` ${className}` : ''}`}
        name={name}
        form={form}
        isRequired={required}
        isDisabled={disabled}
        value={value === undefined ? undefined : toDate(value)}
        defaultValue={toDate(defaultValue)}
        onChange={(d) => onChange?.(d ? d.toString() : null)}
        minValue={toDate(min) ?? undefined}
        maxValue={toDate(max) ?? undefined}
      >
        <Label className={hideLabel ? 'sr-only' : 'f-label'}>{label}</Label>
        <Group className="f-control f-date">
          <DateInput className="f-segments">
            {(segment) => <DateSegment segment={segment} className="f-segment" />}
          </DateInput>
          <Button className="f-date-button" aria-label="Apri il calendario">
            <CalendarDotsIcon size={14} aria-hidden="true" />
          </Button>
        </Group>
        {hint ? (
          <Text slot="description" className="f-hint">
            {hint}
          </Text>
        ) : null}
        <FieldError className="f-error" />
        <Popover className="f-popover" offset={4} placement="bottom start">
          <Dialog className="f-calendar-dialog">
            <Calendar className="f-calendar">
              <header>
                <Button slot="previous" className="f-cal-nav" aria-label="Mese precedente">
                  <CaretLeftIcon size={16} aria-hidden="true" />
                </Button>
                <Heading className="f-cal-title" />
                <Button slot="next" className="f-cal-nav" aria-label="Mese successivo">
                  <CaretRightIcon size={16} aria-hidden="true" />
                </Button>
              </header>
              <CalendarGrid weekdayStyle="short">
                <CalendarGridHeader>
                  {(day) => (
                    <CalendarHeaderCell className="f-cal-weekday">{day}</CalendarHeaderCell>
                  )}
                </CalendarGridHeader>
                <CalendarGridBody>
                  {(date) => <CalendarCell date={date} className="f-cal-day" />}
                </CalendarGridBody>
              </CalendarGrid>
            </Calendar>
          </Dialog>
        </Popover>
      </DatePicker>
    </I18nProvider>
  );
}

const toTime = (hhmm?: string | null): Time | null => {
  if (!hhmm) return null;
  try {
    return parseTime(hhmm.slice(0, 5));
  } catch {
    return null;
  }
};

/** A time as `HH:MM`, 24 hours. */
export function TimeField({
  label,
  hideLabel,
  hint,
  name,
  required,
  disabled,
  className,
  value,
  defaultValue,
  onChange,
  autoFocus,
}: Common & {
  value?: string | null;
  defaultValue?: string;
  onChange?: (hhmm: string | null) => void;
  autoFocus?: boolean;
}) {
  // React Aria would post `HH:MM:SS`: the API reads `HH:MM`, so the hidden input is ours.
  const [own, setOwn] = useState<string | null>(defaultValue?.slice(0, 5) ?? null);
  const posted = value === undefined ? own : (value?.slice(0, 5) ?? null);
  return (
    <I18nProvider locale="it-IT">
      <AriaTimeField
        className={`f-field${className ? ` ${className}` : ''}`}
        isRequired={required}
        isDisabled={disabled}
        hourCycle={24}
        autoFocus={autoFocus}
        value={value === undefined ? undefined : toTime(value)}
        defaultValue={toTime(defaultValue)}
        onChange={(t) => {
          const hhmm = t ? t.toString().slice(0, 5) : null;
          setOwn(hhmm);
          onChange?.(hhmm);
        }}
      >
        {name ? <input type="hidden" name={name} value={posted ?? ''} /> : null}
        <Label className={hideLabel ? 'sr-only' : 'f-label'}>{label}</Label>
        <DateInput className="f-control f-segments">
          {(segment) => <DateSegment segment={segment} className="f-segment" />}
        </DateInput>
        {hint ? (
          <Text slot="description" className="f-hint">
            {hint}
          </Text>
        ) : null}
        <FieldError className="f-error" />
      </AriaTimeField>
    </I18nProvider>
  );
}

/** A checkbox with its label on the right; posts `value` (default `on`) under `name`. */
export function Checkbox({
  children,
  name,
  value,
  checked,
  defaultChecked,
  onChange,
  disabled,
  className,
}: {
  children: ReactNode;
  name?: string;
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <AriaCheckbox
      className={`f-check${className ? ` ${className}` : ''}`}
      name={name}
      value={value}
      isSelected={checked}
      defaultSelected={defaultChecked}
      onChange={onChange}
      isDisabled={disabled}
    >
      {({ isSelected }) => (
        <>
          <span className="f-box" aria-hidden="true">
            {isSelected ? <CheckIcon size={11} weight="bold" /> : null}
          </span>
          <span>{children}</span>
        </>
      )}
    </AriaCheckbox>
  );
}

'use client';

import { type CalendarDate, parseDate, parseTime, type Time } from '@internationalized/date';
import {
  CalendarDotsIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CaretUpDownIcon,
  CheckIcon,
} from '@phosphor-icons/react';
import { type ReactNode, type RefObject, useCallback, useId, useMemo, useState } from 'react';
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
  /** Marked «(obbligatorio)» next to the label; React Aria tells screen readers too. */
  required?: boolean;
  disabled?: boolean;
  className?: string;
  /**
   * What is wrong with the value, from the API: the field is marked invalid and the message is
   * shown under it, linked with `aria-describedby`.
   */
  error?: string | null;
};

/**
 * «(obbligatorio)» next to a label: seen, not read out twice (the field says it is required).
 * Native `.field` labels get the same from `controls.css`.
 */
export function RequiredMark() {
  return (
    <span className="f-required" aria-hidden="true">
      {' '}
      (obbligatorio)
    </span>
  );
}

function FieldLabel({
  label,
  hideLabel,
  required,
}: Pick<Common, 'label' | 'hideLabel' | 'required'>) {
  return (
    <Label className={hideLabel ? 'sr-only' : 'f-label'}>
      {label}
      {required && !hideLabel ? <RequiredMark /> : null}
    </Label>
  );
}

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
  error,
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
      isInvalid={error ? true : undefined}
      isDisabled={disabled}
      placeholder={placeholder}
      value={value === undefined ? undefined : value}
      // Like a native select: without a value the first option is chosen.
      defaultValue={defaultValue ?? (value === undefined ? items[0]?.value : undefined)}
      onChange={(key) => key !== null && onChange?.(String(key) as T)}
      disabledKeys={items.filter((i) => i.disabled).map((i) => i.value)}
    >
      <FieldLabel label={label} hideLabel={hideLabel} required={required} />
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
      <FieldError className="f-error">{error || undefined}</FieldError>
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
  error,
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
        isInvalid={error ? true : undefined}
        isDisabled={disabled}
        value={value === undefined ? undefined : toDate(value)}
        defaultValue={toDate(defaultValue)}
        onChange={(d) => onChange?.(d ? d.toString() : null)}
        minValue={toDate(min) ?? undefined}
        maxValue={toDate(max) ?? undefined}
      >
        <FieldLabel label={label} hideLabel={hideLabel} required={required} />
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
        <FieldError className="f-error">{error || undefined}</FieldError>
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
  error,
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
        isInvalid={error ? true : undefined}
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
        <FieldLabel label={label} hideLabel={hideLabel} required={required} />
        <DateInput className="f-control f-segments">
          {(segment) => <DateSegment segment={segment} className="f-segment" />}
        </DateInput>
        {hint ? (
          <Text slot="description" className="f-hint">
            {hint}
          </Text>
        ) : null}
        <FieldError className="f-error">{error || undefined}</FieldError>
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
  error,
  inputRef,
}: {
  children: ReactNode;
  name?: string;
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  /** What is missing («Spunta la dichiarazione per inviare»), shown under it and linked to it. */
  error?: string | null;
  /** The real (hidden) input, to put focus back on it. */
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const errorId = useId();
  return (
    <>
      <AriaCheckbox
        className={`f-check${className ? ` ${className}` : ''}`}
        name={name}
        value={value}
        isSelected={checked}
        defaultSelected={defaultChecked}
        onChange={onChange}
        isDisabled={disabled}
        isInvalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        inputRef={inputRef}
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
      {error ? (
        <span id={errorId} className="f-error">
          {error}
        </span>
      ) : null}
    </>
  );
}

/**
 * The field of a form an API error concerns: by its stable code (`{ already_exists: 'section' }`),
 * or by the first step of the path of a validation error («taxCode: …»). `null` when it concerns
 * the whole form.
 */
export function fieldOfError(
  error: unknown,
  byCode: Readonly<Record<string, string>> = {},
): string | null {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && byCode[code]) return byCode[code];
  if (code === 'validation_failed' && error instanceof Error)
    return /^([A-Za-z_]\w*)[.:]/.exec(error.message)?.[1] ?? null;
  return null;
}

/** The control a person types in for a field `name` of a form: ours keep a hidden input. */
function controlOf(form: HTMLFormElement, name: string): HTMLElement | null {
  const named = form.elements.namedItem(name);
  const el = named instanceof RadioNodeList ? (named[0] as HTMLElement | undefined) : named;
  if (!(el instanceof HTMLElement)) return null;
  if (!(el instanceof HTMLInputElement) || (el.type !== 'hidden' && el.getClientRects().length))
    return el;
  return (
    el
      .closest('.f-field')
      ?.querySelector<HTMLElement>('[role="spinbutton"], button, input:not([type="hidden"])') ??
    null
  );
}

export interface FieldErrors {
  /** The message of each field in error. */
  errors: Readonly<Record<string, string>>;
  /**
   * Marks the field an API error concerns and puts focus back on it; returns its name, or
   * `null` when the error concerns no field of the form (the toast says it all).
   */
  fail: (
    error: unknown,
    form: HTMLFormElement | null,
    options?: {
      byCode?: Readonly<Record<string, string>>;
      /** A message that says what to fix, in place of the API's. */
      message?: (field: string) => string | undefined;
    },
  ) => string | null;
  /** Clears one field (when the person changes it) or all of them. */
  clear: (name?: string) => void;
  /** For a native control: `aria-invalid`, `aria-describedby` to its message, cleared on input. */
  control: (name: string) => {
    'aria-invalid'?: true;
    'aria-describedby'?: string;
    onInput: () => void;
  };
  /** The message under a native control, linked by `control(name)`. */
  message: (name: string) => ReactNode;
}

/**
 * Errors of the API on the fields of a form (WCAG 3.3.1, 3.3.3): the field is marked, the
 * message stays under it, focus goes back to it. Our controls take `error={errors.name}`.
 */
export function useFieldErrors(): FieldErrors {
  const id = useId();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const clear = useCallback(
    (name?: string) =>
      setErrors((prev) => {
        if (name === undefined) return Object.keys(prev).length ? {} : prev;
        if (!(name in prev)) return prev;
        const next = { ...prev };
        delete next[name];
        return next;
      }),
    [],
  );
  const fail = useCallback<FieldErrors['fail']>((error, form, options) => {
    const name = fieldOfError(error, options?.byCode);
    if (!name || !form) return null;
    const own = error instanceof Error ? error.message : 'Valore non valido.';
    const text =
      options?.message?.(name) ??
      ((error as { code?: unknown }).code === 'validation_failed'
        ? (own.split(';')[0] ?? own).replace(/^[\w.]+:\s*/, '')
        : own);
    setErrors((prev) => ({ ...prev, [name]: text }));
    controlOf(form, name)?.focus();
    return name;
  }, []);
  return useMemo(
    () => ({
      errors,
      fail,
      clear,
      control: (name: string) => ({
        ...(errors[name]
          ? { 'aria-invalid': true as const, 'aria-describedby': `${id}-${name}` }
          : {}),
        onInput: () => clear(name),
      }),
      message: (name: string) =>
        errors[name] ? (
          // Hidden from the label's name (it sits inside a `.field` label), read as the
          // description of the control that points to it.
          <span id={`${id}-${name}`} className="f-error" aria-hidden="true">
            {errors[name]}
          </span>
        ) : null,
    }),
    [errors, fail, clear, id],
  );
}

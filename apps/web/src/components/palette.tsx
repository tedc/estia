'use client';

import { FocusScope } from '@registro/ui/blocks';
import {
  createContext,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Icon } from './ui';

export interface Command {
  id: string;
  label: string;
  /** Where it comes from: «Vai a», «Classe 4ª B», «Appello». */
  group: string;
  keywords?: string;
  run: () => void;
}

/** Commands built from what is typed, e.g. «neri assente». */
export type CommandParser = (query: string) => Command[];

interface Registry {
  set: (key: string, commands: Command[], parser?: CommandParser) => void;
  remove: (key: string) => void;
  open: () => void;
}

const PaletteContext = createContext<Registry | null>(null);

/** Lets a page add its own commands to ⌘K while it is on screen. */
export function useCommands(commands: Command[], parser?: CommandParser): void {
  const registry = useContext(PaletteContext);
  const key = useId();
  useEffect(() => {
    registry?.set(key, commands, parser);
  }, [registry, key, commands, parser]);
  useEffect(() => () => registry?.remove(key), [registry, key]);
}

export function useOpenPalette(): () => void {
  return useContext(PaletteContext)?.open ?? (() => undefined);
}

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** ⌘K (Ctrl+K): search and run anything from the keyboard. */
export function PaletteProvider({ children }: { children: ReactNode }) {
  const [sources, setSources] = useState<
    Map<string, { commands: Command[]; parser?: CommandParser }>
  >(new Map());
  const [isOpen, setOpen] = useState(false);
  const registry = useMemo<Registry>(
    () => ({
      set: (key, commands, parser) =>
        setSources((prev) => new Map(prev).set(key, { commands, ...(parser ? { parser } : {}) })),
      remove: (key) =>
        setSources((prev) => {
          const next = new Map(prev);
          next.delete(key);
          return next;
        }),
      open: () => setOpen(true),
    }),
    [],
  );

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <PaletteContext.Provider value={registry}>
      {children}
      {isOpen ? <Palette sources={[...sources.values()]} onClose={() => setOpen(false)} /> : null}
    </PaletteContext.Provider>
  );
}

function Palette({
  sources,
  onClose,
}: {
  sources: { commands: Command[]; parser?: CommandParser }[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const previous = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previous.current = document.activeElement as HTMLElement | null;
    input.current?.focus();
    return () => previous.current?.focus();
  }, []);

  const results = useMemo(() => {
    const q = fold(query.trim());
    const parsed = q ? sources.flatMap((s) => s.parser?.(query) ?? []) : [];
    const all = sources.flatMap((s) => s.commands);
    const words = q.split(/\s+/).filter(Boolean);
    const matched = words.length
      ? all.filter((c) => {
          const hay = fold(`${c.label} ${c.group} ${c.keywords ?? ''}`);
          return words.every((w) => hay.includes(w));
        })
      : all;
    return [...parsed, ...matched].slice(0, 40);
  }, [query, sources]);

  const run = useCallback(
    (command: Command | undefined) => {
      if (!command) return;
      onClose();
      // After the palette has closed and focus has gone back.
      setTimeout(command.run, 0);
    },
    [onClose],
  );

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(results[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  }

  const activeId = results[active] ? `${listId}-${active}` : undefined;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: clicking outside closes; Esc too.
    <div
      className="scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <FocusScope contain>
        <div className="cmdk" role="dialog" aria-modal="true" aria-label="Comandi">
          <div className="q">
            <Icon name="search" />
            <input
              ref={input}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Cerca o scrivi «Neri assente», «Verdi 7 orale»…"
              role="combobox"
              aria-expanded={results.length > 0}
              aria-controls={listId}
              aria-activedescendant={activeId}
              aria-autocomplete="list"
              aria-label="Cerca un comando"
            />
            <span className="kbd">Esc</span>
          </div>
          {/* Outside the listbox, so that it is read out as the results change. */}
          <p
            role="status"
            className={results.length === 0 ? 'muted' : 'sr-only'}
            style={results.length === 0 ? { padding: '9px 18px', margin: 0 } : undefined}
          >
            {results.length === 0
              ? `Nessun comando per «${query}». Prova con il nome di una classe o di uno studente.`
              : results.length === 1
                ? '1 risultato'
                : `${results.length} risultati`}
          </p>
          <div
            id={listId}
            role="listbox"
            aria-label="Risultati"
            tabIndex={-1}
            className="options"
            hidden={results.length === 0}
          >
            {results.map((c, i) => (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard path is the input above.
              <div
                key={`${c.group}-${c.id}`}
                id={`${listId}-${i}`}
                role="option"
                tabIndex={-1}
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => run(c)}
              >
                <span>{c.label}</span>
                <span className="grp">{c.group}</span>
              </div>
            ))}
          </div>
          <div className="foot">
            <span>
              <span className="kbd">↑</span> <span className="kbd">↓</span> per scegliere,{' '}
              <span className="kbd">Invio</span> per eseguire
            </span>
            <span>
              <span className="kbd">⌘</span> <span className="kbd">K</span> apre e chiude
            </span>
          </div>
        </div>
      </FocusScope>
    </div>
  );
}

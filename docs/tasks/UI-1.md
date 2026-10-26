# UI-1 — Controlli nuovi in tutte le schermate

- Priorità: P1
- Area: Webapp
- Livello: facile
- Chi: —
- File: le schermate che hanno ancora `<select`, `type="date"`, `type="time"` o checkbox native in
  `apps/web/src` (elenco: `git grep -l -E '<select|type="(date|time|checkbox)"' -- 'apps/web/src/*.tsx'`)
- Esempio: `apps/web/src/app/(app)/uscite/page.tsx` (già portata), componenti in
  `apps/web/src/components/fields.tsx`
- Controllo: `pnpm --filter @registro/web typecheck`, gli e2e della webapp (`docs/development.md` ›
  e2e), poi `pnpm check`
- Fatto quando: il comando dell'elenco non trova più niente, gli e2e passano (con axe)

Come si porta un controllo:
- `<label className="field">Tipo<select value onChange>…<option>…</select></label>` diventa
  `<SelectField label="Tipo" value={v} onChange={setV} options={lista.map((x) => [x.id, x.nome] as const)} />`;
  con `name` e senza `value` funziona dentro un `<form>` letto con `FormData`;
- `<input type="date" name="x" defaultValue min max>` diventa `<DateField label="…" name="x" defaultValue min max />`
  (valori `YYYY-MM-DD`, come prima); `type="time"` diventa `TimeField` (`HH:MM`);
- una checkbox con etichetta diventa `<Checkbox name value defaultChecked>Testo</Checkbox>`;
- un filtro senza etichetta visibile: `hideLabel` (l'etichetta resta per i lettori di schermo).

Negli e2e: `selectOption` non funziona sui controlli nuovi. Si apre e si sceglie:
`await page.getByRole('button', { name: /^Tipo/ }).click(); await page.getByRole('option', { name: 'Viaggio d’istruzione' }).click();`.
Una data si scrive nei segmenti: `await page.getByRole('group', { name: 'Scadenza' }).click()` e poi
`page.keyboard.type('15112026')`.

Si fa a gruppi di 4-5 file per commit, con gli e2e dell'area.

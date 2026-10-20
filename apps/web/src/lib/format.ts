export const ROLE_LABELS: Record<string, string> = {
  principal: 'Dirigente',
  vice_principal: 'Vicepreside',
  teacher: 'Docente',
  class_coordinator: 'Coordinatore di classe',
  secretary: 'Segreteria',
  guardian: 'Genitore',
  student: 'Studente',
};

export const ATTENDANCE_LABELS: Record<string, string> = {
  absence: 'Assenza',
  late_entry: 'Ritardo',
  early_exit: 'Uscita anticipata',
  hourly_absence: 'Assenza oraria',
};

export const GRADE_KIND_LABELS: Record<string, string> = {
  written: 'Scritto',
  oral: 'Orale',
  practical: 'Pratico',
  graphic: 'Grafico',
};

export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

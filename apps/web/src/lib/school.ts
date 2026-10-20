const KEY = 'registro.schoolId';

// The chosen school is a per-device convenience: the API checks the roles on every request.
export function savedSchoolId(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function saveSchoolId(schoolId: string): void {
  try {
    localStorage.setItem(KEY, schoolId);
  } catch {
    // Private mode or blocked storage: the user will choose again next time.
  }
}

export function clearSchoolId(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

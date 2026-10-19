const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'postgres']);

/** Refuses any database that is not on this machine (or the compose network): for dev seeds. */
export function assertLocalDatabase(connectionString: string): void {
  const host = parseUrl(connectionString).hostname.replace(/^\[|\]$/g, '');
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to touch host "${host}": only a local database is allowed here.`);
  }
}

/**
 * Refuses any database that is not obviously a local test database. Tests create and wipe
 * data; pointing them at a real database must be impossible, not merely discouraged.
 */
export function assertTestDatabase(connectionString: string): void {
  const url = parseUrl(connectionString);
  const name = url.pathname.replace(/^\//, '');
  if (!name.includes('test')) {
    throw new Error(`Refusing to run tests on database "${name}": its name must contain "test".`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to run tests on host "${host}": tests only run on a local database.`);
  }
}

function parseUrl(connectionString: string): URL {
  try {
    return new URL(connectionString);
  } catch {
    throw new Error('Test database URL is not a valid URL.');
  }
}

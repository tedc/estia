import { type HealthResponse, HealthResponseSchema } from '@registro/contracts';

const API_URL = process.env.API_URL ?? 'http://localhost:3001';

// Rendered on each request: the status must be live, never a build-time snapshot.
export const dynamic = 'force-dynamic';

async function fetchHealth(): Promise<HealthResponse | null> {
  try {
    const response = await fetch(`${API_URL}/health`, { cache: 'no-store' });
    const parsed = HealthResponseSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const health = await fetchHealth();
  const statusText =
    health === null
      ? 'API non raggiungibile'
      : health.status === 'ok'
        ? `Tutto funziona (versione ${health.version})`
        : 'API attiva, database non raggiungibile';

  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: '48px 16px' }}>
      <h1 style={{ color: 'var(--color-brand)' }}>Registro</h1>
      <p>Registro elettronico open source.</p>
      <p
        role="status"
        style={{ color: health?.status === 'ok' ? 'var(--color-ok)' : 'var(--color-warn)' }}
      >
        {statusText}
      </p>
    </main>
  );
}

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';
it('leaves API traffic to the browser and preserves the asset network/fallback flow', async () => {
  const events = new Map<string, (event: unknown) => void>();
  const network = vi.fn().mockResolvedValue('asset response');
  const match = vi.fn().mockResolvedValue('offline asset');
  runInNewContext(readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'), {
    self: {
      addEventListener: (type: string, handler: (event: unknown) => void) =>
        events.set(type, handler),
    },
    fetch: network,
    caches: { match },
    URL,
  });
  const respondWith = vi.fn();
  for (const url of [
    'http://localhost:3000/api/v1/schools/a',
    'https://school.test/api/v1/students',
  ]) {
    events.get('fetch')!({ request: { url, method: 'GET' }, respondWith });
  }
  expect(respondWith).not.toHaveBeenCalled();
  expect(network).not.toHaveBeenCalled();
  const request = { url: 'https://school.test/icons/staff.webp', method: 'GET' };
  events.get('fetch')!({ request, respondWith });
  expect(await respondWith.mock.calls[0][0]).toBe('asset response');
  network.mockRejectedValueOnce(new Error('offline'));
  events.get('fetch')!({ request, respondWith });
  expect(await respondWith.mock.calls[1][0]).toBe('offline asset');
  expect(match).toHaveBeenCalledWith(request);
});

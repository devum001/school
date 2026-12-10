import { expect, it, vi } from 'vitest';
import { ApiService } from './apiService';
const ok = (data: unknown) =>
  new Response(JSON.stringify({ status: 200, data, error: null }), { status: 200 });
const deferred = () => {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const path = '/schools/a/hr/staff/one/attendance-profile?month=2026-11';
it('shares concurrent fresh reads but always fetches again after completion', async () => {
  const pending = deferred();
  const transport = vi
    .fn<typeof fetch>()
    .mockReturnValueOnce(pending.promise)
    .mockImplementation(async () => ok('updated'));
  const api = new ApiService('https://api.test', transport);
  const controller = new AbortController();
  const cancelled = api.request(path, { fresh: true, signal: controller.signal });
  const mounted = api.request(path, { fresh: true });
  controller.abort();
  await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });
  expect(transport).toHaveBeenCalledTimes(1);
  pending.resolve(ok('current'));
  expect(await mounted).toBe('current');
  expect(await api.request(path, { fresh: true })).toBe('updated');
  expect(transport).toHaveBeenCalledTimes(2);
});
it('keeps fresh reads separate from cached reads and other schools/months', async () => {
  const transport = vi.fn<typeof fetch>().mockImplementation(async () => ok('data'));
  const api = new ApiService('https://api.test', transport);
  await api.request(path);
  await api.request(path);
  expect(transport).toHaveBeenCalledTimes(1);
  await Promise.all([
    api.request(path, { fresh: true }),
    api.request(path.replace('/a/', '/b/'), { fresh: true }),
    api.request(path.replace('2026-11', '2026-12'), { fresh: true }),
  ]);
  expect(transport).toHaveBeenCalledTimes(4);
});
it('revalidates a fresh read overtaken by a save instead of delivering old attendance', async () => {
  const pending = deferred();
  const transport = vi
    .fn<typeof fetch>()
    .mockReturnValueOnce(pending.promise)
    .mockImplementation(async (_url, options) => ok(options?.method === 'POST' ? 'saved' : 'new'));
  const api = new ApiService('https://api.test', transport);
  api.setCsrfToken(`nonce.${Date.now() + 3600000}.signature`);
  const read = api.request(path, { fresh: true });
  await Promise.resolve();
  await api.request('/schools/a/hr/save', { method: 'POST', body: {} });
  pending.resolve(ok('old'));
  expect(await read).toBe('new');
  expect(transport).toHaveBeenCalledTimes(3);
});
it('never delivers a previous account response after logout', async () => {
  const pending = deferred();
  const transport = vi
    .fn<typeof fetch>()
    .mockReturnValueOnce(pending.promise)
    .mockImplementation(async () => ok('new account'));
  const api = new ApiService('https://api.test', transport);
  const read = api.request(path, { fresh: true });
  await Promise.resolve();
  api.clearSession();
  pending.resolve(ok('previous account'));
  await expect(read).rejects.toMatchObject({ name: 'AbortError' });
  expect(await api.request(path, { fresh: true })).toBe('new account');
});
it('retries failed fresh reads rather than remembering a failure', async () => {
  const transport = vi
    .fn<typeof fetch>()
    .mockRejectedValueOnce(new Error('offline'))
    .mockImplementation(async () => ok('back online'));
  const api = new ApiService('https://api.test', transport);
  await expect(api.request(path, { fresh: true })).rejects.toMatchObject({ code: 'NETWORK' });
  expect(await api.request(path, { fresh: true })).toBe('back online');
});

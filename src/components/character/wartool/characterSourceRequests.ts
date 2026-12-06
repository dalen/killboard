const requests = new Map<string, Promise<unknown>>();

/** Share published source snapshots for the lifetime of this application load.
 * A caller may cancel its own read without aborting another viewer's request.
 */
const readSource = <T>(
  url: string,
  format: 'json' | 'text',
  signal?: AbortSignal,
): Promise<T> => {
  if (signal?.aborted) return Promise.reject(signal.reason);
  const key = `${format}:${url}`;
  let pending = requests.get(key);
  if (!pending) {
    pending = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
        return format === 'json' ? response.json() : response.text();
      })
      .catch((error: unknown) => {
        requests.delete(key);
        throw error;
      });
    requests.set(key, pending);
  }
  const result = pending as Promise<T>;
  if (!signal) return result;
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    void result.then(
      (value) => {
        signal.removeEventListener('abort', abort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', abort);
        reject(error);
      },
    );
  });
};

export const readCharacterSourceJson = <T>(url: string, signal?: AbortSignal) =>
  readSource<T>(url, 'json', signal);

export const readCharacterSourceText = (url: string, signal?: AbortSignal) =>
  readSource<string>(url, 'text', signal);

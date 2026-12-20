const NAME = 'kirja-database';

/**
 * SQLite locks its file for one tab. Returns false if another tab has it. With `force`, the
 * other tab reloads, which frees the file, and shows that the app is open elsewhere.
 */
export async function claimDatabase(force: boolean): Promise<boolean> {
  const channel = new BroadcastChannel(NAME);
  if (force) channel.postMessage('release');
  const claimed = await new Promise<boolean>((resolve, reject) => {
    navigator.locks
      .request(NAME, force ? {} : { ifAvailable: true }, (lock) => {
        resolve(lock !== null);
        // Held until the tab is closed.
        return lock ? new Promise(() => undefined) : undefined;
      })
      .catch(reject);
  });
  if (claimed) channel.onmessage = () => window.location.reload();
  else channel.close();
  return claimed;
}

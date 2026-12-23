import type { Release } from '@kirja/contracts';
import { compareVersions } from '@kirja/core';
import { z } from 'zod';
import { logEvent } from './log';

const HOUR = 60 * 60 * 1000;
const KEEP_MS = 12 * HOUR;
const RETRY_MS = HOUR;
const TIMEOUT_MS = 5000;
const MAX_NOTES = 4000;

const releaseSchema = z.object({
  tag_name: z.string().regex(/^v?\d+\.\d+\.\d+$/),
  html_url: z.url({ protocol: /^https$/, hostname: /^github\.com$/ }),
  body: z.string().nullish(),
  published_at: z.iso.datetime(),
});

/**
 * Asks GitHub for the latest release, only when an admin turned it on and looks at the page.
 * Nothing about this server is sent along, and nothing is ever installed.
 */
export class UpdateCheck {
  private latest: Release | null = null;
  private nextAt = 0;
  private running: Promise<void> | null = null;

  constructor(
    private readonly repository: string | undefined,
    private readonly version: string,
    private readonly load: typeof fetch = fetch,
  ) {}

  /** Own builds do not know where their releases are. */
  get isPossible() {
    return this.repository !== undefined;
  }

  /** The latest release when it is newer than this server. */
  async newer(): Promise<Release | null> {
    if (Date.now() >= this.nextAt) {
      this.running ??= this.refresh().finally(() => {
        this.running = null;
      });
      await this.running;
    }
    const { latest } = this;
    return latest && compareVersions(latest.version, this.version) > 0 ? latest : null;
  }

  private async refresh() {
    try {
      const response = await this.load(
        `https://api.github.com/repos/${this.repository}/releases/latest`,
        {
          headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'kirja' },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (!response.ok) throw new Error(`status ${response.status}`);
      const release = releaseSchema.parse(await response.json());
      this.latest = {
        version: release.tag_name.replace(/^v/, ''),
        url: release.html_url,
        notes: (release.body ?? '').trim().slice(0, MAX_NOTES),
        publishedAt: Date.parse(release.published_at),
      };
      this.nextAt = Date.now() + KEEP_MS;
    } catch {
      logEvent('update_check_failed');
      this.nextAt = Date.now() + RETRY_MS;
    }
  }
}

import {
  AI_OFF_DETAILS,
  aiGroupOf,
  aiInputSchemas,
  aiResultSchemas,
  aiTaskSchema,
  isAiGroupOn,
  type AiInput,
  type AiJob,
  type AiTask,
  type RecipeDraft,
} from '@kirja/contracts';
import { and, count, eq, gt, inArray, lt } from 'drizzle-orm';
import sharp from 'sharp';
import type { Config } from '../config';
import type { Db } from '../db/database';
import { aiJobs, mediaFiles, userSettings } from '../db/schema';
import { ApiError } from '../errors';
import { every } from '../every';
import { newId, sha256 } from '../ids';
import { logEvent } from '../log';
import { noteAi, noteProblem } from '../problems';
import type { MediaStorage } from '../media/storage';
import { canSee, loadAccess } from '../policy';
import { fetchPage } from './fetch-page';
import { pageText, recipeFromJsonLd } from './json-ld';
import { PROMPT_VERSION, promptFor } from './prompts';
import { AiError, askChecked, type AiProvider, type TokenUse } from './provider';
import { repair } from './repair';
import { reachedLimit, recordUsage, removeOldUsage } from './usage';

const DAY = 24 * 60 * 60 * 1000;
const KEEP_FOR = 7 * DAY;
/** A job running this long belongs to a worker that stopped. */
const STALE_AFTER = 15 * 60 * 1000;
const WORKERS = 2;
const OPEN_PER_USER = 3;
/** Answers that only depend on the input, so the same input can reuse them. */
const CACHED: ReadonlySet<AiTask> = new Set([
  'estimate_nutrition',
  'enrich_ingredient',
  'translate_recipe',
  'infer_step_structure',
  'search_words',
]);
const IMPORTS: ReadonlySet<AiTask> = new Set([
  'import_photo',
  'import_url',
  'import_text',
  'leftover_recipe',
]);
const WITH_PHOTOS: ReadonlySet<AiTask> = new Set([
  'import_photo',
  'pantry_photo',
  'receipt_photo',
  'food_photo',
]);

type Row = typeof aiJobs.$inferSelect;

export interface AiJobDeps {
  db: Db;
  config: Config;
  storage: MediaStorage;
  provider: AiProvider | null;
}

/** Queue and workers for AI tasks. Started jobs run in the background, clients poll the row. */
export class AiJobs {
  private running = 0;

  constructor(private readonly deps: AiJobDeps) {
    every(5000, () => this.kick());
    every(60 * 60 * 1000, () => void this.cleanUp());
    void this.cleanUp();
  }

  get enabled() {
    return this.deps.provider !== null;
  }

  async start(userId: string, task: AiTask, rawInput: unknown): Promise<AiJob> {
    const { db } = this.deps;
    if (!this.enabled && task !== 'import_url') {
      throw new ApiError('not_found', 'No AI provider is configured', AI_OFF_DETAILS);
    }
    if (task !== 'import_url' && !(await this.isWanted(userId, task))) {
      throw new ApiError('forbidden', 'This person turned AI off');
    }
    const parsed = aiInputSchemas[task].safeParse(rawInput);
    if (!parsed.success) {
      throw new ApiError('validation_failed', 'Invalid input', parsed.error.issues);
    }
    const input = parsed.data;
    if (WITH_PHOTOS.has(task)) {
      await this.requirePhotos(
        userId,
        (input as AiInput<'import_photo'>).pages.map((page) => page.mediaId),
      );
    }

    const [open] = await db
      .select({ n: count() })
      .from(aiJobs)
      .where(and(eq(aiJobs.userId, userId), inArray(aiJobs.status, ['queued', 'running'])));
    if ((open?.n ?? 0) >= OPEN_PER_USER) {
      throw new ApiError('rate_limited', 'Wait for the running tasks');
    }

    const now = Date.now();
    const cacheKey = CACHED.has(task)
      ? sha256(`${PROMPT_VERSION}\n${task}\n${JSON.stringify(input)}`)
      : null;
    if (cacheKey) {
      const [hit] = await db
        .select()
        .from(aiJobs)
        .where(and(eq(aiJobs.cacheKey, cacheKey), eq(aiJobs.status, 'done')))
        .limit(1);
      if (hit) {
        const [copy] = await db
          .insert(aiJobs)
          .values({ ...hit, id: newId(), userId, counted: false, createdAt: now })
          .returning();
        return toJob(copy!);
      }
    }

    // The URL import counts only once it needs the model.
    const counted = task !== 'import_url';
    if (counted) await this.requireQuota(userId);
    const [row] = await db
      .insert(aiJobs)
      .values({
        id: newId(),
        userId,
        task,
        status: 'queued',
        input,
        cacheKey,
        counted,
        createdAt: now,
      })
      .returning();
    this.kick();
    return toJob(row!);
  }

  async get(userId: string, id: string): Promise<AiJob> {
    const [row] = await this.deps.db
      .select()
      .from(aiJobs)
      .where(and(eq(aiJobs.id, id), eq(aiJobs.userId, userId)));
    if (!row) throw new ApiError('not_found', 'No such task');
    return toJob(row);
  }

  /** Starts workers while there is work. */
  kick() {
    while (this.running < WORKERS) {
      this.running++;
      void this.work().finally(() => this.running--);
    }
  }

  /** Waits until the queue is empty, for tests. */
  async drain() {
    while (this.running > 0) await new Promise((resolve) => setTimeout(resolve, 10));
  }

  private async work() {
    for (;;) {
      const job = await this.claim().catch(() => null);
      if (!job) return;
      await this.run(job);
    }
  }

  private async claim(): Promise<Row | null> {
    return this.deps.db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(aiJobs)
        .where(eq(aiJobs.status, 'queued'))
        .orderBy(aiJobs.createdAt)
        .limit(1)
        .for('update', { skipLocked: true });
      if (!row) return null;
      await tx
        .update(aiJobs)
        .set({ status: 'running', startedAt: Date.now() })
        .where(eq(aiJobs.id, row.id));
      return row;
    });
  }

  private async run(job: Row) {
    const { db } = this.deps;
    const task = aiTaskSchema.parse(job.task);
    try {
      const { result, model } = await this.answer(job, task);
      await db
        .update(aiJobs)
        .set({ status: 'done', result, model, finishedAt: Date.now() })
        .where(eq(aiJobs.id, job.id));
    } catch (error) {
      const code = error instanceof AiError ? error.code : 'ai_failed';
      if (!(error instanceof AiError)) logEvent('ai_job_crashed', { task });
      noteAi(code);
      logEvent('ai_job_failed', { task, code });
      await db
        .update(aiJobs)
        .set({ status: 'failed', error: code, finishedAt: Date.now() })
        .where(eq(aiJobs.id, job.id));
    }
  }

  private async answer(job: Row, task: AiTask): Promise<{ result: unknown; model: string | null }> {
    const input = job.input as AiInput<AiTask>;
    let page = '';
    let images: Uint8Array[] = [];

    if (task === 'import_url') {
      const { url, language } = input as AiInput<'import_url'>;
      const fetched = await fetchPage(url);
      const draft = recipeFromJsonLd(fetched.html, language);
      if (draft) return { result: { ...draft, url: fetched.url }, model: null };
      if (!this.deps.provider || !(await this.isWanted(job.userId, task))) {
        throw new AiError('no_recipe_found', 'The page has no recipe data');
      }
      await this.requireQuota(job.userId, job.id);
      await this.deps.db.update(aiJobs).set({ counted: true }).where(eq(aiJobs.id, job.id));
      page = pageText(fetched.html);
      const answered = await this.ask(job.userId, task, input, { images, page });
      return {
        result: { ...requireRecipe(answered.value), url: fetched.url },
        model: answered.model,
      };
    }

    if (WITH_PHOTOS.has(task)) {
      images = await this.loadPhotos((input as AiInput<'import_photo'>).pages);
    }
    const answered = await this.ask(job.userId, task, input, { images, page });
    const value = IMPORTS.has(task) ? requireRecipe(answered.value) : answered.value;
    return {
      result: aiResultSchemas[task].parse(repair(task, input, value)),
      model: answered.model,
    };
  }

  private async ask(
    userId: string,
    task: AiTask,
    input: AiInput<AiTask>,
    extra: { images: Uint8Array[]; page: string },
  ) {
    const { db, provider } = this.deps;
    if (!provider) throw new AiError('ai_unavailable', 'No AI provider is configured');
    const recorded: Promise<void>[] = [];
    const onUse = (use: TokenUse) => void recorded.push(recordUsage(db, { userId, task }, use));
    try {
      const prompt = promptFor(task, input as never, extra);
      const answered = await askChecked(provider, { ...prompt, onUse });
      noteAi(null);
      return answered;
    } finally {
      // The next task has to see it when it asks for the limit.
      await Promise.all(recorded);
    }
  }

  /** The apps hide what someone turned off, this also covers an app that has not heard of it yet. */
  private async isWanted(userId: string, task: AiTask): Promise<boolean> {
    const [settings] = await this.deps.db
      .select({ disabled: userSettings.disabledAiFeatures })
      .from(userSettings)
      .where(eq(userSettings.id, userId));
    return isAiGroupOn(settings?.disabled ?? [], aiGroupOf[task]);
  }

  async usage(userId: string) {
    return {
      used: await this.used(userId),
      limit: this.deps.config.AI_MAX_REQUESTS_PER_USER_PER_DAY,
    };
  }

  private async used(userId: string): Promise<number> {
    const [used] = await this.deps.db
      .select({ n: count() })
      .from(aiJobs)
      .where(
        and(
          eq(aiJobs.userId, userId),
          eq(aiJobs.counted, true),
          gt(aiJobs.createdAt, Date.now() - DAY),
        ),
      );
    return used?.n ?? 0;
  }

  private async requireQuota(userId: string, except?: string) {
    const limit = this.deps.config.AI_MAX_REQUESTS_PER_USER_PER_DAY;
    if ((await this.used(userId)) >= limit) {
      if (except) throw new AiError('ai_limit', 'Daily limit reached');
      throw new ApiError('rate_limited', 'Daily limit of AI tasks reached', { limit });
    }
    const reached = await reachedLimit(this.deps.db, userId);
    if (!reached) return;
    if (except) throw new AiError(`ai_month_${reached}`, 'Monthly limit reached');
    throw new ApiError('rate_limited', 'Monthly limit of AI reached', { limit: 0, month: reached });
  }

  /** Photos must be visible to the user and uploaded before the task starts. */
  private async requirePhotos(userId: string, ids: string[]) {
    const { db } = this.deps;
    const access = await loadAccess(db, userId);
    for (const id of ids) {
      if (!(await canSee(db, access, 'media', id)))
        throw new ApiError('not_found', 'No such photo');
    }
    const files = await db
      .select({ id: mediaFiles.mediaId })
      .from(mediaFiles)
      .where(inArray(mediaFiles.mediaId, ids));
    if (files.length !== new Set(ids).size) {
      throw new ApiError('conflict', 'Upload the photos first');
    }
  }

  private async loadPhotos(pages: AiInput<'import_photo'>['pages']): Promise<Uint8Array[]> {
    const { db, storage } = this.deps;
    const ids = pages.map((page) => page.mediaId);
    const files = await db.select().from(mediaFiles).where(inArray(mediaFiles.mediaId, ids));
    const keyOf = new Map(files.map((file) => [file.mediaId, file.fileKey]));
    return Promise.all(
      pages.map(async ({ mediaId, turns, crop }) => {
        const key = keyOf.get(mediaId);
        // The largest size the server keeps is about what models read at full detail.
        const data = key ? await storage.get(key, '1920.jpg') : null;
        if (!data) throw new AiError('ai_failed', 'Photo is gone');
        return turnAndCrop(data, turns, crop);
      }),
    );
  }

  /** Removes old jobs and fails the ones of a worker that stopped. */
  async cleanUp() {
    const { db } = this.deps;
    const now = Date.now();
    try {
      await db
        .update(aiJobs)
        .set({ status: 'failed', error: 'ai_failed', finishedAt: now })
        .where(and(eq(aiJobs.status, 'running'), lt(aiJobs.startedAt, now - STALE_AFTER)));
      await db.delete(aiJobs).where(lt(aiJobs.createdAt, now - KEEP_FOR));
      await removeOldUsage(db);
    } catch {
      noteProblem('cleanup');
      logEvent('cleanup_failed', { task: 'ai_jobs' });
    }
  }
}

/** Applies what the person set on the page: quarter turns first, then the part to read. */
async function turnAndCrop(
  data: Uint8Array,
  turns: number,
  crop: AiInput<'import_photo'>['pages'][number]['crop'],
): Promise<Uint8Array> {
  if (turns === 0 && !crop) return data;
  const turned = await sharp(data)
    .rotate(turns * 90)
    .toBuffer({ resolveWithObject: true });
  if (!crop) return turned.data;
  const { width, height } = turned.info;
  const left = Math.min(width - 1, Math.round(crop.x * width));
  const top = Math.min(height - 1, Math.round(crop.y * height));
  return sharp(turned.data)
    .extract({
      left,
      top,
      width: Math.max(1, Math.min(width - left, Math.round(crop.width * width))),
      height: Math.max(1, Math.min(height - top, Math.round(crop.height * height))),
    })
    .jpeg({ quality: 90 })
    .toBuffer();
}

function requireRecipe(value: unknown): RecipeDraft {
  const draft = value as RecipeDraft;
  const lines = draft.ingredientGroups.reduce((sum, group) => sum + group.lines.length, 0);
  if (!draft.title.trim() || (lines === 0 && draft.steps.length === 0)) {
    throw new AiError('no_recipe_found', 'The source has no recipe');
  }
  return draft;
}

function toJob(row: Row): AiJob {
  return {
    id: row.id,
    task: aiTaskSchema.parse(row.task),
    status: row.status,
    result: row.status === 'done' ? row.result : null,
    error: row.error,
    model: row.model,
    createdAt: row.createdAt,
  };
}

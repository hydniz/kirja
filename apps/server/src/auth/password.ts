import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { commonPasswords } from './common-passwords';

const derive = promisify(argon2);
/** Second recommendation of RFC 9106, for servers with little memory. */
const PARAMS = { memory: 65_536, passes: 3, parallelism: 4 };
const TAG_LENGTH = 32;
const MAX_PARALLEL = 2;

let running = 0;
const waiting: (() => void)[] = [];

/** Every hash needs 64 MB, so many sign-ins at once must queue up instead of filling the memory. */
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

function hash(password: string, nonce: Buffer, params: typeof PARAMS): Promise<Buffer> {
  return limited(() =>
    derive('argon2id', {
      message: password.normalize('NFKC'),
      nonce,
      tagLength: TAG_LENGTH,
      ...params,
    }),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(16);
  const tag = await hash(password, nonce, PARAMS);
  const { memory, passes, parallelism } = PARAMS;
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${encode(nonce)}$${encode(tag)}`;
}

const FORMAT = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([\w+/]+)\$([\w+/]+)$/;
const dummy = hashPassword(randomBytes(16).toString('hex'));

/** Without a stored hash it still does the work, so the answer takes as long as for real accounts. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const match = FORMAT.exec(stored ?? (await dummy));
  if (!match) return false;
  const [, memory, passes, parallelism, nonce, tag] = match as unknown as string[];
  const actual = await hash(password, Buffer.from(nonce!, 'base64'), {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
  });
  return timingSafeEqual(actual, Buffer.from(tag!, 'base64')) && stored !== null;
}

export function isWeakPassword(password: string, email: string): boolean {
  const value = password.toLowerCase();
  return (
    commonPasswords.has(value) ||
    new Set(value).size < 4 ||
    value === email.toLowerCase() ||
    value === email.split('@')[0]?.toLowerCase()
  );
}

const encode = (bytes: Buffer) => bytes.toString('base64').replace(/=+$/, '');

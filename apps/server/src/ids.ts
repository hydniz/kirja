import { createHash, randomBytes } from 'node:crypto';
import { HybridClock, uuidv7 } from '@kirja/core';

export const newId = () => uuidv7(Date.now(), randomBytes(10));

/** Stamps rows the server writes itself. Only one server process writes to a database. */
export const serverClock = new HybridClock('server', Date.now);

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
export const randomToken = () => randomBytes(32).toString('base64url');

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

/** 20 characters without look-alikes, about 98 bits. Easy enough to read out loud. */
export function newInviteCode(): string {
  let code = '';
  while (code.length < 20) {
    for (const byte of randomBytes(32)) {
      // Larger bytes would make the first letters of the alphabet more likely.
      if (byte < 240 && code.length < 20) code += CODE_ALPHABET[byte % 30];
    }
  }
  return code.match(/.{5}/g)!.join('-');
}

export const normalizeInviteCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

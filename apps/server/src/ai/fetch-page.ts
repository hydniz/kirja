import { lookup } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { AiError } from './provider';

const MAX_BYTES = 3 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10_000;

/** Addresses a page on the internet never has: the server itself, its network, cloud metadata. */
// Two lists: Node compares an IPv4 address with IPv6 rules too, as ::ffff:a.b.c.d, and the rule
// for that form would block all of them.
const blocked = { ipv4: new BlockList(), ipv6: new BlockList() };
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blocked.ipv4.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  // Includes the unspecified address, the machine itself and old forms of IPv4 addresses.
  ['::', 96],
  ['::ffff:0:0', 96],
  ['64:ff9b::', 96],
  ['2001::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
] as const) {
  blocked.ipv6.addSubnet(network, prefix, 'ipv6');
}

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return false;
  if (family === 6 && address.toLowerCase().startsWith('::ffff:')) {
    // An IPv4 address written as IPv6 is checked as what it is.
    return isPublicAddress(address.slice(7));
  }
  const kind = family === 4 ? 'ipv4' : 'ipv6';
  return !blocked[kind].check(address, kind);
}

/**
 * Resolves the name and refuses private addresses. Used as the lookup of the connection itself,
 * so a name that resolves differently the second time cannot slip through.
 */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '', 0);
    const list = addresses as unknown as { address: string; family: number }[];
    const allowed = list.filter(({ address }) => isPublicAddress(address));
    if (allowed.length === 0 || allowed.length !== list.length) {
      return callback(new Error('blocked address'), '', 0);
    }
    if (options.all) return callback(null, allowed as never);
    callback(null, allowed[0]!.address, allowed[0]!.family);
  });
};

/** Fetches a web page for the URL import: http and https only, public addresses, size and time limits. */
export async function fetchPage(address: string): Promise<{ url: string; html: string }> {
  let url = new URL(address);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') break;
    if (
      isIP(url.hostname.replace(/^\[|\]$/g, '')) &&
      !isPublicAddress(url.hostname.replace(/^\[|\]$/g, ''))
    ) {
      break;
    }
    const answer = await get(url);
    if (answer.location) {
      url = new URL(answer.location, url);
      continue;
    }
    return { url: url.toString(), html: answer.body };
  }
  throw new AiError('page_unreachable', 'The page could not be fetched');
}

function get(url: URL): Promise<{ location: string | null; body: string }> {
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const fail = () => reject(new AiError('page_unreachable', 'The page could not be fetched'));
    const request = client.get(
      url,
      {
        lookup: safeLookup,
        // Without an answer for a while, and for the whole page.
        timeout: TIMEOUT_MS,
        signal: AbortSignal.timeout(TIMEOUT_MS * 2),
        headers: {
          'User-Agent': 'Kirja recipe import',
          Accept: 'text/html,application/xhtml+xml',
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && response.headers.location) {
          response.resume();
          return resolve({ location: response.headers.location, body: '' });
        }
        const type = response.headers['content-type'] ?? '';
        if (status !== 200 || !/html|xml/.test(type)) {
          response.resume();
          return fail();
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            request.destroy();
            return fail();
          }
          chunks.push(chunk);
        });
        response.on('end', () =>
          resolve({ location: null, body: Buffer.concat(chunks).toString('utf8') }),
        );
        response.on('error', fail);
      },
    );
    request.on('timeout', () => request.destroy());
    request.on('error', fail);
  });
}

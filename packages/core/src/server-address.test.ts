import { describe, expect, test } from 'vitest';
import { isUnprotectedAddress, parseServerAddress } from './server-address';

describe('server address', () => {
  test.each([
    ['kirja.example.com', 'https://kirja.example.com'],
    [' https://Kirja.Example.com/recipes?x=1 ', 'https://kirja.example.com'],
    ['http://kirja.example.com:8080/', 'http://kirja.example.com:8080'],
    ['192.168.1.20:3000', 'http://192.168.1.20:3000'],
    ['nas.local', 'http://nas.local'],
    ['localhost:3000', 'http://localhost:3000'],
    ['[fd00::1]:3000', 'http://[fd00::1]:3000'],
  ])('%s becomes %s', (input, expected) => {
    expect(parseServerAddress(input)).toBe(expected);
  });

  test.each(['', 'two words', 'ftp://example.com', 'user@example.com', 'https://', '-.example'])(
    '%s is refused',
    (input) => expect(parseServerAddress(input)).toBeNull(),
  );

  test.each([
    ['http://kirja.example.com', true],
    ['https://kirja.example.com', false],
    ['http://172.16.0.5', false],
    ['http://172.32.0.5', true],
    ['http://100.100.1.1', false],
    ['http://8.8.8.8:3000', true],
    ['http://[fe80::1]', false],
    ['http://[2001:db8::1]', true],
    ['http://kitchen', false],
  ])('%s unprotected: %s', (origin, expected) => {
    expect(isUnprotectedAddress(origin)).toBe(expected);
  });
});

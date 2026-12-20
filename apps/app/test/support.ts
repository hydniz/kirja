import { randomBytes } from 'node:crypto';
import { createTestServer } from '../../server/test/support';
import { Device } from './device';

export type Server = Awaited<ReturnType<typeof createTestServer>>;
export { createTestServer };
export * from './device';

const PASSWORD = 'correct horse battery';

export const signUp = (server: Server, name: string, options: { inviteCode?: string } = {}) =>
  Device.register(server.app, {
    email: `${name}-${randomBytes(4).toString('hex')}@example.com`,
    password: PASSWORD,
    displayName: name,
    locale: 'en',
    ...options,
  });

/** A second device of the same person. */
export async function secondDevice(server: Server, other: Device) {
  const { email } = (await other.db.readMeta('user'))!;
  return Device.signIn(server.app, email, PASSWORD);
}

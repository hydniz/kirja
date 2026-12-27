/** The pages of the server administration that share what the server says about itself. */
export const serverParts = ['health', 'backup', 'messages', 'access', 'phone', 'ai'] as const;
export type ServerPart = (typeof serverParts)[number];

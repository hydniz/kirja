import * as SecureStore from 'expo-secure-store';
import type { StoredTokens, TokenStore } from '@/data/api-client';

const KEY = 'kirja.session';

export const tokenStore: TokenStore | null = {
  async load() {
    const stored = await SecureStore.getItemAsync(KEY);
    return stored ? (JSON.parse(stored) as StoredTokens) : null;
  },
  async save(tokens) {
    if (tokens) await SecureStore.setItemAsync(KEY, JSON.stringify(tokens));
    else await SecureStore.deleteItemAsync(KEY);
  },
};

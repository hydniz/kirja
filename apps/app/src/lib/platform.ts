import { uuidv7 } from '@kirja/core';
import { getRandomBytes } from 'expo-crypto';
import { Platform as Native } from 'react-native';
import type { Platform } from '@/data/database';

export const isWeb = Native.OS === 'web';

export const platform: Platform = {
  now: Date.now,
  newId: () => uuidv7(Date.now(), getRandomBytes(10)),
  newNodeId: () =>
    Array.from(getRandomBytes(6), (byte) => byte.toString(16).padStart(2, '0')).join(''),
};

/** There is a mouse, so something may appear only when it is pointed at. */
export const canHover =
  isWeb && typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;

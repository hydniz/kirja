import type { Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { goBack } from '@/lib/go-back';
import { IconButton } from './Button';

/** Back, or to `fallback` when the page was opened directly. */
export function BackButton({ fallback = '/' }: { fallback?: Href }) {
  const { t } = useTranslation();
  return <IconButton icon="back" label={t('common.back')} onPress={() => goBack(fallback)} />;
}

import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { IconButton } from './Button';

/** Goes back, or to `fallback` when the page was opened directly. */
export function BackButton({ fallback = '/' }: { fallback?: Href }) {
  const { t } = useTranslation();
  return (
    <IconButton
      icon="back"
      label={t('common.back')}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
    />
  );
}

import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { Notice } from './Notice';

/** In place of something that could not be loaded. */
export function LoadFailed({ text, onRetry }: { text: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Notice text={text}>
      <Button label={t('common.retry')} onPress={onRetry} />
    </Notice>
  );
}

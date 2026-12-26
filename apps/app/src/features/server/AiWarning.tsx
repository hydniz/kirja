import type { AiWarnings } from '@kirja/contracts';
import { useTranslation } from 'react-i18next';
import { Notice } from '@/ui';

const percent = (share: number) => Math.min(100, Math.floor(share * 100));

/** Which limits of AI are nearly or completely used up. */
export function AiWarning({ warnings }: { warnings: AiWarnings }) {
  const { t } = useTranslation();
  const { server, people } = warnings;
  if (server === null && people.length === 0) return null;
  const lines = [
    ...(server === null ? [] : [t('aiUsage.nearServer', { percent: percent(server) })]),
    ...people.map(({ name, share }) => t('aiUsage.nearPerson', { name, percent: percent(share) })),
  ];
  return <Notice text={lines.join('\n')} />;
}

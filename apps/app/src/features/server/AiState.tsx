import { useTranslation } from 'react-i18next';
import { Text } from '@/ui';
import { Command } from './Command';

const SETUP = './setup.sh ai';

/** Keys stay on the server, so AI is set up there and only shown here. */
export function AiState({ model }: { model: string | null }) {
  const { t } = useTranslation();
  if (model) return <Text>{t('serverAdmin.aiModel', { model })}</Text>;
  return (
    <>
      <Text>{t('serverAdmin.aiOff')}</Text>
      <Command text={SETUP} />
    </>
  );
}

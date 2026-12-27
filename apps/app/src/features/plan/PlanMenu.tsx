import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ListRow, Sheet } from '@/ui';

interface PlanMenuProps {
  open: boolean;
  onClose: () => void;
  /** First day that can still be planned in the week that is shown. */
  date: string;
  /** False while the week is empty. */
  canSend: boolean;
  onChoose: (sheet: 'copy' | 'calendar' | 'send') => void;
}

/** Everything about the week that is not needed every time. */
export function PlanMenu({ open, onClose, date, canSend, onChoose }: PlanMenuProps) {
  const { t } = useTranslation();
  const go = (href: Href) => {
    onClose();
    router.push(href);
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('plan.title')}>
      <ListRow
        icon="pantry"
        label={t('plan.planLeftovers')}
        onPress={() => go({ pathname: '/plan/leftovers', params: { date } })}
      />
      <ListRow icon="clock" label={t('meal.title')} onPress={() => go('/meal')} />
      <ListRow icon="copy" label={t('plan.copyWeek')} onPress={() => onChoose('copy')} />
      <ListRow icon="history" label={t('history.title')} onPress={() => go('/plan/history')} />
      {canSend ? (
        <ListRow icon="share" label={t('plan.send')} onPress={() => onChoose('send')} />
      ) : null}
      <ListRow icon="link" label={t('calendar.button')} onPress={() => onChoose('calendar')} />
    </Sheet>
  );
}

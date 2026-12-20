import { useTranslation } from 'react-i18next';
import { Confirm } from './Confirm';

interface DiscardDialogProps {
  isAsking: boolean;
  stay: () => void;
  discard: () => void;
}

/** Belongs to `useLeaveGuard`. */
export function DiscardDialog({ isAsking, stay, discard }: DiscardDialogProps) {
  const { t } = useTranslation();
  return (
    <Confirm
      open={isAsking}
      onClose={stay}
      title={t('edit.discard')}
      action={t('common.undone')}
      onConfirm={discard}
    />
  );
}

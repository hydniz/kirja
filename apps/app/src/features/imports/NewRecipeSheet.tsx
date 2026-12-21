import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useServerFeatures } from '@/features/ai/features';
import { ListRow, Sheet } from '@/ui';
import { useImports } from './ImportWatcher';

/** Writing by hand or reading a recipe from a photo, a page or a text. */
export function NewRecipeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const features = useServerFeatures();
  const items = useImports();
  const go = (path: Parameters<typeof router.push>[0]) => {
    onClose();
    router.push(path);
  };
  return (
    <Sheet open={open} onClose={onClose} title={t('recipes.new')}>
      <ListRow icon="edit" label={t('import.manual')} onPress={() => go('/recipe/new')} />
      {features?.aiPhotoImport ? (
        <ListRow
          icon="camera"
          label={t('import.fromPhoto')}
          onPress={() => go('/recipe/import?kind=photo')}
        />
      ) : null}
      {(features?.urlImport ?? true) ? (
        <ListRow
          icon="link"
          label={t('import.fromLink')}
          onPress={() => go('/recipe/import?kind=url')}
        />
      ) : null}
      <ListRow
        icon="document"
        label={t('import.fromText')}
        onPress={() => go('/recipe/import?kind=text')}
      />
      {items.length > 0 ? (
        <ListRow
          icon="archive"
          label={t('import.list')}
          value={String(items.length)}
          onPress={() => go('/recipe/import?kind=photo')}
        />
      ) : null}
    </Sheet>
  );
}

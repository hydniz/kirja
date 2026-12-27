import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { StoreForm } from '@/features/shopping/StoreForm';
import { useShopping } from '@/features/shopping/use-shopping';

const nothingChecked = {};

export default withTour('store', StoreScreen);

function StoreScreen() {
  const { id, list, order } = useLocalSearchParams<{
    id?: string;
    list?: string;
    /** Aisles as they were walked through, for a new store. */
    order?: string;
  }>();
  const shopping = useShopping(list ?? null, nothingChecked);
  if (!shopping) return null;
  const store = shopping.stores.find((row) => row.id === id) ?? null;
  return (
    <StoreForm
      key={store?.id ?? 'new'}
      store={store}
      listId={list ?? null}
      learned={order?.split(',')}
    />
  );
}

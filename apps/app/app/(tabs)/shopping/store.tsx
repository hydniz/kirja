import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { StoreForm } from '@/features/shopping/StoreForm';
import { useShopping } from '@/features/shopping/use-shopping';

const nothingChecked = {};

export default withTour('store', StoreScreen);

function StoreScreen() {
  const { id, list } = useLocalSearchParams<{ id?: string; list?: string }>();
  const shopping = useShopping(list ?? null, nothingChecked);
  if (!shopping) return null;
  const store = shopping.stores.find((row) => row.id === id) ?? null;
  return <StoreForm key={store?.id ?? 'new'} store={store} listId={list ?? null} />;
}

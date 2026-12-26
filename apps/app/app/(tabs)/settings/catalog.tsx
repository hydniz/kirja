import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { CatalogScreen } from '@/features/catalog/CatalogScreen';

export default withTour('catalog', CatalogRoute);

function CatalogRoute() {
  const { search = '' } = useLocalSearchParams<{ search?: string }>();
  return <CatalogScreen key={search} initialSearch={search} />;
}

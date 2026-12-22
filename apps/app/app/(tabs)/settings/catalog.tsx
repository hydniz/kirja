import { useLocalSearchParams } from 'expo-router';
import { CatalogScreen } from '@/features/catalog/CatalogScreen';

export default function CatalogRoute() {
  const { search = '' } = useLocalSearchParams<{ search?: string }>();
  return <CatalogScreen key={search} initialSearch={search} />;
}

import { useLocalSearchParams } from 'expo-router';
import { ScanReview } from '@/features/pantry/ScanReview';

export default function ScanRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ScanReview key={id} id={id} />;
}

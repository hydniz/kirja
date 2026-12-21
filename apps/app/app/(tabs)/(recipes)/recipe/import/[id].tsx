import { useLocalSearchParams } from 'expo-router';
import { ImportReview } from '@/features/imports/ImportReview';

export default function ImportReviewRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ImportReview key={id} id={id} />;
}

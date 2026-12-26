import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { ImportReview } from '@/features/imports/ImportReview';

export default withTour('review', ImportReviewRoute);

function ImportReviewRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ImportReview key={id} id={id} />;
}

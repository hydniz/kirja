import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { LeftoverScreen } from '@/features/pantry/LeftoverScreen';

export default withTour('leftovers', LeftoverRoute);

function LeftoverRoute() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  return <LeftoverScreen key={date} initial={date ?? null} />;
}

import { useLocalSearchParams } from 'expo-router';
import { LeftoverScreen } from '@/features/pantry/LeftoverScreen';

export default function LeftoverRoute() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  return <LeftoverScreen key={date} initial={date ?? null} />;
}

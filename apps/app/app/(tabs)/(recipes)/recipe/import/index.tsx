import { useLocalSearchParams } from 'expo-router';
import { ImportScreen } from '@/features/imports/ImportScreen';

export default function ImportRoute() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  return <ImportScreen initial={kind === 'url' || kind === 'text' ? kind : 'photo'} />;
}

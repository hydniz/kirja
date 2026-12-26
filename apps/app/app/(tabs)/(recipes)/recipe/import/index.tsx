import { withTour } from '@/features/tour/Tour';
import { useLocalSearchParams } from 'expo-router';
import { ImportScreen } from '@/features/imports/ImportScreen';

export default withTour('import', ImportRoute);

function ImportRoute() {
  const { kind, shared } = useLocalSearchParams<{ kind?: string; shared?: string }>();
  return (
    <ImportScreen
      initial={kind === 'url' || kind === 'text' ? kind : 'photo'}
      shared={shared ?? null}
    />
  );
}

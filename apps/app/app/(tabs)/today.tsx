import { Redirect } from 'expo-router';
import { TodayScreen } from '@/features/today/TodayScreen';
import { useSimpleView } from '@/theme/theme';

export default function Today() {
  return useSimpleView() ? <TodayScreen /> : <Redirect href="/" />;
}

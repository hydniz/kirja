import { useLocalSearchParams } from 'expo-router';
import { Welcome } from '@/features/session/Welcome';

/** Also the target of the code an admin shows to a new phone, then with the server. */
export default function WelcomeScreen() {
  const { server } = useLocalSearchParams<{ server?: string }>();
  return <Welcome server={server} />;
}

import type { ConfigContext, ExpoConfig } from 'expo/config';
import { withPodfile } from 'expo/config-plugins';

/** Countdowns on the lock screen of an iPhone, see docs/IOS_FREE_ACCOUNT.md. */
const liveActivities = process.env.KIRJA_IOS_LIVE_ACTIVITIES === '1';

/** The entry in the share sheet of an iPhone, see docs/IOS_FREE_ACCOUNT.md. */
const iosShare = process.env.KIRJA_IOS_SHARE === '1';

/** Everything that does not depend on the environment is in app.json. */
export default function config({ config }: ConfigContext): ExpoConfig {
  const app = {
    ...(config as ExpoConfig),
    extra: { ...config.extra, liveActivities },
    plugins: [...(config.plugins ?? []), sharing(config.ios!.bundleIdentifier!)],
  };
  if (!liveActivities) return withoutWidgets(app);
  const bundleIdentifier = app.ios!.bundleIdentifier!;
  return {
    ...app,
    plugins: [
      ...(app.plugins ?? []),
      [
        'expo-widgets',
        {
          bundleIdentifier: `${bundleIdentifier}.widgets`,
          groupIdentifier: `group.${bundleIdentifier}`,
          widgets: [],
        },
      ],
    ],
  };
}

/** Lets other apps hand links, texts and photos to the import. */
const sharing = (bundleIdentifier: string): [string, object] => [
  'expo-sharing',
  {
    android: {
      enabled: true,
      singleShareMimeTypes: ['text/plain', 'image/*'],
      multipleShareMimeTypes: ['image/*'],
    },
    ios: {
      enabled: iosShare,
      appGroupId: `group.${bundleIdentifier}`,
      activationRule: {
        supportsText: true,
        supportsWebUrlWithMaxCount: 1,
        supportsImageWithMaxCount: 20,
      },
    },
  },
];

/** Leaves the packages for Live Activities out of the app, so nothing of them needs a permission. */
const withoutWidgets = (app: ExpoConfig) =>
  withPodfile(app, (podfile) => {
    const all = 'use_expo_modules!';
    const some = `${all}(exclude: ['expo-widgets', '@expo/ui'])`;
    const { contents } = podfile.modResults;
    if (!contents.includes(some)) podfile.modResults.contents = contents.replace(all, some);
    return podfile;
  });

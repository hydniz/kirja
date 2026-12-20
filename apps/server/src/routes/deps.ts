import type { HttpDeps, createRouter } from '../http';
import type { MediaStorage } from '../media/storage';
import type { ChangeNotifier } from '../sync/notifier';

export interface RouteDeps extends HttpDeps {
  handle: ReturnType<typeof createRouter>;
  storage: MediaStorage;
  notifier: ChangeNotifier;
}

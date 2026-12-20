import { Directory, File, Paths } from 'expo-file-system';
import type { MediaFiles } from './media-queue';

const folder = new Directory(Paths.document, 'photos');

export const mediaFiles: MediaFiles = {
  async keep(mediaId, source) {
    if (!folder.exists) folder.create({ intermediates: true });
    const target = new File(folder, `${mediaId}.jpg`);
    await new File(source).copy(target);
    // The path of the app folder changes with updates on iOS, so only the name is stored.
    return target.name;
  },
  async show(name) {
    const file = new File(folder, name);
    return file.exists ? file.uri : null;
  },
  async append(form, mediaId, name) {
    const file = new File(folder, name);
    if (!file.exists) return false;
    // React Native reads the file itself when it gets this shape instead of a Blob.
    form.append(mediaId, { uri: file.uri, name, type: 'image/jpeg' } as unknown as Blob);
    return true;
  },
  async remove(name) {
    const file = new File(folder, name);
    if (file.exists) file.delete();
  },
  async clear() {
    if (folder.exists) folder.delete();
  },
};

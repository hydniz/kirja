import type { Recipe } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AddPhotos, PhotoRows } from '@/features/photos/PhotoRows';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Input } from '@/ui';
import type { GalleryPhoto } from './queries';
import { addPhotos, orderPhotos, removePhoto } from './store';

/** The gallery of a saved recipe. Changes apply at once, photos are not part of versions. */
export function RecipePhotos({ recipe, photos }: { recipe: Recipe; photos: GalleryPhoto[] }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const own = photos
    .filter((photo) => photo.role === 'gallery')
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return (
    <View style={styles.content}>
      <PhotoRows
        photos={own}
        coverId={recipe.coverMediaId}
        onOrder={(next) =>
          void orderPhotos(
            db,
            next.map(({ id }) => id),
          )
        }
        onCover={(photo) =>
          void db.write((tx) => tx.update('recipes', recipe.id, { coverMediaId: photo.mediaId }))
        }
        onRemove={(photo) => void removePhoto(db, photo, recipe)}
        details={(photo) => (
          <Caption
            key={photo.caption}
            label={t('photos.caption')}
            initial={photo.caption ?? ''}
            onSave={(caption) =>
              void db.write((tx) =>
                tx.update('recipeMedia', photo.id, { caption: caption.trim() || null }),
              )
            }
          />
        )}
      />
      <AddPhotos recipeId={recipe.id} onAdded={(ids) => void addPhotos(db, recipe.id, ids)} />
    </View>
  );
}

function Caption({
  label,
  initial,
  onSave,
}: {
  label: string;
  initial: string;
  onSave: (caption: string) => void;
}) {
  const [text, setText] = useState(initial);
  return (
    <Input
      label={label}
      hideLabel
      value={text}
      maxLength={300}
      onChangeText={setText}
      onBlur={() => {
        if (text !== initial) onSave(text);
      }}
    />
  );
}

const styles = StyleSheet.create({ content: { gap: space.lg } });

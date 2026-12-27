import { api, type PackagedProduct, type ProductAnswer } from '@kirja/contracts';
import { readBarcodeNumber, textLanguage } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { findPackage } from '@/features/catalog/store';
import { useShopper } from '@/features/plan/use-plan';
import { useApp } from '@/features/session/AppProvider';
import { choosePhotos, takePhoto } from '@/lib/photos';
import { space } from '@/theme/tokens';
import { Button, Input, Spinner, Text } from '@/ui';
import { BarcodeCamera, canFilm } from './BarcodeCamera';
import { readBarcodePhoto } from './read-barcode-photo';

/** A package that was scanned, with what is known about it. */
export interface ScannedPackage {
  code: string;
  product: PackagedProduct | null;
  /** Null when the household has entered it before. */
  source: 'openFoodFacts' | null;
  /** Why there is no product. */
  reason: ProductAnswer['reason'];
}

interface PackageScannerProps {
  onFound: (found: ScannedPackage) => void;
  onCancel: () => void;
}

/** Reads the barcode of a package with the camera, from a photo or typed in. */
export function PackageScanner({ onFound, onCancel }: PackageScannerProps) {
  const { t } = useTranslation();
  const { db, api: client } = useApp();
  const shopper = useShopper();
  const [films, setFilms] = useState(canFilm);
  const [typed, setTyped] = useState('');
  const [state, setState] = useState<'ready' | 'busy' | 'noCode' | 'noCamera'>('ready');
  const number = readBarcodeNumber(typed);

  async function look(code: string) {
    if (!shopper) return;
    setState('busy');
    const own = await findPackage(db.orm, shopper.householdId, code);
    if (own) {
      const { text: name, quantity, unit } = own;
      const product = { name, quantity, unit, energy: null };
      return onFound({ code, product, source: null, reason: null });
    }
    const answer = await client
      .call(api.product, { params: { code }, query: { language: textLanguage(shopper.language) } })
      .catch((): ProductAnswer => ({ product: null, reason: 'unavailable' }));
    onFound({ code, ...answer, source: 'openFoodFacts' });
  }
  async function readPhoto(uris: string[] | null) {
    if (uris === null) return setState('noCamera');
    const [uri] = uris;
    if (!uri) return;
    setState('busy');
    const code = await readBarcodePhoto(client, uri).catch(() => null);
    if (code) await look(code);
    else setState('noCode');
  }
  const busy = state === 'busy';
  return (
    <View style={styles.box}>
      {films && !busy ? (
        <BarcodeCamera
          onCode={(code) => void look(code)}
          onFail={() => {
            setFilms(false);
            setState('noCamera');
          }}
        />
      ) : null}
      {busy ? (
        <View style={styles.busy} role="status">
          <Spinner />
          <Text color="inkMuted">{t('barcode.looking')}</Text>
        </View>
      ) : null}
      {state === 'noCode' || state === 'noCamera' ? (
        <Text color="danger" role="alert">
          {t(state === 'noCode' ? 'barcode.notFound' : 'photos.noCamera')}
        </Text>
      ) : null}
      <Input
        label={t('barcode.number')}
        value={typed}
        inputMode="numeric"
        maxLength={20}
        error={typed.replace(/\D/g, '').length >= 13 && !number ? t('barcode.wrong') : undefined}
        onChangeText={setTyped}
        onSubmitEditing={() => number && void look(number)}
      />
      <View style={styles.buttons}>
        <Button
          kind="primary"
          label={t('barcode.lookUp')}
          disabled={!number || busy}
          onPress={() => number && void look(number)}
        />
        {films ? null : (
          <Button
            icon="camera"
            label={t('barcode.photograph')}
            disabled={busy}
            onPress={() => void takePhoto(0.5).then(readPhoto)}
          />
        )}
        <Button
          icon="image"
          label={t('barcode.fromPhoto')}
          disabled={busy}
          onPress={() => void choosePhotos(1, 0.5).then(readPhoto)}
        />
        <Button kind="quiet" label={t('barcode.byHand')} onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.lg, paddingTop: space.xs },
  busy: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});

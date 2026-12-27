import type { Deviation } from '@kirja/contracts';
import { addDays, applyDeviations, diffContent, formatNumber } from '@kirja/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, Pressable } from 'react-native';
import { eq } from 'drizzle-orm';
import { tables } from '@/data/tables';
import { useActiveHousehold, useTasters } from '@/features/household/use-household';
import { deduct } from '@/features/pantry/store';
import { usePantryUse } from '@/features/pantry/use-pantry';
import { useShopper } from '@/features/plan/use-plan';
import { Photo } from '@/features/photos/Photo';
import { AddPhotos } from '@/features/photos/PhotoRows';
import { ChangeList } from '@/features/recipes/ChangeList';
import type { RecipeData, RecipeView } from '@/features/recipes/queries';
import { round, stepFor } from '@/features/recipes/servings';
import { contentOf, createVariant, saveVersion, setBestVersion } from '@/features/recipes/store';
import { useAuthor, useOwnCopy } from '@/features/recipes/use-recipe';
import { useApp } from '@/features/session/AppProvider';
import { useAmountText } from '@/lib/amount';
import { formatDayLong } from '@/lib/format';
import { platform } from '@/lib/platform';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { useToday } from '@/lib/week';
import { useSimpleView } from '@/theme/theme';
import { space } from '@/theme/tokens';
import {
  Spot,
  BackButton,
  DiscardDialog,
  Button,
  Chip,
  DateField,
  Field,
  Icon,
  IconButton,
  Input,
  ListRow,
  Screen,
  Section,
  Stepper,
  Switch,
  Tabs,
  Text,
} from '@/ui';
import { changesRecipe, describeDeviation } from './describe';
import { clearDraft, type CookDraft } from './draft';
import { addGuest, saveCookLog, type Verdict } from './store';

type Keep = 'version' | 'variant' | 'none';

interface CookLogFormProps {
  data: RecipeData;
  view: RecipeView;
  /** What cook mode collected, null when the dish is logged afterwards. */
  draft: CookDraft | null;
  /** What the plan knows about it already. */
  known?: { date?: string; servings?: number; tasterIds?: string[] };
  /** Where to go after saving, the recipe otherwise. */
  backToHistory?: boolean;
}

/** Ratings, notes, tasters and what was done differently, after cooking. */
export function CookLogForm({ data, view, draft, known, backToHistory }: CookLogFormProps) {
  const { t, i18n } = useTranslation();
  const isSimple = useSimpleView();
  const { db } = useApp();
  const amountText = useAmountText();
  const author = useAuthor();
  const ownCopy = useOwnCopy();
  const household = useActiveHousehold();
  const shopper = useShopper();
  const tasters = useTasters(household?.id ?? '');
  const { recipe, library } = data;
  const { version, variant } = view;

  const today = useToday();
  const recentDays = [today, addDays(today, -1), addDays(today, -2)];
  const [date, setDate] = useState(known?.date && known.date < today ? known.date : today);
  const [isOtherDay, setOtherDay] = useState(!recentDays.includes(date));
  const [servings, setServings] = useState(draft?.servings ?? known?.servings ?? version.servings);
  const [overall, setOverall] = useState<number | null>(null);
  const [taste, setTaste] = useState<number | null>(null);
  const [effort, setEffort] = useState<'easy' | 'ok' | 'hard' | null>(null);
  const [result, setResult] = useState<'failed' | 'ok' | 'great' | null>(null);
  const [again, setAgain] = useState<'yes' | 'maybe' | 'no' | null>(null);
  const [notes, setNotes] = useState('');
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [deviations, setDeviations] = useState<Deviation[]>(draft?.deviations ?? []);
  const [freeText, setFreeText] = useState('');
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>(() =>
    Object.fromEntries((known?.tasterIds ?? []).map((id) => [id, 'neutral'])),
  );
  const [guest, setGuest] = useState('');
  const changing = deviations.filter(changesRecipe);
  const [keep, setKeep] = useState<Keep>(changing.length > 0 ? 'version' : 'none');
  const [variantName, setVariantName] = useState('');
  // What is quick to answer comes first, the rest waits here.
  const [showsMore, setShowsMore] = useState(false);
  const servingsText = t('recipe.servings', {
    count: Math.ceil(servings),
    amount: formatNumber(round(servings), i18n.language, true),
  });
  const [busy, setBusy] = useState(false);
  // What cook mode collected counts as unsaved, as does anything typed here.
  const isDirty =
    draft !== null ||
    [overall, taste, effort, result, again].some((value) => value !== null) ||
    notes.trim() !== '' ||
    photoIds.length > 0 ||
    deviations.length > 0 ||
    guest.trim() !== '' ||
    freeText.trim() !== '' ||
    Object.keys(verdicts).length > (known?.tasterIds?.length ?? 0) ||
    Object.values(verdicts).some((verdict) => verdict !== 'neutral');
  const { leave, ...guard } = useLeaveGuard(isDirty);

  const before = contentOf(version);
  const after = applyDeviations(before, changing, platform.newId);
  const changes = changing.length > 0 ? diffContent(before, after) : [];
  const bestRating = averageRating(data, variant.bestVersionId ?? version.id);
  const [markBest, setMarkBest] = useState(true);
  const betterThanBest = overall !== null && (bestRating === null || overall > bestRating);

  const uses = usePantryUse(after, servings / version.servings);
  const [deducting, setDeducting] = useState(true);

  const needsName = changes.length > 0 && keep === 'variant' && variantName.trim() === '';
  const [nameMissing, setNameMissing] = useState(false);
  const written = (note: string): Deviation => ({
    id: platform.newId(),
    kind: 'free_text',
    targetId: null,
    timerId: null,
    from: null,
    to: null,
    note,
  });

  async function save() {
    if (needsName) return setNameMissing(true);
    setBusy(true);
    try {
      // What stands in a field counts, also without a tap on "Add".
      const allDeviations = freeText.trim()
        ? [...deviations, written(freeText.trim())]
        : deviations;
      const allVerdicts = { ...verdicts };
      if (guest.trim() && household) {
        allVerdicts[(await addGuest(db, household.id, guest.trim())).id] = 'neutral';
        // Nobody is added twice when saving has to be tried again.
        setVerdicts(allVerdicts);
        setGuest('');
      }
      let recipeId = recipe.id;
      let versionId = version.id;
      let variantId = variant.id;
      // Logs of collection recipes go to an own copy.
      if (library.kind === 'collection') {
        const copy = await ownCopy(recipe.id, version.id);
        recipeId = copy.recipeId;
        versionId = copy.versionId;
        const [row] = await db.orm
          .select({ variantId: tables.recipeVersions.variantId })
          .from(tables.recipeVersions)
          .where(eq(tables.recipeVersions.id, versionId));
        variantId = row?.variantId ?? variantId;
      }
      const id = platform.newId();
      let resultingVersionId: string | null = null;
      if (changes.length > 0 && keep === 'version') {
        resultingVersionId = await saveVersion(db, author, versionId, {
          content: after,
          isMinor: false,
          changeNote: null,
          createdFromSessionId: id,
        });
      } else if (changes.length > 0 && keep === 'variant' && variantName.trim()) {
        const created = await createVariant(db, author, versionId, {
          name: variantName.trim(),
          description: '',
          dietTags: variant.dietTags,
          excludedIngredients: variant.excludedIngredients,
        });
        resultingVersionId =
          (await saveVersion(db, author, created.versionId, {
            content: after,
            isMinor: false,
            changeNote: null,
            createdFromSessionId: id,
          })) ?? created.versionId;
      }
      const isToday = date === today;
      await saveCookLog(db, author, {
        id,
        resultingVersionId,
        recipeId,
        variantId,
        versionId,
        servings,
        startedAt: isToday ? (draft?.startedAt ?? null) : null,
        // Nobody asks for the time of an earlier day, noon is never on the wrong date.
        finishedAt: isToday ? Date.now() : new Date(`${date}T12:00:00`).getTime(),
        activeSeconds: draft && draft.activeSeconds > 0 ? draft.activeSeconds : null,
        deviations: allDeviations,
        ratingOverall: overall,
        ratingTaste: taste,
        effort,
        result,
        cookAgain: again,
        notes: notes.trim(),
        photoIds,
        feedback: Object.entries(allVerdicts).map(([tasterId, verdict]) => ({
          tasterId,
          verdict,
          note: null,
        })),
      });
      if (resultingVersionId && keep === 'version' && betterThanBest && markBest) {
        const [row] = await db.orm
          .select()
          .from(tables.recipeVariants)
          .where(eq(tables.recipeVariants.id, variantId));
        if (row) await setBestVersion(db, row, resultingVersionId);
      }
      if (deducting && shopper) {
        await deduct(
          db,
          shopper,
          uses.map((use) => ({ id: use.item.id, taken: use.taken })),
        );
      }
      await clearDraft(db, recipe.id);
      leave(() => {
        router.replace({ pathname: '/recipe/[id]', params: { id: recipeId } });
        if (backToHistory) router.navigate('/plan/history');
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      title={t('cook.log')}
      before={<BackButton />}
      actions={
        isSimple ? null : (
          <Button kind="primary" label={t('common.save')} disabled={busy} onPress={save} />
        )
      }
    >
      <View style={styles.page}>
        <Text variant="title">{view.content.title}</Text>
        {isSimple ? null : (
          <Text color="inkMuted">
            {[
              isOtherDay
                ? formatDayLong(date)
                : t(`cook.day${recentDays.indexOf(date)}` as 'cook.day0'),
              servingsText,
            ].join(', ')}
          </Text>
        )}

        <Spot name="log.rating">
          <Section title={t(isSimple ? 'cook.howWasIt' : 'cook.rating')}>
            <Stars label={t('cook.overall')} value={overall} onChange={setOverall} />
          </Section>
        </Spot>

        <Section title={t('cook.notes')}>
          <Input
            label={t('cook.notes')}
            hideLabel
            multiline
            minHeight={96}
            value={notes}
            onChangeText={setNotes}
          />
        </Section>

        <Section title={t('cook.photos')}>
          {photoIds.length > 0 ? (
            <View style={styles.row}>
              {photoIds.map((mediaId) => (
                <View key={mediaId}>
                  <Photo
                    mediaId={mediaId}
                    size="320"
                    title={view.content.title}
                    style={styles.photo}
                  />
                  <View style={styles.removePhoto}>
                    <IconButton
                      icon="close"
                      label={t('cook.removePhoto')}
                      caption={null}
                      onPress={() => setPhotoIds(photoIds.filter((id) => id !== mediaId))}
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <AddPhotos recipeId={recipe.id} onAdded={(ids) => setPhotoIds([...photoIds, ...ids])} />
        </Section>

        {isSimple ? null : (
          <Spot name="log.more">
            <Pressable
              role="button"
              aria-expanded={showsMore}
              onPress={() => setShowsMore(!showsMore)}
              style={styles.more}
            >
              <Icon name={showsMore ? 'chevronDown' : 'forward'} size={18} color="inkMuted" />
              <View style={styles.grow}>
                <Text variant="bodyBold">{t('cook.more')}</Text>
                <Text variant="small" color="inkMuted">
                  {t('cook.moreHint')}
                </Text>
              </View>
            </Pressable>
          </Spot>
        )}
        {showsMore ? (
          <>
            <View style={styles.row}>
              {recentDays.map((day, index) => (
                <Chip
                  key={day}
                  single
                  label={t(`cook.day${index}` as 'cook.day0')}
                  selected={!isOtherDay && date === day}
                  onPress={() => {
                    setOtherDay(false);
                    setDate(day);
                  }}
                />
              ))}
              <Chip
                single
                label={t('cook.otherDay')}
                selected={isOtherDay}
                onPress={() => setOtherDay(true)}
              />
            </View>
            <View style={styles.row}>
              <Stepper
                value={servings}
                min={stepFor(servings, -1)}
                max={999}
                step={stepFor(servings, 1)}
                onChange={setServings}
                text={servingsText}
                decreaseLabel={t('recipe.decrease')}
                increaseLabel={t('recipe.increase')}
              />
            </View>

            {isOtherDay ? (
              <DateField
                label={t('plan.day')}
                value={date}
                emptyText=""
                max={today}
                isRequired
                onChange={(day) => day && setDate(day)}
              />
            ) : null}
            <Section title={t('cook.details')}>
              <Stars label={t('cook.taste')} value={taste} onChange={setTaste} />
              <Field label={t('cook.effort')}>
                <Tabs
                  label={t('cook.effort')}
                  value={effort}
                  onChange={setEffort}
                  options={(['easy', 'ok', 'hard'] as const).map((value) => ({
                    value,
                    label: t(`cook.effort_${value}`),
                  }))}
                />
              </Field>
              <Field label={t('cook.result')}>
                <Tabs
                  label={t('cook.result')}
                  value={result}
                  onChange={setResult}
                  options={(['failed', 'ok', 'great'] as const).map((value) => ({
                    value,
                    label: t(`cook.result_${value}`),
                  }))}
                />
              </Field>
              <Field label={t('cook.again')}>
                <Tabs
                  label={t('cook.again')}
                  value={again}
                  onChange={setAgain}
                  options={(['yes', 'maybe', 'no'] as const).map((value) => ({
                    value,
                    label: t(`cook.again_${value}`),
                  }))}
                />
              </Field>
            </Section>
            {household ? (
              <Spot name="log.tasters">
                <Section title={t('cook.tasters')}>
                  {(tasters ?? []).map((taster) => (
                    <View key={taster.id} style={styles.taster}>
                      <Text style={styles.grow}>{taster.name}</Text>
                      {(
                        [
                          ['loved', 'heart'],
                          ['liked', 'thumbUp'],
                          ['disliked', 'thumbDown'],
                        ] as const
                      ).map(([verdict, icon]) => (
                        <IconButton
                          key={verdict}
                          icon={icon}
                          kind={verdicts[taster.id] === verdict ? 'selected' : 'quiet'}
                          label={t(`cook.verdict_${verdict}`, { name: taster.name })}
                          onPress={() => {
                            const next = { ...verdicts };
                            if (next[taster.id] === verdict) next[taster.id] = 'neutral';
                            else next[taster.id] = verdict;
                            setVerdicts(next);
                          }}
                        />
                      ))}
                      <Chip
                        label={t('cook.ateAlong')}
                        selected={taster.id in verdicts}
                        onPress={() => {
                          const next = { ...verdicts };
                          if (taster.id in next) delete next[taster.id];
                          else next[taster.id] = 'neutral';
                          setVerdicts(next);
                        }}
                      />
                    </View>
                  ))}
                  <View style={styles.row}>
                    <View style={styles.grow}>
                      <Input label={t('cook.guest')} value={guest} onChangeText={setGuest} />
                    </View>
                    <Button
                      label={t('common.add')}
                      disabled={!guest.trim()}
                      onPress={async () => {
                        const created = await addGuest(db, household.id, guest.trim());
                        setVerdicts({ ...verdicts, [created.id]: 'neutral' });
                        setGuest('');
                      }}
                    />
                  </View>
                </Section>
              </Spot>
            ) : null}
          </>
        ) : null}

        {showsMore || (deviations.length > 0 && !isSimple) ? (
          <Spot name="log.differences">
            <Section title={t('cook.differences')}>
              {deviations.map((deviation) => (
                <View key={deviation.id} style={styles.taster}>
                  <Text style={styles.grow}>
                    {describeDeviation(deviation, t, view.content.language)}
                  </Text>
                  <IconButton
                    icon="close"
                    kind="quiet"
                    label={t('common.remove')}
                    onPress={() => setDeviations(deviations.filter((item) => item !== deviation))}
                  />
                </View>
              ))}
              <View style={styles.row}>
                <View style={styles.grow}>
                  <Input
                    label={t('cook.otherChange')}
                    value={freeText}
                    onChangeText={setFreeText}
                  />
                </View>
                <Button
                  label={t('common.add')}
                  disabled={!freeText.trim()}
                  onPress={() => {
                    setDeviations([...deviations, written(freeText.trim())]);
                    setFreeText('');
                  }}
                />
              </View>
            </Section>
          </Spot>
        ) : null}

        {uses.length > 0 ? (
          <View>
            <Switch label={t('pantry.deduct')} value={deducting} onChange={setDeducting} />
            {deducting
              ? uses.map((use) => (
                  <ListRow
                    key={use.item.id}
                    label={use.item.text}
                    value={amountText({ quantity: use.taken, unit: use.unit }, use.product)}
                  />
                ))
              : null}
          </View>
        ) : null}

        {changes.length > 0 ? (
          <Section title={t('cook.keep')}>
            <ChangeList changes={changes} language={view.content.language} />
            <Tabs
              label={t('cook.keep')}
              value={keep}
              onChange={setKeep}
              options={[
                { value: 'version', label: t('cook.keepVersion') },
                { value: 'variant', label: t('cook.keepVariant') },
                { value: 'none', label: t('cook.keepNone') },
              ]}
            />
            {keep === 'variant' ? (
              <Input
                label={t('cook.variantName')}
                need="required"
                error={nameMissing && needsName ? t('cook.variantNameMissing') : undefined}
                value={variantName}
                onChangeText={setVariantName}
              />
            ) : null}
            {keep === 'version' && betterThanBest ? (
              <Switch label={t('cook.markBest')} value={markBest} onChange={setMarkBest} />
            ) : null}
          </Section>
        ) : null}
      </View>
      {isSimple ? (
        <Button
          size="large"
          kind="primary"
          label={t('common.save')}
          disabled={busy}
          onPress={save}
        />
      ) : null}
      <DiscardDialog {...guard} />
    </Screen>
  );
}

function Stars({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.taster} role="radiogroup" aria-label={label}>
      <Text style={styles.grow}>{label}</Text>
      {[1, 2, 3, 4, 5].map((stars) => (
        <IconButton
          key={stars}
          icon={value !== null && stars <= value ? 'star' : 'starOutline'}
          kind="quiet"
          label={t('cook.stars', { count: stars })}
          caption={String(stars)}
          onPress={() => onChange(value === stars ? null : stars)}
        />
      ))}
    </View>
  );
}

/** Mean overall rating of the logs of one version, null without ratings. */
function averageRating(data: RecipeData, versionId: string) {
  const ratings = data.sessions
    .filter((session) => session.versionId === versionId && session.ratingOverall !== null)
    .map((session) => session.ratingOverall!);
  return ratings.length === 0
    ? null
    : ratings.reduce((sum, value) => sum + value, 0) / ratings.length;
}

const styles = StyleSheet.create({
  more: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56 },
  page: { gap: space.xl, maxWidth: 760, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
  taster: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  photo: { width: 112, height: 112, borderRadius: 8 },
  removePhoto: { position: 'absolute', top: space.xs, right: space.xs },
});

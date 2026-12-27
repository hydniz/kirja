import {
  detectLanguage,
  ingredientToText,
  normalize,
  parseAmountInput,
  sourcesOf,
  suggestCategories,
  waitingMinutes,
  type RecipeContent,
} from '@kirja/core';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryPicker } from '@/features/library/CategoryPicker';
import { useServerFeatures } from '@/features/ai/features';
import { AiButton, AiStatus } from '@/features/ai/AiProgress';
import { toRecipeText } from '@/features/ai/recipe-text';
import { useLibrary } from '@/features/library/LibraryProvider';
import { LibraryPicker } from '@/features/library/LibrarySheets';
import { useCategories } from '@/features/library/use-libraries';
import { AddPhotos, PhotoRows } from '@/features/photos/PhotoRows';
import { platform } from '@/lib/platform';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { space } from '@/theme/tokens';
import {
  BackButton,
  Button,
  Chip,
  Confirm,
  DiscardDialog,
  Field,
  IconButton,
  Input,
  Section,
  Spot,
  Tabs,
  Tag,
  Text,
  useSpotScroller,
  type InputHandle,
} from '@/ui';
import { LanguagePicker } from '../LanguagePicker';
import { languageName } from '../languages';
import { formatPan, PanSheet } from '../PanSheet';
import {
  emptyIngredient,
  emptyStep,
  followTotal,
  setStep,
  summedMinutes,
  toContent,
  writeStep,
  type Draft,
  type IngredientRow,
} from './draft';
import { highlightIngredient, highlightStep } from './highlight';
import { applyStructure, useStepStructure } from './step-structure';
import { IngredientSuggestions } from '@/features/catalog/IngredientSuggestions';
import { LineEditor } from './LineEditor';
import { SimilarNotice, useSimilar } from './Similar';
import { StepSheet } from './StepSheet';

const { newId } = platform;

/** What belongs to the recipe and not to one of its versions. */
export interface Place {
  libraryId: string;
  tags: string[];
  /** Where the recipe comes from, such as a person or a book. */
  sourceName: string | null;
  categoryIds: string[];
  photoIds: string[];
}

interface RecipeEditorProps {
  heading: string;
  initial: Draft;
  place: Place;
  isNew: boolean;
  /** Name of the library a place points to. */
  libraryName: (id: string) => string;
  /** The gallery of a saved recipe. New recipes keep their photos in the draft. */
  photos?: ReactNode;
  /** A draft that was read or written for the person, to be checked before it is saved. */
  review?: Review;
  /** The web page a new recipe was read from. */
  sourceUrl?: string | null;
  /** Saves and leaves the page. `leave` lifts the guard against losing changes. */
  onSave: (content: RecipeContent, place: Place, leave: (go: () => void) => void) => Promise<void>;
}

export interface Review {
  /** Fields that were hard to read: title, servings, times, ingredients, steps. */
  uncertain: ReadonlySet<string>;
  /** Keys of built-in categories the draft proposes. */
  categoryKeys: readonly string[];
  /** What the draft was read from, shown next to it on wide screens and above it on phones. */
  source: ReactNode;
}

const difficulties = ['easy', 'medium', 'hard'] as const;
const SOURCE_HINTS = 6;
const timeFields = [
  ['prepMin', 'recipe.prep'],
  ['activeMin', 'recipe.active'],
  ['passiveMin', 'recipe.passive'],
  ['totalMin', 'edit.total'],
] as const;

export function RecipeEditor(props: RecipeEditorProps) {
  const { heading, initial, isNew, libraryName, photos, review, sourceUrl = null, onSave } = props;
  // The editor may sit next to the recipe list, so it measures its own room.
  const [room, setRoom] = useState(0);
  const split = room >= 960;
  const unsure = (field: string) => review?.uncertain.has(field) ?? false;
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const categories = useCategories();
  const [draft, storeDraft] = useState(initial);
  const setDraft = (next: (current: Draft) => Draft) =>
    storeDraft((current) => followTotal(current, next(current)));
  const [place, setPlace] = useState(props.place);
  const [tags, setTags] = useState(props.place.tags.join(', '));
  const [source, setSource] = useState(props.place.sourceName ?? '');
  const known = sourcesOf(useLibrary().all);
  const sourceHints = known
    .filter((name) => name !== source && normalize(name).startsWith(normalize(source)))
    .slice(0, SOURCE_HINTS);
  const badServings = !parseAmountInput(draft.servings);
  const [saving, setSaving] = useState(false);
  const [titleMissing, setTitleMissing] = useState(false);
  const titleField = useRef<InputHandle>(null);
  const servingsField = useRef<InputHandle>(null);
  const [sheet, setSheet] = useState<'categories' | 'library' | 'language' | 'pan' | null>(null);
  const [openStep, setOpenStep] = useState<string | null>(null);
  const change = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }));
  const changePlace = (changes: Partial<Place>) =>
    setPlace((current) => ({ ...current, ...changes }));

  const isDirty =
    draft !== initial ||
    place !== props.place ||
    tags !== props.place.tags.join(', ') ||
    source !== (props.place.sourceName ?? '');
  const { leave, ...guard } = useLeaveGuard(isDirty);

  const { language } = draft;
  const content = useMemo(() => toContent(draft, newId), [draft]);
  const lines = content.ingredientGroups.flatMap((group) => group.items);
  const asNew = useMemo(
    () => ({
      title: content.title,
      ingredients: content.ingredientGroups.flatMap((group) =>
        group.items.map((line) => line.displayName),
      ),
      url: sourceUrl,
    }),
    [content, sourceUrl],
  );
  const similar = useSimilar(asNew, isNew);
  const [ignored, setIgnored] = useState<string | null>(null);
  const [isAsking, setAsking] = useState(false);
  const doubled = similar && similar.id !== ignored ? similar : null;
  // What the waiting timers in the steps add up to, shown until the author writes a time.
  const waiting = waitingMinutes(content.steps);
  const calculated: Partial<Record<keyof Draft['times'], string>> = {
    passiveMin: waiting > 0 ? String(waiting) : undefined,
    totalMin: summedMinutes(draft)?.toString(),
  };
  const detected = useMemo(
    () =>
      detectLanguage(
        [draft.title, ...draft.ingredients, ...draft.steps]
          .map((part) => (typeof part === 'string' ? part : part.text))
          .join('\n'),
      ),
    [draft.title, draft.ingredients, draft.steps],
  );
  const suggested = isNew
    ? (categories?.offered ?? []).filter(
        ({ key, id, householdId }) =>
          householdId === null &&
          !place.categoryIds.includes(id) &&
          [
            ...(review?.categoryKeys ?? []),
            ...suggestCategories(
              draft.title,
              lines.map((line) => line.displayName),
            ),
          ].includes(key),
      )
    : [];

  async function save(isWanted = false) {
    if (content.title === '') {
      setTitleMissing(true);
      return titleField.current?.focus();
    }
    if (badServings) return servingsField.current?.focus();
    if (doubled && !isWanted) return setAsking(true);
    setAsking(false);
    setSaving(true);
    try {
      const list = tags.split(',').map((tag) => tag.trim().slice(0, 60));
      const sourceName = source.trim().slice(0, 120) || null;
      await onSave(
        content,
        { ...place, tags: [...new Set(list.filter(Boolean))], sourceName },
        leave,
      );
    } finally {
      setSaving(false);
    }
  }

  /** "Teig:" at the end of a line starts a group, the same as when it is pasted. */
  function asGroup(row: IngredientRow): IngredientRow {
    const name = /^(?:#+\s*(.+)|(\D.*):)\s*$/.exec(row.text);
    return name && !row.isGroup ? { ...row, text: name[1] ?? name[2]!, isGroup: true } : row;
  }

  const features = useServerFeatures();
  const [tooFewSteps, setTooFewSteps] = useState(false);
  const structure = useStepStructure((found) =>
    setDraft((current) => ({
      ...current,
      steps: current.steps.map((row) => applyStructure(row, found)),
    })),
  );
  const structured = (structure.result?.steps ?? []).filter(({ id }) =>
    draft.steps.some((row) => row.id === id),
  ).length;

  const step = draft.steps.find(({ id }) => id === openStep) ?? null;
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.grow}>
      <View style={[styles.bar, { paddingTop: insets.top + space.md }]}>
        <BackButton />
        <Text variant="heading" aria-level={1} numberOfLines={1} style={styles.heading}>
          {heading}
        </Text>
        {review ? <Tag kind="quiet" label={t('ai.draft')} /> : null}
        <Button
          kind="primary"
          label={t('common.save')}
          disabled={saving}
          onPress={() => void save()}
        />
      </View>
      <View
        style={[styles.grow, review && split && styles.split]}
        onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
      >
        {review && split ? <View style={styles.source}>{review.source}</View> : null}
        <ScrollView
          ref={useSpotScroller()}
          keyboardShouldPersistTaps="handled"
          style={styles.grow}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space.xxxl }]}
        >
          {review && !split ? review.source : null}
          <Input
            ref={titleField}
            label={t('edit.title')}
            check={unsure('title')}
            need="required"
            value={draft.title}
            autoFocus={isNew}
            maxLength={200}
            error={titleMissing ? t('edit.titleMissing') : undefined}
            onChangeText={(title) => {
              setTitleMissing(false);
              change({ title });
            }}
          />
          {doubled ? (
            <SimilarNotice recipe={doubled} onIgnore={() => setIgnored(doubled.id)} />
          ) : null}
          <View style={styles.row}>
            <View style={styles.small}>
              <Input
                ref={servingsField}
                label={t('edit.servings')}
                check={unsure('servings')}
                need="required"
                value={draft.servings}
                error={badServings ? t('edit.servingsBad') : undefined}
                inputMode="decimal"
                onChangeText={(servings) => change({ servings })}
              />
            </View>
            <View style={styles.grow}>
              <Input
                label={t('edit.yield')}
                need="optional"
                value={draft.yieldText}
                placeholder={t('edit.yieldHint')}
                maxLength={80}
                onChangeText={(yieldText) => change({ yieldText })}
              />
            </View>
            <Field label={t('pan.title')} need="optional">
              <View style={[styles.tall, styles.panRow]}>
                <Button
                  label={draft.pan ? formatPan(draft.pan, i18n.language) : t('pan.none')}
                  onPress={() => setSheet('pan')}
                />
                {draft.pan ? (
                  <IconButton
                    kind="quiet"
                    icon="trash"
                    label={t('pan.remove')}
                    onPress={() => change({ pan: null })}
                  />
                ) : null}
              </View>
            </Field>
          </View>

          <Section title={t('recipe.ingredients')} check={unsure('ingredients')}>
            <Spot name="editor.ingredients">
              <LineEditor
                rows={draft.ingredients}
                onChange={(ingredients) => change({ ingredients })}
                write={(row, text) => ({ ...row, text })}
                create={(text) => asGroup({ ...emptyIngredient(newId()), text })}
                onBlur={(row) => {
                  const next = asGroup(row);
                  if (next === row) return;
                  change({
                    ingredients: draft.ingredients.map((other) =>
                      other.id === row.id ? next : other,
                    ),
                  });
                }}
                spansOf={(row) =>
                  row.isGroup
                    ? [{ text: row.text, kind: null }]
                    : highlightIngredient(row.text, language)
                }
                below={(row, write) =>
                  row.isGroup ? (
                    <GroupNames row={row} onPick={write} />
                  ) : (
                    <IngredientSuggestions text={row.text} language={language} onPick={write} />
                  )
                }
                isBold={(row) => row.isGroup}
                before={(row, index) =>
                  !row.isGroup &&
                  draft.ingredients.slice(0, index).some((other) => other.isGroup) ? (
                    <View style={styles.inGroup} />
                  ) : null
                }
                labelOf={(index, row) =>
                  `${t(row.isGroup ? 'edit.group' : 'edit.ingredient')} ${index + 1}`
                }
                placeholder={(row) => t(row.isGroup ? 'edit.groupExample' : 'edit.ingredient')}
                addLabel={t('edit.ingredient')}
                addMore={{
                  label: t('edit.group'),
                  create: () => [emptyIngredient(newId(), true), emptyIngredient(newId())],
                }}
                removeLabel={(index) => `${t('common.remove')} ${index + 1}`}
              />
            </Spot>
          </Section>

          <Section
            title={t('recipe.steps')}
            check={unsure('steps')}
            action={
              features?.can.recipes ? (
                <Spot name="editor.structure">
                  <AiButton
                    task={structure}
                    label={t('edit.findStructure')}
                    busyLabel={t('edit.findingStructure')}
                    onPress={() => {
                      const isEnough = content.steps.length > 1;
                      setTooFewSteps(!isEnough);
                      if (isEnough) void structure.start({ recipe: toRecipeText(content) });
                    }}
                  />
                </Spot>
              ) : undefined
            }
          >
            {tooFewSteps && content.steps.length < 2 ? (
              <Text variant="small" color="danger" role="alert">
                {t('edit.structureNeedsSteps')}
              </Text>
            ) : (
              <AiStatus
                task={structure}
                done={
                  structure.isDone
                    ? structured > 0
                      ? t('edit.structureFound', { count: structured })
                      : t('edit.structureNothing')
                    : null
                }
              />
            )}
            <Spot name="editor.steps">
              <LineEditor
                rows={draft.steps}
                onChange={(steps) => change({ steps })}
                write={(row, text) => writeStep(row, text, language, newId)}
                create={(text) => writeStep(emptyStep(newId()), text, language, newId)}
                spansOf={(row) => highlightStep(row.step, lines)}
                labelOf={(index) => t('edit.stepNumber', { number: index + 1 })}
                placeholder={t('edit.step')}
                addLabel={t('edit.step')}
                removeLabel={(index) =>
                  `${t('common.remove')} ${t('edit.stepNumber', { number: index + 1 })}`
                }
                before={(_, index) => (
                  <Text variant="heading" role="none" color="inkMuted" style={styles.number}>
                    {index + 1}
                  </Text>
                )}
                after={(row) => (
                  <View style={styles.rowButton}>
                    <IconButton
                      kind="quiet"
                      icon={row.step.timers.length > 0 ? 'clock' : 'more'}
                      label={`${t('edit.options')} ${draft.steps.indexOf(row) + 1}`}
                      onPress={() => setOpenStep(row.id)}
                    />
                  </View>
                )}
              />
            </Spot>
          </Section>

          <Section title={t('recipe.photos')}>
            {photos ?? (
              <>
                <PhotoRows
                  photos={place.photoIds.map((mediaId) => ({ id: mediaId, mediaId }))}
                  coverId={place.photoIds[0] ?? null}
                  onOrder={(next) => changePlace({ photoIds: next.map(({ mediaId }) => mediaId) })}
                  onCover={({ mediaId }) =>
                    changePlace({
                      photoIds: [mediaId, ...place.photoIds.filter((id) => id !== mediaId)],
                    })
                  }
                  onRemove={({ mediaId }) =>
                    changePlace({ photoIds: place.photoIds.filter((id) => id !== mediaId) })
                  }
                />
                <AddPhotos
                  recipeId={null}
                  onAdded={(ids) =>
                    setPlace((now) => ({ ...now, photoIds: [...now.photoIds, ...ids] }))
                  }
                />
              </>
            )}
          </Section>

          <Section title={t('categories.title')}>
            <View style={styles.chips}>
              {(categories?.all ?? [])
                .filter(({ id }) => place.categoryIds.includes(id))
                .map((category) => (
                  <Chip
                    key={category.id}
                    selected
                    label={categories!.nameOf(category)}
                    onPress={() =>
                      changePlace({
                        categoryIds: place.categoryIds.filter((id) => id !== category.id),
                      })
                    }
                  />
                ))}
              {suggested.map((category) => (
                <Chip
                  key={category.id}
                  suggested
                  selected={false}
                  label={categories!.nameOf(category)}
                  onPress={() => changePlace({ categoryIds: [...place.categoryIds, category.id] })}
                />
              ))}
              <Button
                icon="plus"
                label={t('categories.add')}
                onPress={() => setSheet('categories')}
              />
            </View>
            <Input
              label={t('edit.tags')}
              need="optional"
              value={tags}
              onChangeText={setTags}
              autoCapitalize="none"
            />
            <Input
              label={t('edit.source')}
              need="optional"
              value={source}
              onChangeText={setSource}
            />
            {sourceHints.length > 0 ? (
              <View style={styles.chips}>
                {sourceHints.map((name) => (
                  <Chip
                    key={name}
                    suggested
                    selected={false}
                    label={name}
                    onPress={() => setSource(name)}
                  />
                ))}
              </View>
            ) : null}
          </Section>

          <View style={styles.row}>
            <View style={styles.grow}>
              <Field label={t('edit.library')} need="required">
                <View style={styles.start}>
                  <Button
                    label={libraryName(place.libraryId)}
                    onPress={() => setSheet('library')}
                  />
                </View>
              </Field>
            </View>
            <View style={styles.grow}>
              <Field label={t('edit.language')} need="required">
                <View style={styles.chips}>
                  <Button
                    label={languageName(language, i18n.language)}
                    onPress={() => setSheet('language')}
                  />
                  {isNew && detected && detected !== language ? (
                    <Chip
                      suggested
                      selected={false}
                      label={languageName(detected, i18n.language)}
                      onPress={() => change({ language: detected })}
                    />
                  ) : null}
                </View>
              </Field>
            </View>
          </View>
          <Field label={t('difficulty.title')} need="optional">
            <Tabs
              label={t('difficulty.title')}
              value={draft.difficulty}
              options={difficulties.map((value) => ({ value, label: t(`difficulty.${value}`) }))}
              onChange={(value) =>
                change({ difficulty: value === draft.difficulty ? null : value })
              }
            />
          </Field>
          <Section title={t('edit.times')} check={unsure('times')}>
            <View style={[styles.row, styles.times]}>
              {timeFields.map(([key, label]) => (
                <View key={key} style={styles.time}>
                  <Input
                    label={t(label)}
                    need="optional"
                    value={draft.times[key]}
                    placeholder={calculated[key]}
                    error={
                      draft.times[key].trim() !== '' && parseAmountInput(draft.times[key]) === null
                        ? t('edit.minutesBad')
                        : undefined
                    }
                    inputMode="numeric"
                    onChangeText={(text) => change({ times: { ...draft.times, [key]: text } })}
                  />
                </View>
              ))}
            </View>
          </Section>
          <Input
            label={t('recipe.description')}
            need="optional"
            value={draft.description}
            multiline
            onChangeText={(description) => change({ description })}
          />
          <Input
            label={t('recipe.notes')}
            need="optional"
            value={draft.notes}
            multiline
            onChangeText={(notes) => change({ notes })}
          />
        </ScrollView>
      </View>

      <CategoryPicker
        open={sheet === 'categories'}
        onClose={() => setSheet(null)}
        selected={place.categoryIds}
        onChange={(categoryIds) => changePlace({ categoryIds })}
      />
      <LibraryPicker
        open={sheet === 'library'}
        onClose={() => setSheet(null)}
        title={t('edit.library')}
        onPick={({ id }) => {
          changePlace({ libraryId: id });
          setSheet(null);
        }}
      />
      <LanguagePicker
        open={sheet === 'language'}
        onClose={() => setSheet(null)}
        title={t('edit.language')}
        selected={language}
        onPick={(next) => {
          change({
            language: next,
            ingredients: draft.ingredients.map(inLanguage(language, next)),
          });
          setSheet(null);
        }}
      />
      <PanSheet
        open={sheet === 'pan'}
        onClose={() => setSheet(null)}
        pan={draft.pan}
        clearLabel={t('pan.remove')}
        onChange={(pan) => change({ pan })}
      />
      <StepSheet
        row={step}
        rows={draft.steps}
        language={language}
        onClose={() => setOpenStep(null)}
        onChange={(next) =>
          setDraft((current) => ({
            ...current,
            steps: current.steps.map((row) => (row.id === next.id ? next : row)),
          }))
        }
        onRemove={() => {
          const rest = draft.steps.filter(({ id }) => id !== openStep);
          change({ steps: rest.length > 0 ? rest : [setStep(emptyStep(newId()), {})] });
        }}
      />
      <Confirm
        open={isAsking}
        onClose={() => setAsking(false)}
        title={t('edit.saveTwice')}
        text={doubled ? t('edit.similarText', { title: doubled.title }) : undefined}
        action={t('edit.saveAnyway')}
        onConfirm={() => save(true)}
      />
      <DiscardDialog {...guard} />
    </KeyboardAvoidingView>
  );
}

/** Untouched lines are written in the units of the new language, typed ones stay. */
const inLanguage = (from: string, to: string) => (row: IngredientRow) =>
  row.line && ingredientToText(row.line, from) === row.text
    ? { ...row, text: ingredientToText(row.line, to) }
    : row;

const groupNames = ['dough', 'filling', 'sauce', 'topping', 'glaze'] as const;

/** What a section is for, and the usual ones to pick from, until it has a name. */
function GroupNames({ row, onPick }: { row: IngredientRow; onPick: (text: string) => void }) {
  const { t } = useTranslation();
  if (row.text.trim() !== '') return null;
  return (
    <View style={styles.groupNames}>
      <Text variant="meta" color="inkMuted">
        {t('edit.groupHint')}
      </Text>
      <View style={styles.groupChips}>
        {groupNames.map((name) => (
          <Button
            key={name}
            label={t(`edit.groups.${name}`)}
            onPress={() => onPick(t(`edit.groups.${name}`))}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inGroup: { width: space.md },
  groupNames: { gap: space.sm, paddingBottom: space.md },
  groupChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  panRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-start' },
  split: { flexDirection: 'row', gap: space.lg, paddingLeft: space.xl },
  source: { flex: 1, maxWidth: 640 },
  grow: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
    paddingBottom: space.md,
  },
  heading: { flex: 1, paddingTop: 3 },
  content: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
    gap: space.lg,
  },
  row: { flexDirection: 'row', gap: space.md },
  small: { width: 108 },
  times: { flexWrap: 'wrap' },
  time: { flexGrow: 1, flexBasis: 140 },
  tall: { minHeight: 44, justifyContent: 'center' },
  number: { minWidth: 24, lineHeight: 24, paddingVertical: 10 },
  rowButton: { paddingTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  start: { alignItems: 'flex-start' },
});

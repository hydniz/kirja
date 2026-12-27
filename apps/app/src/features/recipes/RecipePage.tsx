import type { IngredientLine, Pan } from '@kirja/contracts';
import {
  checkDiet,
  effortCheck,
  formatDuration,
  formatNumber,
  ingredientLines,
  panFactor,
  noFilter,
  timeSplit,
  type DietWarning,
} from '@kirja/core';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NutritionPanel } from '@/features/ai/NutritionPanel';
import { RecipeTaskNotices } from '@/features/ai/RecipeTaskNotices';
import { CookActions } from '@/features/cook/CookActions';
import { useLibraryIfShown } from '@/features/library/LibraryProvider';
import { isWritable, useCategories } from '@/features/library/use-libraries';
import { OriginTag } from '@/features/library/RecipeRow';
import { useApp, useUser } from '@/features/session/AppProvider';
import { useSettings } from '@/features/settings/use-settings';
import { PlanDishSheet } from '@/features/plan/PlanDishSheet';
import { WarningReasons } from './WarningReasons';
import { removeEntry } from '@/features/plan/store';
import { useShopper } from '@/features/plan/use-plan';
import { TotalsPanel } from '@/features/totals/TotalsPanel';
import { addRecipeToList, removeRecipeFromList } from '@/features/shopping/store';
import { formatDate, formatDayLong } from '@/lib/format';
import { useStayAwake } from '@/lib/use-stay-awake';
import { isWeb } from '@/lib/platform';
import { useSimpleView, useTheme } from '@/theme/theme';
import { fonts, radius, space } from '@/theme/tokens';
import {
  BackButton,
  Button,
  Chip,
  Icon,
  Reach,
  IconButton,
  Notice,
  Screen,
  Section,
  Spot,
  Stepper,
  Text,
  UndoBar,
  useSplitLayout,
  useSpotScroller,
  type Undo,
} from '@/ui';
import { AmountSheet } from './AmountSheet';
import { Gallery } from './Gallery';
import { amountOf, IngredientList } from './IngredientList';
import { languageName } from './languages';
import { formatPan, PanSheet } from './PanSheet';
import type { RecipeData, RecipeView } from './queries';
import { RecipeMenu } from './RecipeMenu';
import { printRecipe, RecipePrint } from './RecipePrint';
import { round, stepFor } from './servings';
import { StepList } from './StepList';
import { saveForLater, setBestVersion } from './store';
import { useIngredientFacts, useIsSaved, useVariantName } from './use-recipe';

interface RecipePageProps {
  data: RecipeData;
  view: RecipeView;
  onSelect: (selection: { variant?: string; version?: string; language?: string }) => void;
}

export function RecipePage({ data, view, onSelect }: RecipePageProps) {
  useStayAwake();
  const isSimple = useSimpleView();
  const isLarge = useTheme().scale > 1;
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const split = useSplitLayout();
  const { db } = useApp();
  const user = useUser();
  const isSaved = useIsSaved(data.recipe.id);
  const settings = useSettings();
  const factsOf = useIngredientFacts();
  const nameOf = useVariantName(data);
  const { recipe, library, variants, photos, sessionPhotos } = data;
  const { variant, version, content, missing } = view;
  const [menu, setMenu] = useState(false);
  const [choosingPan, setChoosingPan] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [measuring, setMeasuring] = useState<IngredientLine | null>(null);
  const shopper = useShopper();
  const [undo, setUndo] = useState<Undo | null>(null);
  const clearUndo = useCallback(() => setUndo(null), []);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [scale, setScale] = useState<{ factor: number; pan: Pan | null }>({ factor: 1, pan: null });

  const system = settings?.units ?? 'metric';
  const options = { factor: scale.factor, system, language: content.language, factsOf };
  const lines = ingredientLines(content);
  const warnings = checkDiet(variant, ingredientLines(version), (line) => factsOf(line).flags);
  const pictures = [
    ...photos.filter((photo) => photo.role === 'gallery'),
    ...sessionPhotos.filter((photo) => !photos.some(({ mediaId }) => mediaId === photo.mediaId)),
  ];
  const readOnly = library.kind === 'collection';
  const edit = () =>
    router.push({
      pathname: '/recipe/[id]/edit',
      params: { id: recipe.id, version: version.id, language: content.language },
    });
  const servings = version.servings * scale.factor;
  const amount = formatNumber(round(servings), i18n.language, true);
  const servingsText = content.yieldText
    ? `${amount} ${content.yieldText}`
    : t('recipe.servings', { count: Math.ceil(servings), amount });
  const ovenMode = settings?.ovenMode ?? 'top_bottom';

  async function toShopping() {
    if (!shopper) return;
    const id = await addRecipeToList(db, shopper, {
      recipeId: recipe.id,
      version,
      factor: scale.factor,
    });
    setUndo({
      message: t('recipe.onShopping'),
      undo: () => void removeRecipeFromList(db, shopper, id),
    });
  }

  const buttons = (
    <>
      {split ? <View style={styles.grow} /> : <BackButton />}
      {split ? null : <View style={styles.grow} />}
      {isSimple ? null : (
        <Spot name="recipe.plan">
          <IconButton icon="plan" label={t('plan.add')} onPress={() => setPlanning(true)} />
        </Spot>
      )}
      {isSimple ? (
        <IconButton
          icon="bookmark"
          kind={isSaved ? 'selected' : 'outline'}
          label={t(isSaved ? 'recipe.saved' : 'recipe.save')}
          aria-pressed={isSaved}
          onPress={() => void saveForLater(db, user.id, recipe.id, !isSaved)}
        />
      ) : null}
      {isSimple && isWeb ? (
        <IconButton icon="print" label={t('recipe.print')} onPress={() => printRecipe(isLarge)} />
      ) : null}
      {isSimple ? null : (
        <>
          <IconButton icon="edit" label={t('common.edit')} onPress={edit} />
          <Spot name="recipe.menu">
            <IconButton icon="more" label={t('common.more')} onPress={() => setMenu(true)} />
          </Spot>
        </>
      )}
    </>
  );
  return (
    <View style={styles.grow}>
      <ScrollView
        ref={useSpotScroller()}
        contentContainerStyle={{ paddingBottom: insets.bottom + space.xxxl }}
      >
        {/* Buttons with names would cover the picture. */}
        {isLarge ? (
          <View style={[styles.bar, styles.named, { paddingTop: insets.top + space.md }]}>
            {buttons}
          </View>
        ) : null}
        {pictures.length > 0 ? (
          <View>
            <Gallery key={recipe.id} photos={pictures} title={content.title} />
            {isLarge ? null : (
              <View style={[styles.floating, { top: insets.top + space.md }]}>{buttons}</View>
            )}
          </View>
        ) : isLarge ? null : (
          <View style={[styles.bar, { paddingTop: insets.top + space.md }]}>{buttons}</View>
        )}
        <View style={styles.page}>
          <View style={styles.head}>
            <View style={styles.titleRow}>
              <Text variant="display" style={styles.grow}>
                {content.title}
              </Text>
              {data.versions.length > 1 && !isSimple ? (
                <Spot name="recipe.versions">
                  <VersionButton
                    number={version.number}
                    isBest={view.isBest}
                    onPress={() =>
                      router.push({
                        pathname: '/recipe/[id]/versions',
                        params: { id: recipe.id, variant: variant.id },
                      })
                    }
                  />
                </Spot>
              ) : null}
            </View>
            <Facts
              data={data}
              view={view}
              short={isSimple}
              onLanguage={(language) => onSelect({ language })}
            />
            {content.description ? <Text>{content.description}</Text> : null}
            <CookActions data={data} view={view} servings={scale.factor === 1 ? null : servings} />
            {isSimple ? null : <RecipeTaskNotices recipeId={recipe.id} />}
          </View>

          {missing > 0 && !readOnly && !isSimple ? (
            <Notice text={t('recipe.incomplete')}>
              <Button
                label={t('recipe.translate')}
                onPress={() =>
                  router.push({
                    pathname: '/recipe/[id]/translate',
                    params: { id: recipe.id, version: version.id, language: content.language },
                  })
                }
              />
            </Notice>
          ) : null}
          {view.isBest || isSimple ? null : (
            <Notice text={t('recipe.version', { number: version.number })}>
              <Button
                label={t('recipe.showBest')}
                onPress={() => onSelect({ variant: variant.id })}
              />
              {readOnly ? null : (
                <Button
                  label={t('recipe.makeBest')}
                  onPress={() =>
                    void setBestVersion(db, variant, version.id).then(() =>
                      onSelect({ variant: variant.id }),
                    )
                  }
                />
              )}
            </Notice>
          )}

          {variants.length > 1 && !isSimple ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              role="radiogroup"
              aria-label={t('recipe.variants')}
              style={styles.variants}
              contentContainerStyle={styles.variantRow}
            >
              {variants.map((item) => (
                <Chip
                  key={item.id}
                  single
                  label={nameOf(item, content.language)}
                  selected={item.id === variant.id}
                  onPress={() => onSelect({ variant: item.id })}
                />
              ))}
            </ScrollView>
          ) : null}
          {variant.description ? <Text color="inkMuted">{variant.description}</Text> : null}
          <DietWarnings warnings={warnings} />

          <View style={styles.columns}>
            <View style={styles.ingredients}>
              <Spot name="recipe.servings" style={styles.sectionHead}>
                <Text variant="heading" style={styles.grow}>
                  {t('recipe.ingredients')}
                </Text>
                {version.pan ? (
                  <Button
                    label={formatPan(scale.pan ?? version.pan, i18n.language)}
                    onPress={() => setChoosingPan(true)}
                  />
                ) : null}
                <Stepper
                  value={servings}
                  min={stepFor(servings, -1)}
                  max={999}
                  step={stepFor(servings, 1)}
                  // From 5½ servings on, as another amount may lead to, the next step is 6.
                  onChange={(value) =>
                    setScale({
                      factor:
                        (Number.isInteger(servings * 2) ? value : Math.round(value)) /
                        version.servings,
                      pan: null,
                    })
                  }
                  text={servingsText}
                  decreaseLabel={t('recipe.decrease')}
                  increaseLabel={t('recipe.increase')}
                />
                <IconButton
                  icon="shopping"
                  label={t('recipe.toShopping')}
                  caption={t('nav.shopping')}
                  disabled={!shopper}
                  onPress={() => void toShopping()}
                />
              </Spot>
              <IngredientList
                groups={content.ingredientGroups}
                checked={checked}
                onAmount={setMeasuring}
                onToggle={(id) => {
                  const next = new Set(checked);
                  if (!next.delete(id)) next.add(id);
                  setChecked(next);
                }}
                {...options}
              />
            </View>
            <View style={styles.steps}>
              <View style={styles.sectionHead}>
                <Text variant="heading">{t('recipe.steps')}</Text>
              </View>
              <StepList
                language={content.language}
                steps={content.steps}
                lines={lines}
                title={content.title}
                system={system}
                ovenMode={ovenMode}
                amountFor={(line: IngredientLine) => amountOf(line, options).text}
              />
            </View>
          </View>

          {content.notes ? (
            <Section title={t('recipe.notes')}>
              <Text selectable>{content.notes}</Text>
            </Section>
          ) : null}
          {isSimple ? null : (
            <>
              <TotalsPanel content={content} factor={scale.factor} />
              <NutritionPanel version={version} writable={isWritable(library)} />
            </>
          )}
          <Source
            version={version}
            scans={photos.filter((photo) => photo.role === 'source_scan')}
          />
        </View>
        <AmountSheet
          line={measuring}
          options={options}
          onClose={() => setMeasuring(null)}
          onChange={(factor) => setScale({ factor, pan: null })}
        />
        {version.pan ? (
          <PanSheet
            open={choosingPan}
            onClose={() => setChoosingPan(false)}
            pan={scale.pan ?? version.pan}
            clearLabel={t('pan.reset')}
            onChange={(pan) => setScale({ factor: pan ? panFactor(version.pan!, pan) : 1, pan })}
          />
        ) : null}
        <RecipePrint
          content={content}
          source={version.source}
          servings={servingsText}
          options={options}
          ovenMode={ovenMode}
        />
        <RecipeMenu
          open={menu}
          onClose={() => setMenu(false)}
          data={data}
          view={view}
          onSelect={onSelect}
          onUndo={setUndo}
        />
        <PlanDishSheet
          dish={
            planning
              ? { recipeId: recipe.id, title: content.title, variantId: variant.id, servings }
              : null
          }
          onClose={() => setPlanning(false)}
          onPlanned={(entryId, date) => {
            setPlanning(false);
            setUndo({
              message: t('plan.planned', { title: content.title, day: formatDayLong(date) }),
              undo: () => shopper && void removeEntry(db, shopper, entryId),
            });
          }}
        />
      </ScrollView>
      <UndoBar undo={undo} undoLabel={t('common.undo')} onDone={clearUndo} />
    </View>
  );
}

function VersionButton({
  number,
  isBest,
  onPress,
}: {
  number: number;
  isBest: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const name = t('recipe.version', { number });
  return (
    <Pressable
      role="button"
      aria-label={isBest ? `${name}, ${t('recipe.best')}` : name}
      hitSlop={6}
      onPress={onPress}
      style={[styles.version, { borderColor: colors.line }]}
    >
      <Reach x={6} y={6} />
      {isBest ? <Icon name="star" size={14} color="accent" /> : null}
      <Text variant="small">{`V${number}`}</Text>
    </Pressable>
  );
}

/** Time, difficulty, categories, origin, library and languages in quiet small type. */
function Facts({
  data,
  view,
  short,
  onLanguage,
}: {
  data: RecipeData;
  view: RecipeView;
  /** Only how long it takes. */
  short: boolean;
  onLanguage: (language: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const names = useCategories();
  const [showOrigin, setShowOrigin] = useState(false);
  const list = useLibraryIfShown();
  const { recipe, categories } = data;
  const { version, content, languages } = view;
  const { total, work, wait } = timeSplit(content);
  const minutes = (value: number) => formatDuration(value * 60, i18n.language);
  const measured = effortCheck(
    total,
    data.sessions
      .filter((session) => session.versionId === version.id)
      .map((session) => session.activeSeconds),
  );
  const time =
    total === null ? null : (
      <View style={styles.factRow}>
        <View style={styles.time}>
          <Icon name="clock" size={15} color="inkMuted" />
          <Text variant="small" color="inkMuted">
            {minutes(total)}
          </Text>
        </View>
        {short || work === null || wait === null ? null : (
          <>
            <Text variant="small" color="inkMuted">
              {`${t('recipe.work')} ${minutes(work)}`}
            </Text>
            <Text variant="small" color="inkMuted">
              {`${t('recipe.wait')} ${minutes(wait)}`}
            </Text>
          </>
        )}
        {measured && !short ? (
          <Text variant="small">
            {t('cook.effortReal', { time: minutes(Math.round(measured.measuredMin / 5) * 5) })}
          </Text>
        ) : null}
      </View>
    );
  if (short) return time;
  const words = [
    version.difficulty ? t(`difficulty.${version.difficulty}`) : null,
    ...categories.map((category) => names?.nameOf(category)),
    ...recipe.tags,
  ].filter(Boolean);
  return (
    <View style={styles.facts}>
      <View style={styles.factRow}>
        {time}
        {words.length > 0 ? (
          <Text variant="small" color="inkMuted" style={styles.words}>
            {words.join(', ')}
          </Text>
        ) : null}
        <OriginTag origin={version.origin} onPress={() => setShowOrigin(!showOrigin)} />
      </View>
      {showOrigin ? (
        <Text variant="small" color="inkMuted">
          {[t('origin.ai'), version.aiModel, formatDate(version.createdAt)]
            .filter(Boolean)
            .join(', ')}
        </Text>
      ) : null}
      {recipe.sourceName || languages.length > 1 ? (
        <View style={styles.factRow}>
          {recipe.sourceName ? (
            <Pressable
              role={list ? 'link' : undefined}
              disabled={!list}
              hitSlop={10}
              onPress={() => {
                list?.changeFilter({ ...noFilter, sources: [recipe.sourceName!] });
                router.navigate('/');
              }}
            >
              <Reach x={4} y={12} />
              <Text variant="small" color="ink">
                {t('recipe.from', { name: recipe.sourceName })}
              </Text>
            </Pressable>
          ) : null}
          {languages.length > 1 ? (
            <View role="radiogroup" aria-label={t('recipe.language')} style={styles.languages}>
              {languages.map((language) => {
                const current = language === content.language;
                return (
                  <Pressable
                    key={language}
                    role="radio"
                    aria-checked={current}
                    hitSlop={12}
                    onPress={() => onLanguage(language)}
                  >
                    <Reach x={space.md / 2} y={12} />
                    <Text
                      variant="small"
                      color={current ? 'ink' : 'inkMuted'}
                      style={current && styles.current}
                    >
                      {languageName(language, i18n.language)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** One line per broken promise: the diet, then what breaks it. A tap tells why. */
export function DietWarnings({ warnings }: { warnings: readonly DietWarning[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const groups = new Map<string, DietWarning[]>();
  for (const warning of warnings) {
    const { dietTag, excluded } = warning;
    const title = dietTag ? t(`diet.${dietTag}`) : t('recipe.without', { name: excluded });
    groups.set(title, [...(groups.get(title) ?? []), warning]);
  }
  return [...groups].map(([title, own]) => (
    <Pressable
      key={title}
      role="button"
      aria-expanded={open === title}
      onPress={() => setOpen(open === title ? null : title)}
      style={[styles.warning, { backgroundColor: colors.warningSoft }]}
    >
      <Icon name="warning" size={18} color="warningSoftInk" />
      <View style={styles.grow}>
        <Text variant="bodyBold" color="warningSoftInk">
          {title}
        </Text>
        <Text variant="small" color="warningSoftInk">
          {[...new Set(own.map(({ name }) => name))].join(', ')}
        </Text>
        {open === title ? <WarningReasons warnings={own} color="warningSoftInk" /> : null}
      </View>
      <Icon name="info" size={18} color="warningSoftInk" />
    </Pressable>
  ));
}

function Source({
  version,
  scans,
}: {
  version: RecipeView['version'];
  scans: RecipeData['photos'];
}) {
  const { t } = useTranslation();
  const { url, attribution } = version.source;
  if (!url && !attribution && scans.length === 0) return null;
  const host = url ? url.replace(/^https?:\/\/(?:www\.)?/, '').split('/')[0] : null;
  return (
    <Section title={t('recipe.source')}>
      {attribution ? <Text>{attribution}</Text> : null}
      {url ? (
        <Text role="link" color="accent" onPress={() => void Linking.openURL(url)}>
          {host}
        </Text>
      ) : null}
      {scans.length > 0 ? <Gallery photos={scans} title={t('recipe.source')} /> : null}
    </Section>
  );
}

/** Instead of a recipe that was deleted or never came to this device. */
export function RecipeGone() {
  const { t } = useTranslation();
  return (
    <Screen title={t('recipe.goneTitle')} before={<BackButton />}>
      <Text color="inkMuted">{t('recipe.gone')}</Text>
      <View style={styles.bare}>
        <Button label={t('notFound.home')} onPress={() => router.replace('/')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  named: { flexWrap: 'wrap', paddingBottom: space.md },
  bar: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.lg },
  floating: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    flexDirection: 'row',
    gap: space.sm,
    pointerEvents: 'box-none',
  },
  page: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    gap: space.xl,
  },
  head: { gap: space.md },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  version: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: radius.control,
  },
  facts: { gap: space.sm },
  factRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  time: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  words: { flexShrink: 1 },
  current: { fontFamily: fonts.bodyBold },
  languages: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  variants: { flexGrow: 0, marginHorizontal: -space.xl },
  variantRow: { gap: 6, paddingHorizontal: space.xl },
  // Side by side where both have room, below each other otherwise.
  columns: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xxxl, rowGap: space.xxl },
  ingredients: { flexGrow: 1, flexShrink: 1, flexBasis: 300, gap: space.md },
  steps: { flexGrow: 2, flexShrink: 1, flexBasis: 340, gap: space.xs },
  sectionHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 40,
  },
  warning: {
    flexDirection: 'row',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.control,
  },
  bare: { flexDirection: 'row' },
});

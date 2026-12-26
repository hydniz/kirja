import { api, type AiResult, type RecipeVersion } from '@kirja/contracts';
import { eq } from 'drizzle-orm';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { tables } from '@/data/tables';
import { useLive } from '@/data/use-live';
import { useApp } from '@/features/session/AppProvider';
import { formatNumber } from '@kirja/core';
import { space } from '@/theme/tokens';
import { Button, Section, Spot, Tag, Text } from '@/ui';
import { useServerFeatures } from './features';
import { toRecipeText } from './recipe-text';
import { aiErrorKey, startErrorCode } from './error-codes';
import { useAiJob } from './use-ai-job';

type Values = Pick<
  AiResult<'estimate_nutrition'>,
  'kcal' | 'proteinG' | 'fatG' | 'carbsG' | 'fiberG'
>;
const fields = ['kcal', 'proteinG', 'fatG', 'carbsG', 'fiberG'] as const;

/** Nutrition per serving: saved values, or an estimate to check and keep. */
export function NutritionPanel({
  version,
  writable,
}: {
  version: RecipeVersion;
  writable: boolean;
}) {
  const { t } = useTranslation();
  const { db, api: client } = useApp();
  const features = useServerFeatures();
  const saved = useLive(['nutrition', version.id], (orm) =>
    orm
      .select()
      .from(tables.versionNutrition)
      .where(eq(tables.versionNutrition.versionId, version.id)),
  );
  const [jobId, setJobId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [details, setDetails] = useState(false);
  const state = useAiJob(jobId);
  const row = saved?.[0];
  if (saved === undefined) return null;
  if (!row && !(writable && features?.aiNutrition)) return null;

  async function estimate() {
    setProblem(null);
    try {
      const job = await client.call(api.startAiJob, {
        body: { task: 'estimate_nutrition', input: { recipe: toRecipeText(version) } },
      });
      setJobId(job.id);
    } catch (error) {
      setProblem(startErrorCode(error));
    }
  }

  if (row) {
    return (
      <Section title={t('nutrition.title')}>
        <Table values={row} language={version.language} />
        <View style={styles.row}>
          {row.origin === 'ai' ? (
            <Tag kind="quiet" label={t('origin.ai')} onPress={() => setDetails(!details)} />
          ) : null}
        </View>
        {details ? (
          <Text variant="small" color="inkMuted">
            {[row.aiModel, ...row.assumptions].filter(Boolean).join('. ')}
          </Text>
        ) : null}
      </Section>
    );
  }

  const draft =
    state?.status === 'done' ? (state.job.result as AiResult<'estimate_nutrition'>) : null;
  const failed = state?.status === 'failed' ? state.error : problem;
  return (
    <Section
      title={t('nutrition.title')}
      action={draft ? <Tag kind="quiet" label={t('ai.draft')} /> : undefined}
    >
      {draft ? (
        <>
          <Table values={draft} language={version.language} />
          {draft.assumptions.map((line) => (
            <Text key={line} variant="small" color="inkMuted">
              {line}
            </Text>
          ))}
          <View style={styles.row}>
            <Button label={t('ai.discard')} onPress={() => setJobId(null)} />
            <Button
              kind="primary"
              label={t('nutrition.keep')}
              onPress={() =>
                void db.write((tx) =>
                  tx.insert('versionNutrition', {
                    recipeId: version.recipeId,
                    versionId: version.id,
                    ...pick(draft),
                    assumptions: draft.assumptions.map((line) => line.slice(0, 300)).slice(0, 20),
                    origin: 'ai',
                    aiModel: state?.status === 'done' ? state.job.model : null,
                  }),
                )
              }
            />
          </View>
        </>
      ) : (
        <Spot name="recipe.nutrition" style={styles.row}>
          <Button
            label={t('nutrition.estimate')}
            disabled={jobId !== null && !failed}
            onPress={() => void estimate()}
          />
          {jobId && !failed ? (
            <Text variant="small" color="inkMuted">
              {t('ai.writing')}
            </Text>
          ) : null}
        </Spot>
      )}
      {failed ? (
        <Text variant="small" color="accent" role="alert">
          {t(aiErrorKey(failed))}
        </Text>
      ) : null}
    </Section>
  );
}

const pick = (values: Values): Values => ({
  kcal: Math.max(0, Math.round(values.kcal)),
  proteinG: Math.max(0, Math.round(values.proteinG)),
  fatG: Math.max(0, Math.round(values.fatG)),
  carbsG: Math.max(0, Math.round(values.carbsG)),
  fiberG: Math.max(0, Math.round(values.fiberG)),
});

function Table({ values, language }: { values: Values; language: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.table}>
      {fields.map((field) => (
        <View key={field} style={styles.cell}>
          <Text variant="bodyBold">
            {formatNumber(Math.round(values[field]), language, false)}
            {field === 'kcal' ? '' : ' g'}
          </Text>
          <Text variant="small" color="inkMuted">
            {t(`nutrition.${field}`)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.md },
  table: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  cell: { minWidth: 72 },
});

import type { RecipeContent } from '@kirja/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { ask, AskError } from '@/features/ai/ask';
import { toRecipeText } from '@/features/ai/recipe-text';
import { aiErrorKey } from '@/features/ai/error-codes';
import { useApp } from '@/features/session/AppProvider';
import { space } from '@/theme/tokens';
import { Button, Input, Notice, Sheet, Tag, Text } from '@/ui';
import { useDictation } from './use-dictation';

interface QuestionSheetProps {
  open: boolean;
  onClose: () => void;
  /** As it is being cooked, with everything that was changed. */
  content: RecipeContent;
  servings: number;
  /** Null while preparing. */
  step: { id: string; number: number } | null;
}

/** One question about what is being done right now, typed or spoken. */
export function QuestionSheet({ open, onClose, step, ...props }: QuestionSheetProps) {
  const { t } = useTranslation();
  const title = step ? t('cook.askStep', { number: step.number }) : t('cook.ask');
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {open ? <Question stepId={step?.id ?? null} {...props} /> : null}
    </Sheet>
  );
}

type Reply =
  { status: 'asking' } | { status: 'done'; text: string } | { status: 'failed'; code: string };

function Question({
  content,
  servings,
  stepId,
}: Pick<QuestionSheetProps, 'content' | 'servings'> & { stepId: string | null }) {
  const { t, i18n } = useTranslation();
  const { api: client } = useApp();
  const { language } = i18n;
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<Reply | null>(null);
  const round = useRef(0);
  useEffect(
    () => () => {
      round.current = -1;
    },
    [],
  );

  const send = useCallback(
    async (text: string) => {
      const own = (round.current += 1);
      setReply({ status: 'asking' });
      try {
        const { answer } = await ask(client, 'cooking_question', {
          recipe: toRecipeText(content),
          servings,
          stepId,
          question: text.slice(0, 500),
          language,
        });
        if (round.current === own) setReply({ status: 'done', text: answer });
      } catch (error) {
        const code = error instanceof AskError ? error.code : 'ai_failed';
        if (round.current === own) setReply({ status: 'failed', code });
      }
    },
    [client, content, servings, stepId, language],
  );
  const dictation = useDictation(language, { onText: setQuestion, onDone: send });
  const text = question.trim();
  const isAsking = reply?.status === 'asking';
  const isListening = dictation.state === 'on';
  const submit = () => {
    if (text && !isAsking) void send(text);
  };
  return (
    <View style={styles.form}>
      <Input
        label={t('cook.question')}
        value={question}
        maxLength={500}
        returnKeyType="send"
        onChangeText={setQuestion}
        onSubmitEditing={submit}
      />
      {dictation.state === 'asking' ? (
        <>
          <Notice text={t('cook.speechService')} />
          <View style={styles.buttons}>
            <Button size="large" grow label={t('common.cancel')} onPress={dictation.stop} />
            <Button
              size="large"
              grow
              kind="primary"
              label={t('cook.speechAllow')}
              onPress={dictation.allow}
            />
          </View>
        </>
      ) : (
        <View style={styles.buttons}>
          {dictation.isAvailable ? (
            <Button
              size="large"
              grow
              icon={isListening ? 'close' : 'mic'}
              kind={isListening ? 'selected' : undefined}
              label={t(isListening ? 'cook.stopListening' : 'cook.speak')}
              disabled={isAsking}
              onPress={isListening ? dictation.stop : dictation.start}
            />
          ) : null}
          <Button
            size="large"
            grow
            kind="primary"
            label={t(isAsking ? 'cook.thinking' : 'cook.send')}
            busy={isAsking}
            disabled={!text || isListening}
            onPress={submit}
          />
        </View>
      )}
      {isListening ? (
        <Text color="inkMuted" role="status">
          {t('cook.listening')}
        </Text>
      ) : dictation.problem && !reply ? (
        <Text color="danger" role="alert">
          {t(`cook.speechProblems.${dictation.problem}`)}
        </Text>
      ) : null}
      {reply?.status === 'asking' ? (
        <Text color="inkMuted" role="status">
          {t('ai.soon')}
        </Text>
      ) : reply?.status === 'failed' ? (
        <Text color="danger" role="alert">
          {t(aiErrorKey(reply.code))}
        </Text>
      ) : reply ? (
        <View style={styles.answer} role="status">
          <Text variant="step">{reply.text}</Text>
          <View style={styles.row}>
            <Tag kind="quiet" label={t('origin.ai')} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg, paddingTop: space.xs },
  buttons: { flexDirection: 'row', gap: space.sm },
  answer: { gap: space.md },
  row: { flexDirection: 'row' },
});

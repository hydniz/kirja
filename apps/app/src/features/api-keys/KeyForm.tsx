import type { ApiPermission, Library } from '@kirja/contracts';
import { addDays } from '@kirja/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useHouseholds } from '@/features/household/use-household';
import { useAllLibraries } from '@/features/library/use-libraries';
import { useAction } from '@/lib/use-action';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { useToday } from '@/lib/week';
import { space } from '@/theme/tokens';
import {
  Button,
  CheckRow,
  Chip,
  DateField,
  DiscardDialog,
  Field,
  Input,
  Section,
  Tabs,
  Text,
} from '@/ui';
import {
  accessGroups,
  addressesIn,
  bodyOf,
  needsLibraries,
  permissionDetail,
  permissionTitle,
  problemsOf,
  wrongAddress,
  type KeyDraft,
  type KeyProblem,
} from './access';

interface KeyFormProps {
  initial: KeyDraft;
  /** Where this device is seen from, offered as an address. */
  address: string | null;
  action: string;
  /** `leave` has to be used to go on, otherwise the page asks about unsaved changes. */
  onSave: (body: ReturnType<typeof bodyOf>, leave: (go: () => void) => void) => Promise<void>;
}

const terms = [30, 90, 365] as const;

/** Everything that can be decided about a key: what it reads, from where, and until when. */
export function KeyForm({ initial, address, action, onSave }: KeyFormProps) {
  const { t } = useTranslation();
  const today = useToday();
  const households = useHouseholds();
  const libraries = useAllLibraries();
  const [draft, setDraft] = useState(initial);
  const [isChecked, setChecked] = useState(false);
  const { run, busy, error } = useAction();
  const guard = useLeaveGuard(JSON.stringify(draft) !== JSON.stringify(initial));
  const change = (part: Partial<KeyDraft>) => setDraft((now) => ({ ...now, ...part }));

  if (!households || !libraries) return null;
  // Places the person no longer sees are dropped with the next change.
  const only = (ids: string[] | null, known: { id: string }[]) =>
    ids && ids.filter((id) => known.some((place) => place.id === id));
  const current: KeyDraft = {
    ...draft,
    householdIds: only(draft.householdIds, households),
    libraryIds: only(draft.libraryIds, libraries),
  };
  const problems = problemsOf(current);
  const problem = (name: KeyProblem): string | undefined =>
    isChecked && problems.includes(name)
      ? t(`apiKeys.problem.${name}`, { address: wrongAddress(draft.addresses) })
      : undefined;
  const { permissions } = draft;
  const all = accessGroups.flatMap((group): ApiPermission[] => [...group.permissions]);
  const toggle = (permission: ApiPermission) =>
    change({
      permissions: all.filter((known) =>
        known === permission ? !permissions.includes(known) : permissions.includes(known),
      ),
    });
  const kindOf = ({ kind, householdId }: Library) =>
    kind === 'household'
      ? households.find(({ id }) => id === householdId)?.name
      : t(kind === 'personal' ? 'libraries.private' : 'libraries.collection');
  const hasOwnAddress = address !== null && addressesIn(draft.addresses).includes(address);

  return (
    <View style={styles.form}>
      <Input
        label={t('common.name')}
        help={t('apiKeys.nameHelp')}
        value={draft.name}
        maxLength={80}
        error={problem('name')}
        onChangeText={(name) => change({ name })}
      />

      <Section
        title={t('apiKeys.accessTitle')}
        help={t('apiKeys.accessHelp')}
        action={
          <Button
            kind="quiet"
            label={t(permissions.length === all.length ? 'apiKeys.none' : 'apiKeys.all')}
            onPress={() => change({ permissions: permissions.length === all.length ? [] : all })}
          />
        }
      >
        <Text color="inkMuted">{t('apiKeys.onlyReads')}</Text>
        <Problem text={problem('access')} />
        {accessGroups.map(({ name, permissions: offered }) => (
          <View key={name}>
            <Text variant="overline" color="inkMuted">
              {t(`apiKeys.group.${name}`)}
            </Text>
            {offered.map((permission) => (
              <CheckRow
                key={permission}
                label={permissionTitle(t, permission)}
                detail={permissionDetail(t, permission)}
                isChecked={permissions.includes(permission)}
                onPress={() => toggle(permission)}
              />
            ))}
          </View>
        ))}
      </Section>

      {households.length > 1 || draft.householdIds ? (
        <Places
          title={t('apiKeys.households')}
          help={t('apiKeys.householdsHelp')}
          places={households.map(({ id, name }) => ({ id, name }))}
          chosen={current.householdIds}
          problem={problem('households')}
          onChange={(householdIds) => change({ householdIds })}
        />
      ) : null}
      {needsLibraries(permissions) ? (
        <Places
          title={t('libraries.manage')}
          help={t('apiKeys.librariesHelp')}
          places={libraries.map((library) => ({
            id: library.id,
            name: library.name,
            detail: kindOf(library),
          }))}
          chosen={current.libraryIds}
          problem={problem('libraries')}
          onChange={(libraryIds) => change({ libraryIds })}
        />
      ) : null}

      <Section title={t('apiKeys.limits')}>
        <Field label={t('apiKeys.end')} help={t('apiKeys.endHelp')}>
          <View style={styles.chips}>
            <Chip
              single
              label={t('apiKeys.never')}
              selected={draft.lastDay === null}
              onPress={() => change({ lastDay: null })}
            />
            {terms.map((days) => (
              <Chip
                key={days}
                single
                label={t(`apiKeys.term.${days}`)}
                selected={draft.lastDay === addDays(today, days)}
                onPress={() => change({ lastDay: addDays(today, days) })}
              />
            ))}
          </View>
        </Field>
        <DateField
          label={t('apiKeys.lastDay')}
          value={draft.lastDay}
          emptyText={t('apiKeys.never')}
          min={today}
          onChange={(lastDay) => change({ lastDay })}
        />
        <Input
          multiline
          label={t('apiKeys.addresses')}
          help={t('apiKeys.addressesHelp')}
          placeholder={t('apiKeys.everywhere')}
          value={draft.addresses}
          error={problem('addresses')}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          onChangeText={(addresses) => change({ addresses })}
        />
        {address && !hasOwnAddress ? (
          <View style={styles.chips}>
            <Button
              icon="plus"
              label={t('apiKeys.addOwn', { address })}
              onPress={() =>
                change({ addresses: [...addressesIn(draft.addresses), address].join('\n') })
              }
            />
          </View>
        ) : null}
      </Section>

      <Problem text={error ?? (isChecked && problems.length > 0 ? t('apiKeys.incomplete') : '')} />
      <Button
        size="large"
        kind="primary"
        label={action}
        busy={busy}
        onPress={() => {
          setChecked(true);
          if (problems.length === 0) void run(() => onSave(bodyOf(current), guard.leave));
        }}
      />
      <DiscardDialog {...guard} />
    </View>
  );
}

function Problem({ text }: { text: string | undefined }) {
  return text ? (
    <Text color="danger" role="alert">
      {text}
    </Text>
  ) : null;
}

interface PlacesProps {
  title: string;
  help: string;
  places: { id: string; name: string; detail?: string | undefined }[];
  /** Null for all, also those that come later. */
  chosen: string[] | null;
  problem: string | undefined;
  onChange: (chosen: string[] | null) => void;
}

/** All of something, or some that are picked one by one. */
function Places({ title, help, places, chosen, problem, onChange }: PlacesProps) {
  const { t } = useTranslation();
  return (
    <Section title={title} help={help}>
      <Tabs
        label={title}
        options={[
          { value: 'all', label: t('apiKeys.allOf') },
          { value: 'some', label: t('apiKeys.someOf') },
        ]}
        value={chosen ? 'some' : 'all'}
        onChange={(value) => {
          if ((value === 'some') !== (chosen !== null)) onChange(value === 'some' ? [] : null);
        }}
      />
      <Problem text={problem} />
      {chosen ? (
        <View>
          {places.map(({ id, name, detail }) => (
            <CheckRow
              key={id}
              label={name}
              detail={detail}
              isChecked={chosen.includes(id)}
              onPress={() =>
                onChange(
                  chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id],
                )
              }
            />
          ))}
        </View>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});

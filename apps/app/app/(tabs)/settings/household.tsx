import { withTour } from '@/features/tour/Tour';
import { api, type Invite } from '@kirja/contracts';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { HelpedAccountSheet, NewStartCode } from '@/features/household/HelpedAccount';
import { InviteSheet } from '@/features/household/InviteSheet';
import { TasterList } from '@/features/household/TasterList';
import {
  useActiveHousehold,
  useHouseholds,
  useIsOwner,
  useMembers,
  type Household,
  type Member,
} from '@/features/household/use-household';
import { useApp, useUser } from '@/features/session/AppProvider';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { useChangeSettings } from '@/features/settings/use-settings';
import { formatDate } from '@/lib/format';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Spot, Button, Confirm, Input, ListRow, Section, Sheet, Tabs, Text } from '@/ui';

export default withTour('household', HouseholdScreen);

function HouseholdScreen() {
  const { t } = useTranslation();
  const household = useActiveHousehold();
  if (!household) return <SettingsPage title={t('household.title')} />;
  return (
    <SettingsPage title={household.name}>
      <Details key={household.id} household={household} />
      <OtherHouseholds active={household} />
    </SettingsPage>
  );
}

function Details({ household }: { household: Household }) {
  const { t } = useTranslation();
  const { db } = useApp();
  const members = useMembers(household.id);
  const isOwner = useIsOwner(members);
  const [name, setName] = useState(household.name);
  const [selected, setSelected] = useState<Member | null>(null);
  const [inviting, setInviting] = useState(false);
  const [isHelping, setHelping] = useState(false);
  const trimmed = name.trim();

  return (
    <>
      {isOwner ? (
        <View style={styles.name}>
          <View style={styles.grow}>
            <Input
              label={t('household.name')}
              value={name}
              onChangeText={setName}
              maxLength={200}
            />
          </View>
          {trimmed !== household.name ? (
            <Button
              label={t('common.save')}
              disabled={trimmed === ''}
              onPress={() =>
                void db.write((tx) => tx.update('households', household.id, { name: trimmed }))
              }
            />
          ) : null}
        </View>
      ) : null}
      <Section
        title={t('household.members')}
        help={t('household.membersHelp')}
        action={
          isOwner ? (
            <Spot name="household.invite">
              <Button icon="plus" label={t('invites.create')} onPress={() => setInviting(true)} />
            </Spot>
          ) : undefined
        }
      >
        <View>
          {members?.map((member) => (
            <ListRow
              key={member.id}
              label={member.displayName}
              value={member.role === 'owner' ? t('household.owner') : undefined}
              onPress={() => setSelected(member)}
            />
          ))}
        </View>
        {isOwner ? (
          <View style={styles.buttons}>
            <Button label={t('helped.create')} onPress={() => setHelping(true)} />
          </View>
        ) : null}
        {isOwner ? <OpenInvites key={String(inviting)} householdId={household.id} /> : null}
      </Section>
      <Spot name="household.tasters">
        <Section title={t('tasters.title')} help={t('tasters.help')}>
          <TasterList householdId={household.id} />
        </Section>
      </Spot>
      <InviteSheet open={inviting} onClose={() => setInviting(false)} householdId={household.id} />
      <HelpedAccountSheet
        open={isHelping}
        onClose={() => setHelping(false)}
        householdId={household.id}
      />
      <MemberSheet member={selected} canManage={isOwner} onClose={() => setSelected(null)} />
    </>
  );
}

function OpenInvites({ householdId }: { householdId: string }) {
  const { t } = useTranslation();
  const { api: client } = useApp();
  const [invites, setInvites] = useState<Invite[]>([]);
  const { run, error } = useAction();
  useEffect(() => {
    let active = true;
    client.call(api.invites).then(
      (result) => active && setInvites(result.invites),
      // Without a connection there is nothing to manage, the members above are still shown.
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [client]);
  const own = invites.filter((invite) => invite.householdId === householdId);
  if (own.length === 0) return null;
  return (
    <View>
      {own.map((invite) => (
        <ListRow
          key={invite.id}
          label={t('invites.open')}
          value={t('invites.until', { date: formatDate(invite.expiresAt) })}
        >
          <Button
            label={t('invites.revoke')}
            onPress={() =>
              void run(async () => {
                await client.call(api.revokeInvite, { params: { id: invite.id } });
                setInvites(invites.filter(({ id }) => id !== invite.id));
              })
            }
          />
        </ListRow>
      ))}
      {error ? (
        <Text color="danger" role="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function MemberSheet({
  member,
  canManage,
  onClose,
}: {
  member: Member | null;
  canManage: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { api: client, sync } = useApp();
  const user = useUser();
  const { run, busy, error, reset } = useAction();
  const [leaving, setLeaving] = useState(false);
  const isSelf = member?.userId === user.id;
  const params = { id: member?.householdId ?? '', userId: member?.userId ?? '' };
  const close = () => {
    reset();
    setLeaving(false);
    onClose();
  };
  const remove = () =>
    run(async () => {
      await client.call(api.removeMember, { params });
      await sync.run();
      close();
    });

  return (
    <>
      <Sheet open={member !== null && !leaving} onClose={close} title={member?.displayName ?? ''}>
        <View style={styles.sheet}>
          {canManage && member ? (
            <Tabs
              label={t('household.role')}
              value={member.role}
              options={[
                { value: 'owner', label: t('household.owner') },
                { value: 'member', label: t('household.member') },
              ]}
              onChange={(role) =>
                void run(async () => {
                  await client.call(api.updateMember, { params, body: { role } });
                  await sync.run();
                  close();
                })
              }
            />
          ) : (
            <Text color="inkMuted">
              {t(member?.role === 'owner' ? 'household.owner' : 'household.member')}
            </Text>
          )}
          {canManage && member && !isSelf ? (
            <NewStartCode key={member.id} householdId={member.householdId} userId={member.userId} />
          ) : null}
          {error ? (
            <Text color="danger" role="alert">
              {error}
            </Text>
          ) : null}
          {isSelf || canManage ? (
            <Button
              size="large"
              label={t(isSelf ? 'household.leave' : 'common.remove')}
              disabled={busy}
              onPress={() => setLeaving(true)}
            />
          ) : null}
        </View>
      </Sheet>
      <Confirm
        open={leaving}
        onClose={close}
        title={t(isSelf ? 'household.leave' : 'household.removeMember')}
        text={t(isSelf ? 'household.leaveText' : 'household.removeText')}
        action={t(isSelf ? 'household.leaveAction' : 'common.remove')}
        onConfirm={async () => {
          await remove();
        }}
      >
        {error ? (
          <Text color="danger" role="alert">
            {error}
          </Text>
        ) : null}
      </Confirm>
    </>
  );
}

function OtherHouseholds({ active }: { active: Household }) {
  const { t, i18n } = useTranslation();
  const { api: client, sync } = useApp();
  const households = useHouseholds();
  const change = useChangeSettings();
  const { run, busy, error, reset } = useAction();
  const [dialog, setDialog] = useState<'create' | 'join' | null>(null);
  const [text, setText] = useState('');

  const open = (next: 'create' | 'join') => {
    setText('');
    reset();
    setDialog(next);
  };
  const submit = () =>
    run(async () => {
      const { householdId } =
        dialog === 'join'
          ? await client.call(api.redeemInvite, { body: { code: text.trim() } })
          : await client.call(api.createHousehold, {
              body: { name: text.trim(), locale: i18n.language === 'de' ? 'de' : 'en' },
            });
      await sync.run();
      await change({ activeHouseholdId: householdId });
      setDialog(null);
    });

  return (
    <Section title={t('household.others')} help={t('household.othersHelp')}>
      {households && households.length > 1 ? (
        <View>
          {households.map((household) => (
            <ListRow
              key={household.id}
              label={household.name}
              selected={household.id === active.id}
              onPress={() => void change({ activeHouseholdId: household.id })}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.buttons}>
        <Button label={t('household.join')} onPress={() => open('join')} />
        <Button label={t('household.create')} onPress={() => open('create')} />
      </View>
      <Sheet
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={t(dialog === 'join' ? 'household.join' : 'household.create')}
      >
        <View style={styles.sheet}>
          <Input
            label={t(dialog === 'join' ? 'account.invite' : 'household.name')}
            value={text}
            onChangeText={setText}
            autoFocus
            autoCapitalize={dialog === 'join' ? 'characters' : 'sentences'}
            error={error}
          />
          <Button
            size="large"
            kind="primary"
            label={t(dialog === 'join' ? 'invites.accept' : 'common.save')}
            disabled={busy || text.trim() === ''}
            onPress={() => void submit()}
          />
        </View>
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  name: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, maxWidth: 520 },
  grow: { flex: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  sheet: { gap: space.lg, paddingTop: space.xs },
});

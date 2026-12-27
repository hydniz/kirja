import { registrationModeSchema, type ServerInfo } from '@kirja/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useAction } from '@/lib/use-action';
import { space } from '@/theme/tokens';
import { Field, Input, Switch, Tabs, Text } from '@/ui';
import type { useServerInfo } from './use-server-info';

interface ServerSettingsProps {
  info: ServerInfo;
  change: ReturnType<typeof useServerInfo>['change'];
}

/** Name of the server, who may register, and whether to look for updates. */
export function ServerSettings({ info, change }: ServerSettingsProps) {
  const { t } = useTranslation();
  const { run, busy, error } = useAction();
  const [name, setName] = useState(info.name);
  const trimmed = name.trim();
  return (
    <View style={styles.form}>
      <Input
        label={t('serverAdmin.name')}
        help={t('serverAdmin.nameHelp')}
        value={name}
        maxLength={60}
        onChangeText={setName}
        onBlur={() => {
          if (trimmed === '') setName(info.name);
          else if (trimmed !== info.name) void run(() => change({ name: trimmed }));
        }}
      />
      <Field label={t('serverAdmin.registration')} help={t('serverAdmin.registrationHelp')}>
        <Tabs
          label={t('serverAdmin.registration')}
          value={info.registration}
          options={registrationModeSchema.options.map((value) => ({
            value,
            label: t(`serverAdmin.${value}`),
          }))}
          onChange={(registration) => void run(() => change({ registration }))}
        />
      </Field>
      {info.canCheckUpdates ? (
        <Switch
          label={t('serverAdmin.checkUpdates')}
          help={t('serverAdmin.checkUpdatesHelp')}
          value={info.checkUpdates}
          onChange={(checkUpdates) => {
            if (!busy) void run(() => change({ checkUpdates }));
          }}
        />
      ) : null}
      {error ? (
        <Text color="accent" role="alert">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: space.lg, maxWidth: 480 } });

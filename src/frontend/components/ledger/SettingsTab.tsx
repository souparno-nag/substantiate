import React, { useState } from 'react';
import { Stack } from '@forge/react';
import { LoadSample } from '../../LoadSample';
import { SettingsForm } from './SettingsForm';

/** Settings tab: the settings form and the Load sample launch card (brief 11.5). */
export const SettingsTab = () => {
  const [version, setVersion] = useState(0);
  return (
    <Stack space="space.400">
      <SettingsForm version={version} />
      <LoadSample onChanged={() => setVersion((v) => v + 1)} />
    </Stack>
  );
};

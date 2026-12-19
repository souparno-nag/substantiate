import React, { useEffect, useState } from 'react';
import { Heading, Stack, Tab, TabList, TabPanel, Tabs } from '@forge/react';
import { view } from '@forge/bridge';
import { diag, ledgerCopy } from '../../../copy/strings';
import { Diagnostics } from '../../Diagnostics';
import { Activity } from './Activity';
import { AtRisk } from './AtRisk';
import { Evidence } from './Evidence';
import { Library } from './Library';
import { SettingsTab } from './SettingsTab';

// Claims ledger (brief 11.5). Only the selected tab's content is built, so a tab loads when it is opened and again
// on every visit. UI Kit's `shouldUnmountTabPanelOnChange` can't do that: it reaches only the renderer, and our
// own React tree would still mount (and load) every panel at once.
export const LedgerApp = () => {
  const [showDiag, setShowDiag] = useState(false);
  const [tab, setTab] = useState(0);

  useEffect(() => {
    // Diagnostics only outside production (resolvers also refuse in production).
    view.getContext().then((c) => setShowDiag(c.environmentType !== 'PRODUCTION'));
  }, []);

  return (
    <Stack space="space.200">
      <Heading size="large">{ledgerCopy.heading}</Heading>
      <Tabs id="ledger-tabs" selected={tab} onChange={(i) => setTab(i)}>
        <TabList>
          <Tab>{ledgerCopy.tabAtRisk}</Tab>
          <Tab>{ledgerCopy.tabLibrary}</Tab>
          <Tab>{ledgerCopy.tabEvidence}</Tab>
          <Tab>{ledgerCopy.tabActivity}</Tab>
          <Tab>{ledgerCopy.tabSettings}</Tab>
          {showDiag && <Tab>{diag.tab}</Tab>}
        </TabList>
        <TabPanel>{tab === 0 ? <AtRisk /> : null}</TabPanel>
        <TabPanel>{tab === 1 ? <Library /> : null}</TabPanel>
        <TabPanel>{tab === 2 ? <Evidence /> : null}</TabPanel>
        <TabPanel>{tab === 3 ? <Activity /> : null}</TabPanel>
        <TabPanel>{tab === 4 ? <SettingsTab /> : null}</TabPanel>
        {showDiag && <TabPanel>{tab === 5 ? <Diagnostics /> : null}</TabPanel>}
      </Tabs>
    </Stack>
  );
};

import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Stack, Tab, TabList, TabPanel, Tabs } from '@forge/react';
import { view } from '@forge/bridge';
import { diag, ledgerCopy } from '../copy/strings';
import { Diagnostics } from './Diagnostics';
import { Activity } from './components/ledger/Activity';
import { AtRisk } from './components/ledger/AtRisk';
import { Evidence } from './components/ledger/Evidence';
import { Library } from './components/ledger/Library';
import { SettingsTab } from './components/ledger/SettingsTab';

// Claims ledger (brief 11.5). Panels unmount when you leave them, so each tab loads fresh data.
const App = () => {
  const [showDiag, setShowDiag] = useState(false);

  useEffect(() => {
    // Diagnostics only outside production (resolvers also refuse in production).
    view.getContext().then((c) => setShowDiag(c.environmentType !== 'PRODUCTION'));
  }, []);

  return (
    <Stack space="space.200">
      <Heading size="large">{ledgerCopy.heading}</Heading>
      <Tabs id="ledger-tabs" shouldUnmountTabPanelOnChange>
        <TabList>
          <Tab>{ledgerCopy.tabAtRisk}</Tab>
          <Tab>{ledgerCopy.tabLibrary}</Tab>
          <Tab>{ledgerCopy.tabEvidence}</Tab>
          <Tab>{ledgerCopy.tabActivity}</Tab>
          <Tab>{ledgerCopy.tabSettings}</Tab>
          {showDiag && <Tab>{diag.tab}</Tab>}
        </TabList>
        <TabPanel>
          <AtRisk />
        </TabPanel>
        <TabPanel>
          <Library />
        </TabPanel>
        <TabPanel>
          <Evidence />
        </TabPanel>
        <TabPanel>
          <Activity />
        </TabPanel>
        <TabPanel>
          <SettingsTab />
        </TabPanel>
        {showDiag && (
          <TabPanel>
            <Diagnostics />
          </TabPanel>
        )}
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

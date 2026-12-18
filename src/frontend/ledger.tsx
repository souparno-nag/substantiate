import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Tab, TabList, TabPanel, Tabs, Text } from '@forge/react';
import { view } from '@forge/bridge';
import { diag } from '../copy/strings';
import { Diagnostics } from './Diagnostics';
import { LoadSample } from './LoadSample';

const App = () => {
  const [showDiag, setShowDiag] = useState(false);

  useEffect(() => {
    // Diagnostics only outside production (resolvers also refuse in production).
    view.getContext().then((c) => setShowDiag(c.environmentType !== 'PRODUCTION'));
  }, []);

  return (
    <Tabs id="ledger-tabs">
      <TabList>
        <Tab>Ledger</Tab>
        <Tab>Settings</Tab>
        {showDiag && <Tab>{diag.tab}</Tab>}
      </TabList>
      <TabPanel>
        <Text>Claims ledger arrives in M3.</Text>
      </TabPanel>
      <TabPanel>
        <LoadSample />
      </TabPanel>
      {showDiag && (
        <TabPanel>
          <Diagnostics />
        </TabPanel>
      )}
    </Tabs>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

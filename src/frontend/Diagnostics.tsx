// Throwaway M0 spikes UI. Delete with src/diagnostics/.
import React, { useState } from 'react';
import { Button, Code, Heading, Stack, Text, Textfield, TextArea } from '@forge/react';
import { invoke } from '@forge/bridge';
import { diag, sampleParagraph } from '../copy/strings';

const Result = ({ value }: { value: unknown }) =>
  value === undefined ? null : <Code>{JSON.stringify(value, null, 2)}</Code>;

export const Diagnostics = () => {
  const [pageId, setPageId] = useState('');
  const [anchor, setAnchor] = useState('available now');
  const [comment, setComment] = useState('Substantiate spike comment');
  const [paragraph, setParagraph] = useState(sampleParagraph);
  const [out, setOut] = useState<Record<string, unknown>>({});

  const run = (key: string, fn: string, payload?: Record<string, unknown>) => async () => {
    setOut((o) => ({ ...o, [key]: 'running...' }));
    try {
      const r = await invoke(fn, payload);
      setOut((o) => ({ ...o, [key]: r }));
    } catch (e) {
      setOut((o) => ({ ...o, [key]: { error: String(e) } }));
    }
  };

  return (
    <Stack space="space.300">
      <Heading size="small">{diag.events}</Heading>
      <Button onClick={run('ev', 'diagEvents')}>{diag.events}</Button>
      <Result value={out.ev} />

      <Heading size="medium">{diag.pageId}</Heading>
      <Textfield name="pageId" value={pageId} onChange={(e) => setPageId(e.target.value)} />

      <Heading size="small">{diag.spike1}</Heading>
      <Text>{diag.anchorText}</Text>
      <Textfield name="anchor" value={anchor} onChange={(e) => setAnchor(e.target.value)} />
      <Text>{diag.commentBody}</Text>
      <Textfield name="comment" value={comment} onChange={(e) => setComment(e.target.value)} />
      <Button onClick={run('s1', 'diagInlineComment', { pageId, anchorText: anchor, commentText: comment })}>{diag.run}</Button>
      <Result value={out.s1} />

      <Heading size="small">{diag.spike2}</Heading>
      <TextArea name="paragraph" value={paragraph} onChange={(e) => setParagraph(e.target.value)} />
      <Button onClick={run('s2', 'diagChat', { text: paragraph })}>{diag.run}</Button>
      <Result value={out.s2} />

      <Heading size="small">{diag.spike3}</Heading>
      <Button onClick={run('s3a', 'diagMigrate')}>{diag.runMigrations}</Button>
      <Result value={out.s3a} />
      <Button onClick={run('s3b', 'diagMigrationStatus')}>{diag.migrationStatus}</Button>
      <Result value={out.s3b} />
      <Button onClick={run('s3c', 'diagInsertSelect')}>{diag.insertSelect}</Button>
      <Result value={out.s3c} />

      <Heading size="small">{diag.spike4}</Heading>
      <Button onClick={run('s4a', 'diagEcho')}>{diag.echo}</Button>
      <Result value={out.s4a} />
      <Button onClick={run('s4b', 'diagPageOwners', { pageId })}>{diag.owners}</Button>
      <Result value={out.s4b} />

      <Heading size="small">{diag.spike5}</Heading>
    </Stack>
  );
};

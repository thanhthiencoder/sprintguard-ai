import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  Button,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const TIER_APPEARANCE = {
  READY: 'success',
  CAUTION: 'moved',
  AT_RISK: 'removed',
};

const App = () => {
  const [audit, setAudit] = useState(null);
  const [error, setError] = useState(null);
  const [posting, setPosting] = useState(false);
  const [postedMsg, setPostedMsg] = useState(null);

  const loadAudit = async () => {
    setError(null);
    try {
      const res = await invoke('analyzeIssue');
      setAudit(res);
    } catch (err) {
      setError(err.message || 'Failed to analyze issue');
    }
  };

  useEffect(() => {
    loadAudit();
  }, []);

  const handlePostComment = async () => {
    setPosting(true);
    setPostedMsg(null);
    try {
      await invoke('postAuditComment');
      setPostedMsg('Risk audit posted to Jira comments.');
    } catch (err) {
      setError(err.message || 'Failed to post comment');
    } finally {
      setPosting(false);
    }
  };

  if (error) {
    return (
      <SectionMessage appearance="error" title="SprintGuard AI Error">
        <Text>{error}</Text>
      </SectionMessage>
    );
  }

  if (!audit) {
    return <Text>Analyzing Jira issue context, blockers, and comments...</Text>;
  }

  return (
    <Stack space="space.150">
      <Inline spread="space-between" alignBlock="center">
        <Heading as="h3">SprintGuard AI — {audit.issueKey}</Heading>
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={TIER_APPEARANCE[audit.tier] || 'default'}>
            {audit.tier} ({audit.readinessScore}/100)
          </Lozenge>
        </Inline>
      </Inline>

      <Text>
        Status: {audit.status} • Owner: {audit.assignee} • Comments scanned: {audit.commentCount}
      </Text>

      {audit.flags.length === 0 ? (
        <SectionMessage appearance="success" title="Sprint Ready">
          <Text>No delivery risks or missing context detected.</Text>
        </SectionMessage>
      ) : (
        <Stack space="space.100">
          {audit.flags.map((f, idx) => (
            <Inline key={idx} space="space.100" alignBlock="center">
              <Badge appearance={f.level === 'CRITICAL' || f.level === 'HIGH' ? 'removed' : 'important'}>
                {f.level}
              </Badge>
              <Text>{f.msg}</Text>
            </Inline>
          ))}
        </Stack>
      )}

      <SectionMessage appearance="information" title="Recommended Next Actions">
        {audit.recommendations.map((rec, idx) => (
          <Text key={idx}>• {rec}</Text>
        ))}
      </SectionMessage>

      <Inline space="space.100">
        <Button appearance="primary" isDisabled={posting} onClick={handlePostComment}>
          {posting ? 'Posting...' : 'Post Audit Comment'}
        </Button>
        <Button appearance="subtle" onClick={loadAudit}>
          Re-scan Issue
        </Button>
      </Inline>

      {postedMsg && <Text>{postedMsg}</Text>}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

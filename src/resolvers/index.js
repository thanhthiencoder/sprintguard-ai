import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';

const resolver = new Resolver();

function extractPlainText(adfNode) {
  if (!adfNode) return '';
  if (typeof adfNode === 'string') return adfNode;
  let out = adfNode.text || '';
  if (Array.isArray(adfNode.content)) {
    for (const child of adfNode.content) {
      out += ' ' + extractPlainText(child);
    }
  }
  return out.trim();
}

function analyzeIssuePayload(issue) {
  const fields = issue.fields || {};
  const summary = fields.summary || '';
  const descText = extractPlainText(fields.description);
  const comments = (fields.comment && fields.comment.comments) || [];
  const commentText = comments.map((c) => extractPlainText(c.body)).join(' ').toLowerCase();
  const links = fields.issuelinks || [];

  const flags = [];
  let score = 100;

  if (!descText || descText.length < 40) {
    score -= 25;
    flags.push({ level: 'HIGH', code: 'THIN_SPEC', msg: 'Description is missing or too brief (< 40 chars).' });
  }
  if (!/acceptance|criteria|given|when|then|checklist/i.test(descText)) {
    score -= 15;
    flags.push({ level: 'MEDIUM', code: 'NO_AC', msg: 'No explicit Acceptance Criteria detected in description.' });
  }
  if (!fields.assignee) {
    score -= 20;
    flags.push({ level: 'HIGH', code: 'UNASSIGNED', msg: 'Issue has no assignee — ownership risk.' });
  }
  if (!fields.priority || fields.priority.name === 'Medium') {
    score -= 5;
  }

  const blockers = links.filter(
    (l) => l.inwardIssue && l.type && /block/i.test(l.type.inward || '') &&
      l.inwardIssue.fields?.status?.statusCategory?.key !== 'done'
  );
  if (blockers.length > 0) {
    score -= Math.min(30, blockers.length * 15);
    const keys = blockers.map((b) => b.inwardIssue.key).join(', ');
    flags.push({ level: 'CRITICAL', code: 'OPEN_BLOCKERS', msg: `Blocked by unresolved issue(s): ${keys}` });
  }

  const riskWords = ['blocked', 'waiting on', 'unclear', 'out of scope', 'reopen', 'failing'];
  const hitWords = riskWords.filter((w) => commentText.includes(w));
  if (hitWords.length > 0) {
    score -= 10;
    flags.push({ level: 'MEDIUM', code: 'COMMENT_SIGNAL', msg: `Comment risk signals detected: ${hitWords.join(', ')}` });
  }

  score = Math.max(0, Math.min(100, score));
  const tier = score >= 80 ? 'READY' : score >= 55 ? 'CAUTION' : 'AT_RISK';

  const recommendations = [];
  if (flags.some((f) => f.code === 'UNASSIGNED')) recommendations.push('Assign a single DRI before sprint start.');
  if (flags.some((f) => f.code === 'NO_AC' || f.code === 'THIN_SPEC')) recommendations.push('Add clear Acceptance Criteria (Given/When/Then) to prevent scope drift.');
  if (flags.some((f) => f.code === 'OPEN_BLOCKERS')) recommendations.push('Resolve or sequence upstream blocking issues first.');
  if (recommendations.length === 0) recommendations.push('Issue context is complete and ready for sprint execution.');

  return {
    issueKey: issue.key,
    summary,
    status: fields.status?.name || 'Unknown',
    assignee: fields.assignee?.displayName || 'Unassigned',
    readinessScore: score,
    tier,
    flags,
    recommendations,
    commentCount: comments.length,
  };
}

async function fetchAndAnalyze(issueKey) {
  const res = await api.asUser().requestJira(
    route`/rest/api/3/issue/${issueKey}?fields=summary,description,status,assignee,priority,issuelinks,comment`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) {
    throw new Error(`Jira API error ${res.status} for ${issueKey}`);
  }
  const issue = await res.json();
  return analyzeIssuePayload(issue);
}

resolver.define('analyzeIssue', async (req) => {
  const issueKey = req.context?.extension?.issue?.key || req.payload?.issueKey;
  if (!issueKey) {
    throw new Error('Missing issueKey in Forge context');
  }
  return await fetchAndAnalyze(issueKey);
});

resolver.define('postAuditComment', async (req) => {
  const issueKey = req.context?.extension?.issue?.key || req.payload?.issueKey;
  const audit = await fetchAndAnalyze(issueKey);
  const lines = [
    `SprintGuard AI Readiness Audit — Score: ${audit.readinessScore}/100 (${audit.tier})`,
    ...audit.flags.map((f) => `[${f.level}] ${f.msg}`),
    `Next Actions: ${audit.recommendations.join(' | ')}`,
  ];

  const body = {
    body: {
      type: 'doc',
      version: 1,
      content: lines.map((text) => ({
        type: 'paragraph',
        content: [{ type: 'text', text }],
      })),
    },
  };

  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Failed to post comment: ${res.status}`);
  }
  return { ok: true, postedAt: new Date().toISOString() };
});

export async function rovoAnalyzeIssue(payload) {
  const issueKey = payload?.issueKey;
  if (!issueKey) {
    return { error: 'Please provide a valid Jira issueKey (e.g. SCRUM-1).' };
  }
  return await fetchAndAnalyze(issueKey);
}

export const handler = resolver.getDefinitions();

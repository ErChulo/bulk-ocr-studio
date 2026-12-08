const fs = require('node:fs');
const reportPath = 'test-results/playwright-report.json';
const summaryPath = process.env.GITHUB_STEP_SUMMARY;
let lines = ['## Playwright failure details'];
if (!fs.existsSync(reportPath)) {
  lines.push('', 'No Playwright JSON report was produced. Check the test command/setup logs.');
} else {
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  const visit = (suite, parents = []) => {
    const next = suite.title ? [...parents, suite.title] : parents;
    for (const spec of suite.specs || []) for (const test of spec.tests || []) {
      const failed = (test.results || []).filter(r => r.status !== 'passed' && r.status !== 'skipped');
      for (const result of failed) {
        lines.push('', `### ${[...next, spec.title].filter(Boolean).join(' › ')}`, `- **Status:** ${result.status}`, `- **File/line:** ${spec.file || suite.file || 'unknown'}:${spec.line || suite.line || '?'}`);
        for (const error of result.errors || []) lines.push(`- **Error:** ${String(error.message || error.value || error).replace(/\n/g, '\n  ')}`);
      }
      if ((test.results || []).some(r => r.status === 'skipped')) lines.push('', `- Skipped: ${[...next, spec.title].filter(Boolean).join(' › ')} (${spec.file || suite.file || 'unknown'}:${spec.line || '?'})`);
    }
    for (const child of suite.suites || []) visit(child, next);
  };
  for (const suite of report.suites || []) visit(suite);
  const stats = report.stats || {};
  lines.push('', `**Totals:** passed ${stats.expected ?? 'unknown'}; failed ${stats.unexpected ?? 'unknown'}; skipped ${stats.skipped ?? 'unknown'}; flaky ${stats.flaky ?? 'unknown'}.`);
  if (!(stats.unexpected || stats.flaky)) lines.push('', 'No failed Playwright tests were present in the report.');
}
const output = lines.join('\n') + '\n';
if (summaryPath) fs.appendFileSync(summaryPath, output);
process.stdout.write(output);

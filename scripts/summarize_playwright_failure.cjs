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
if (fs.existsSync(reportPath)) {
  const emit = (suite, parents = []) => {
    const next = suite.title ? [...parents, suite.title] : parents;
    for (const spec of suite.specs || []) for (const test of spec.tests || []) for (const result of test.results || []) {
      if (result.status === 'passed' || result.status === 'skipped') continue;
      const title = [...next, spec.title].filter(Boolean).join(' > ').replace(/[\\r\\n]/g, ' ');
      const location = `${spec.file || suite.file || 'unknown'}:${spec.line || suite.line || 1}`;
      const details = (result.errors || []).map(e => e.message || e.value || String(e)).join(' | ').replace(/[\\r\\n]/g, ' ').replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
      process.stdout.write(`::error file=${location.split(':')[0]},line=${location.split(':')[1]} title=${title}::${details.slice(0, 8000)}\\n`);
    }
    for (const child of suite.suites || []) emit(child, next);
  };
  for (const suite of JSON.parse(fs.readFileSync(reportPath, 'utf8')).suites || []) emit(suite);
}

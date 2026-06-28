const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const resultsDir = path.resolve(process.cwd(), 'test-results');
const jsonPath = path.join(resultsDir, 'cucumber-report.json');
const htmlPath = path.join(resultsDir, 'cucumber-report.html');
const pdfPath = path.join(resultsDir, 'cucumber-report.pdf');

const STATUS_ORDER = ['passed', 'failed', 'undefined', 'pending', 'skipped', 'ambiguous'];
const STATUS_PRIORITY = ['failed', 'ambiguous', 'undefined', 'pending', 'skipped', 'passed'];
const STATUS_LABELS = {
  passed: 'Passed',
  failed: 'Failed',
  undefined: 'Undefined',
  pending: 'Pending',
  skipped: 'Skipped',
  ambiguous: 'Ambiguous',
};
const STATUS_COLORS = {
  passed: '#1f9d66',
  failed: '#d64545',
  undefined: '#8b5cf6',
  pending: '#d97706',
  skipped: '#64748b',
  ambiguous: '#0ea5e9',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(nanoseconds = 0) {
  const ms = Math.round(nanoseconds / 1_000_000);

  if (ms < 1000) {
    return `${ms} ms`;
  }

  const seconds = ms / 1000;
  if (seconds < 60) {
    return `${seconds.toFixed(2)} s`;
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return `${minutes}m ${remainingSeconds}s`;
}

function getScenarioStatus(steps) {
  const statuses = steps.map((step) => step.status || step.result?.status || 'skipped');
  return STATUS_PRIORITY.find((status) => statuses.includes(status)) || 'passed';
}

function readResults() {
  if (!fs.existsSync(jsonPath)) {
    return [];
  }

  const content = fs.readFileSync(jsonPath, 'utf8').trim();
  if (!content) {
    return [];
  }

  return JSON.parse(content);
}

function buildReportData(features) {
  const scenarios = [];

  for (const feature of features) {
    for (const element of feature.elements || []) {
      if (element.type !== 'scenario') {
        continue;
      }

      const steps = (element.steps || [])
        .filter((step) => !step.hidden && !['Before', 'After'].includes(step.keyword))
        .map((step) => ({
          keyword: step.keyword,
          name: step.name,
          status: step.result?.status || 'skipped',
          duration: step.result?.duration || 0,
          error: step.result?.error_message || '',
        }));
      const status = getScenarioStatus(steps);
      const duration = steps.reduce((total, step) => total + step.duration, 0);
      const failedStep = steps.find((step) => step.error);

      scenarios.push({
        feature: feature.name,
        scenario: element.name,
        tags: (element.tags || []).map((tag) => tag.name),
        line: element.line,
        status,
        result: failedStep?.error || STATUS_LABELS[status] || status,
        duration,
        steps,
      });
    }
  }

  const counts = STATUS_ORDER.reduce((accumulator, status) => {
    accumulator[status] = scenarios.filter((scenario) => scenario.status === status).length;
    return accumulator;
  }, {});

  const totalDuration = scenarios.reduce((total, scenario) => total + scenario.duration, 0);

  return {
    generatedAt: new Date(),
    browser: process.env.TEST_BROWSER || process.env.BROWSER || 'chromium',
    scenarios,
    counts,
    totalDuration,
  };
}

function createPieGradient(counts, total) {
  if (!total) {
    return '#e5e7eb 0deg 360deg';
  }

  let current = 0;
  const segments = [];

  for (const status of STATUS_ORDER) {
    const count = counts[status] || 0;
    if (!count) {
      continue;
    }

    const start = current;
    const end = current + (count / total) * 360;
    segments.push(`${STATUS_COLORS[status]} ${start.toFixed(2)}deg ${end.toFixed(2)}deg`);
    current = end;
  }

  return segments.join(', ');
}

function renderHtml(data) {
  const total = data.scenarios.length;
  const passed = data.counts.passed || 0;
  const failed = data.counts.failed || 0;
  const passRate = total ? Math.round((passed / total) * 100) : 0;
  const pieGradient = createPieGradient(data.counts, total);

  const scenarioRows = data.scenarios.map((scenario, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>
        <strong>${escapeHtml(scenario.scenario)}</strong>
        <span>${escapeHtml(scenario.feature)}${scenario.line ? `:${scenario.line}` : ''}</span>
        ${scenario.tags.length ? `<small>${escapeHtml(scenario.tags.join(' '))}</small>` : ''}
      </td>
      <td><span class="status status-${escapeHtml(scenario.status)}">${escapeHtml(STATUS_LABELS[scenario.status] || scenario.status)}</span></td>
      <td>${escapeHtml(formatDuration(scenario.duration))}</td>
      <td>${escapeHtml(data.browser)}</td>
      <td class="result">${escapeHtml(scenario.result).split('\n')[0]}</td>
    </tr>
  `).join('');

  const details = data.scenarios.map((scenario) => `
    <section class="scenario-detail">
      <div class="scenario-heading">
        <h2>${escapeHtml(scenario.scenario)}</h2>
        <span class="status status-${escapeHtml(scenario.status)}">${escapeHtml(STATUS_LABELS[scenario.status] || scenario.status)}</span>
      </div>
      <p>${escapeHtml(scenario.feature)}${scenario.line ? `, line ${scenario.line}` : ''} · ${escapeHtml(formatDuration(scenario.duration))} · ${escapeHtml(data.browser)}</p>
      <table>
        <thead>
          <tr>
            <th>Step</th>
            <th>Status</th>
            <th>Runtime</th>
          </tr>
        </thead>
        <tbody>
          ${scenario.steps.map((step) => `
            <tr>
              <td>${escapeHtml(`${step.keyword}${step.name}`)}</td>
              <td><span class="status status-${escapeHtml(step.status)}">${escapeHtml(STATUS_LABELS[step.status] || step.status)}</span></td>
              <td>${escapeHtml(formatDuration(step.duration))}</td>
            </tr>
            ${step.error ? `<tr><td colspan="3"><pre>${escapeHtml(step.error)}</pre></td></tr>` : ''}
          `).join('')}
        </tbody>
      </table>
    </section>
  `).join('');

  const legend = STATUS_ORDER.filter((status) => data.counts[status]).map((status) => `
    <div class="legend-item">
      <span style="background:${STATUS_COLORS[status]}"></span>
      <strong>${escapeHtml(STATUS_LABELS[status])}</strong>
      <em>${data.counts[status]}</em>
    </div>
  `).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Cucumber Execution Report</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #f4f7fb;
      color: #172033;
      font-family: Arial, Helvetica, sans-serif;
      line-height: 1.45;
    }
    main {
      max-width: 1180px;
      margin: 0 auto;
      padding: 32px 24px 56px;
    }
    header {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 24px;
      margin-bottom: 24px;
    }
    h1, h2 { margin: 0; }
    h1 { font-size: 30px; }
    h2 { font-size: 18px; }
    .generated { color: #536179; font-size: 14px; margin-top: 6px; }
    .summary {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .metric, .chart-panel, .table-panel, .scenario-detail {
      background: #fff;
      border: 1px solid #d9e1ec;
      border-radius: 8px;
      box-shadow: 0 8px 22px rgba(29, 45, 68, 0.07);
    }
    .metric { padding: 16px; }
    .metric span { display: block; color: #5b687c; font-size: 12px; text-transform: uppercase; }
    .metric strong { display: block; font-size: 25px; margin-top: 5px; }
    .chart-panel {
      display: grid;
      grid-template-columns: 240px 1fr;
      align-items: center;
      gap: 28px;
      padding: 22px;
      margin-bottom: 18px;
    }
    .pie {
      width: 220px;
      aspect-ratio: 1;
      border-radius: 50%;
      background: conic-gradient(${pieGradient});
      display: grid;
      place-items: center;
      box-shadow: inset 0 0 0 1px rgba(23, 32, 51, 0.06);
    }
    .pie::after {
      content: "${passRate}%";
      width: 118px;
      aspect-ratio: 1;
      border-radius: 50%;
      background: #fff;
      display: grid;
      place-items: center;
      font-size: 28px;
      font-weight: 700;
      color: #172033;
    }
    .legend {
      display: grid;
      grid-template-columns: repeat(3, minmax(120px, 1fr));
      gap: 12px;
    }
    .legend-item {
      display: grid;
      grid-template-columns: 14px 1fr auto;
      align-items: center;
      gap: 8px;
      color: #334155;
    }
    .legend-item span {
      width: 12px;
      height: 12px;
      border-radius: 50%;
    }
    .legend-item em { color: #64748b; font-style: normal; }
    .table-panel { overflow: hidden; margin-bottom: 18px; }
    table {
      width: 100%;
      border-collapse: collapse;
      background: #fff;
    }
    th, td {
      border-bottom: 1px solid #e4eaf2;
      padding: 11px 12px;
      text-align: left;
      vertical-align: top;
      font-size: 14px;
    }
    th {
      background: #edf2f7;
      color: #44546a;
      font-size: 12px;
      text-transform: uppercase;
    }
    td span, td small {
      display: block;
      color: #64748b;
      margin-top: 3px;
    }
    .status {
      display: inline-block;
      min-width: 82px;
      border-radius: 999px;
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      padding: 4px 9px;
      text-align: center;
      text-transform: uppercase;
    }
    .status-passed { background: ${STATUS_COLORS.passed}; }
    .status-failed { background: ${STATUS_COLORS.failed}; }
    .status-undefined { background: ${STATUS_COLORS.undefined}; }
    .status-pending { background: ${STATUS_COLORS.pending}; }
    .status-skipped { background: ${STATUS_COLORS.skipped}; }
    .status-ambiguous { background: ${STATUS_COLORS.ambiguous}; }
    .result {
      max-width: 360px;
      word-break: break-word;
    }
    .scenario-detail {
      padding: 18px;
      margin-bottom: 16px;
      break-inside: avoid;
    }
    .scenario-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 4px;
    }
    .scenario-detail p { color: #64748b; margin: 0 0 12px; }
    pre {
      white-space: pre-wrap;
      margin: 0;
      color: #b42318;
      background: #fff1f1;
      border-radius: 6px;
      padding: 10px;
    }
    @media print {
      body { background: #fff; }
      main { max-width: none; padding: 18px; }
      .metric, .chart-panel, .table-panel, .scenario-detail { box-shadow: none; }
    }
    @media (max-width: 820px) {
      header, .chart-panel { display: block; }
      .summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .pie { margin-bottom: 18px; }
      .legend { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <div>
        <h1>Cucumber Execution Report</h1>
        <div class="generated">Generated ${escapeHtml(data.generatedAt.toLocaleString())}</div>
      </div>
      <div class="generated">HTML: cucumber-report.html · PDF: cucumber-report.pdf</div>
    </header>

    <section class="summary">
      <div class="metric"><span>Total Scenarios</span><strong>${total}</strong></div>
      <div class="metric"><span>Passed</span><strong>${passed}</strong></div>
      <div class="metric"><span>Failed</span><strong>${failed}</strong></div>
      <div class="metric"><span>Total Runtime</span><strong>${escapeHtml(formatDuration(data.totalDuration))}</strong></div>
      <div class="metric"><span>Browser</span><strong>${escapeHtml(data.browser)}</strong></div>
    </section>

    <section class="chart-panel">
      <div class="pie" aria-label="Scenario status pie chart"></div>
      <div>
        <h2>Execution Status</h2>
        <div class="generated">${passRate}% pass rate across ${total} scenario${total === 1 ? '' : 's'}.</div>
        <div class="legend">${legend || '<div class="legend-item">No scenario data found.</div>'}</div>
      </div>
    </section>

    <section class="table-panel">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Scenario</th>
            <th>Status</th>
            <th>Runtime</th>
            <th>Browser</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          ${scenarioRows || '<tr><td colspan="6">No scenario data found.</td></tr>'}
        </tbody>
      </table>
    </section>

    ${details}
  </main>
</body>
</html>`;
}

async function writePdf() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(`file://${htmlPath.replace(/\\/g, '/')}`, { waitUntil: 'load' });
  await page.pdf({
    path: pdfPath,
    format: 'A4',
    printBackground: true,
    margin: {
      top: '12mm',
      right: '10mm',
      bottom: '12mm',
      left: '10mm',
    },
  });
  await browser.close();
}

async function main() {
  fs.mkdirSync(resultsDir, { recursive: true });
  const features = readResults();
  const data = buildReportData(features);
  fs.writeFileSync(htmlPath, renderHtml(data), 'utf8');
  await writePdf();

  console.log(`HTML report: ${htmlPath}`);
  console.log(`PDF report: ${pdfPath}`);
}

main().catch((error) => {
  console.error('Failed to generate reports');
  console.error(error);
  process.exit(1);
});

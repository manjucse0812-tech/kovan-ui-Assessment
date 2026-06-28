const { spawn } = require('child_process');
const path = require('path');

function run(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: 'inherit',
      shell: false,
      ...options,
    });

    child.on('close', (code) => resolve(code ?? 1));
    child.on('error', (error) => {
      console.error(error);
      resolve(1);
    });
  });
}

async function main() {
  const cucumberBin = path.join('node_modules', '@cucumber', 'cucumber', 'bin', 'cucumber.js');
  const featureArgs = process.argv.slice(2);
  const cucumberCode = await run(process.execPath, [cucumberBin, '--config', 'cucumber.json', ...featureArgs], {
    env: {
      ...process.env,
      TEST_BROWSER: process.env.TEST_BROWSER || process.env.BROWSER || 'chromium',
    },
  });

  const reportCode = await run(process.execPath, [path.join('scripts', 'generate-report.js')], {
    env: {
      ...process.env,
      TEST_BROWSER: process.env.TEST_BROWSER || process.env.BROWSER || 'chromium',
    },
  });

  if (cucumberCode !== 0) {
    process.exit(cucumberCode);
  }

  process.exit(reportCode);
}

main();

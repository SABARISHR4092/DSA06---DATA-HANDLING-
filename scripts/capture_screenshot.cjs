const puppeteer = require('../frontend/node_modules/puppeteer-core');
const path = require('path');
const fs = require('fs');

async function main() {
  console.log('Launching Chrome to capture dashboard screenshot...');
  const executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  
  const browser = await puppeteer.launch({
    executablePath,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--window-size=1920,1080'],
    defaultViewport: { width: 1920, height: 1080 }
  });

  const page = await browser.newPage();
  console.log('Navigating to http://127.0.0.1:8055 ...');
  await page.goto('http://127.0.0.1:8055', { waitUntil: 'networkidle0', timeout: 30000 });

  console.log('Waiting 4 seconds for 3D globe and charts animation...');
  await new Promise(r => setTimeout(r, 4000));

  const workspaceOut = path.resolve(__dirname, '..', 'earthwatch_dashboard.png');
  const fullpageOut = path.resolve(__dirname, '..', 'earthwatch_fullpage.png');
  const artifactDir = 'C:\\Users\\sabar\\.gemini\\antigravity\\brain\\99de2631-bf5b-400c-a84b-d91bb9d15eac';
  const artifactOut = path.join(artifactDir, 'earthwatch_dashboard.png');
  const artifactFullOut = path.join(artifactDir, 'earthwatch_fullpage.png');

  await page.screenshot({ path: workspaceOut, fullPage: false });
  console.log(`Saved viewport screenshot to: ${workspaceOut}`);

  await page.screenshot({ path: fullpageOut, fullPage: true });
  console.log(`Saved fullpage screenshot to: ${fullpageOut}`);

  if (fs.existsSync(artifactDir)) {
    fs.copyFileSync(workspaceOut, artifactOut);
    fs.copyFileSync(fullpageOut, artifactFullOut);
    console.log(`Copied screenshots to artifacts directory.`);
  }

  await browser.close();
  console.log('Done!');
}

main().catch(err => {
  console.error('Screenshot capture failed:', err);
  process.exit(1);
});

import { test, expect } from '@playwright/test';
import * as path from 'path';
import * as fs from 'fs';

const screenshotDir = 'C:\\Users\\admin\\.gemini\\antigravity\\brain\\49e38f5e-adca-4df2-916b-ecdbe48de610\\screenshots';

test.describe('Full Page Screenshots and Live Network Audit', () => {
  test('Capture screenshots and record REST API network calls for all pages', async ({ page }) => {
    if (!fs.existsSync(screenshotDir)) {
      fs.mkdirSync(screenshotDir, { recursive: true });
    }

    const networkLog: Array<{ page: string; method: string; url: string; status: number }> = [];

    page.on('response', (response) => {
      const url = response.url();
      if (url.includes('/api/v1/')) {
        networkLog.push({
          page: page.url(),
          method: response.request().method(),
          url: url.replace('http://localhost:3000', '').replace('http://localhost:4000', ''),
          status: response.status(),
        });
      }
    });

    // 1. Login
    await page.goto('/login');
    await page.waitForSelector('button:has-text("Admin")', { timeout: 15000 });
    await page.click('button:has-text("Admin")');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    const pages = [
      { path: '/dashboard', name: '01-dashboard.png' },
      { path: '/leads', name: '02-leads.png' },
      { path: '/deals', name: '03-deals.png' },
      { path: '/companies', name: '04-companies.png' },
      { path: '/contacts', name: '05-contacts.png' },
      { path: '/tasks', name: '06-tasks.png' },
      { path: '/inventory', name: '07-inventory.png' },
      { path: '/quotes', name: '08-quotes.png' },
      { path: '/invoices', name: '09-invoices.png' },
    ];

    for (const p of pages) {
      await page.goto(p.path);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: path.join(screenshotDir, p.name), fullPage: true });
    }

    // Write network log summary
    const logSummaryPath = path.join(screenshotDir, 'network-audit.json');
    fs.writeFileSync(logSummaryPath, JSON.stringify(networkLog, null, 2));
    console.log('Successfully captured', pages.length, 'page screenshots and recorded', networkLog.length, 'network calls.');
  });
});

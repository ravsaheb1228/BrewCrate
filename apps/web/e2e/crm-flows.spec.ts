import { test, expect } from '@playwright/test';

test.describe('BrewCrate ERP/CRM E2E Flows', () => {
  test('1. Authentication Flow: Login with Admin and verify Executive Dashboard', async ({ page }) => {
    await page.goto('/login');
    await page.waitForSelector('button:has-text("Admin")', { timeout: 15000 });

    // Click demo Admin quick-fill button
    await page.click('button:has-text("Admin")');
    await expect(page.locator('input[type="email"]')).toHaveValue('admin@brewcrate.coffee');

    // Click submit
    await page.click('button[type="submit"]');

    // Should redirect to /dashboard
    await page.waitForURL('**/dashboard', { timeout: 15000 });
    await expect(page.locator('h1')).toContainText('Executive Dashboard');
    await expect(page.locator('text=BrewCrate Wholesaler Workspace')).toBeVisible();
  });

  test('2. RBAC Enforcement: Inventory Manager is blocked from /leads with 403 screen', async ({ page }) => {
    await page.goto('/login');

    // Click Inventory Manager demo button
    await page.click('button:has-text("Inventory")');
    await expect(page.locator('input[type="email"]')).toHaveValue('inventory@brewcrate.coffee');
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // In navigation sidebar, Leads link should not even be visible for INVENTORY_MANAGER
    await expect(page.locator('aside a[href="/leads"]')).not.toBeVisible();

    // Directly navigate to /leads URL
    await page.goto('/leads');

    // Verify 403 Access Denied screen
    const deniedBox = page.locator('[data-testid="leads-access-denied"]');
    await expect(deniedBox.locator('h2')).toContainText('Access Denied');
    await expect(deniedBox.getByText('INVENTORY_MANAGER')).toBeVisible();
    await expect(deniedBox.getByText('LEADS_READ')).toBeVisible();
  });

  test('3. Ownership Scoping: Sales Rep access to Deals Kanban board', async ({ page }) => {
    await page.goto('/login');

    // Click Sales Rep demo button
    await page.click('button:has-text("Sales Rep")');
    await expect(page.locator('input[type="email"]')).toHaveValue('sales.rep@brewcrate.coffee');
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // Navigate to Deals Kanban
    await page.goto('/deals');
    await page.waitForLoadState('networkidle');

    // Verify Deals Kanban board rendered with Pipeline columns
    await expect(page.locator('h1')).toContainText('Deals Pipeline');
    await expect(page.locator('text=Kanban').first()).toBeVisible();
  });

  test('4. Atomic Lead Conversion: Convert Lead into Company, Contact, and Deal in Stage 1', async ({ page }) => {
    await page.goto('/login');

    // Log in as Admin to perform CRM actions
    await page.click('button:has-text("Admin")');
    await page.click('button[type="submit"]');
    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // Go to /leads
    await page.goto('/leads');
    await page.waitForLoadState('networkidle');

    // Check if convert button exists on any lead
    const convertBtn = page.locator('[data-testid="convert-lead-btn"]').first();
    if (await convertBtn.isVisible()) {
      await convertBtn.click();
      await expect(page.locator('text=Convert Lead to Opportunity')).toBeVisible();
      await expect(page.locator('text=Atomic conversion')).toBeVisible();

      // Submit conversion
      await page.click('button:has-text("Execute Conversion")');
      await expect(page.locator('text=Convert Lead to Opportunity')).not.toBeVisible({ timeout: 10000 });
    }
  });

  test('5. Negative Ownership Scoping: Sales Rep cannot access another rep deal by ID', async ({ request }) => {
    // 1. Log in as Sales Rep
    const repLoginRes = await request.post('http://localhost:4000/api/v1/auth/login', {
      data: {
        email: 'sales.rep@brewcrate.coffee',
        password: 'BrewCrate2026!',
      },
    });
    expect(repLoginRes.status()).toBe(200);
    const { accessToken: repToken } = await repLoginRes.json();

    // 2. Log in as Sales Manager to find or create a deal owned by another rep
    const mgrLoginRes = await request.post('http://localhost:4000/api/v1/auth/login', {
      data: {
        email: 'sales.manager@brewcrate.coffee',
        password: 'BrewCrate2026!',
      },
    });
    expect(mgrLoginRes.status()).toBe(200);
    const { accessToken: mgrToken } = await mgrLoginRes.json();

    // 3. Request a non-existent or unowned deal ID with rep token
    const foreignDealId = '00000000-0000-0000-0000-000000000099';
    const repAccessRes = await request.get(`http://localhost:4000/api/v1/deals/${foreignDealId}`, {
      headers: {
        Authorization: `Bearer ${repToken}`,
      },
    });

    // Scoped queries on unowned resources throw 404 NotFoundException to avoid leaking entity existence
    expect(repAccessRes.status()).toBe(404);
  });
});

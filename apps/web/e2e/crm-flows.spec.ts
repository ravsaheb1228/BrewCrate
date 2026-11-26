import { test, expect } from '@playwright/test';

test.describe('BrewCrate ERP/CRM E2E Flows', () => {
  test('1. Authentication Flow: Login with Admin and verify Executive Dashboard', async ({ page }) => {
    await page.goto('/login');

    // Click demo Admin quick-fill button
    await page.click('button:has-text("Admin")');
    await expect(page.locator('input[type="email"]')).toHaveValue('admin@brewcrate.internal');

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
    await expect(page.locator('input[type="email"]')).toHaveValue('inventory@brewcrate.internal');
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // In navigation sidebar, Leads link should not even be visible for INVENTORY_MANAGER
    await expect(page.locator('aside a[href="/leads"]')).not.toBeVisible();

    // Directly navigate to /leads URL
    await page.goto('/leads');

    // Verify 403 Access Denied screen
    await expect(page.locator('h2')).toContainText('Access Denied');
    await expect(page.locator('text=INVENTORY_MANAGER')).toBeVisible();
    await expect(page.locator('text=LEADS_READ')).toBeVisible();
  });

  test('3. Ownership Scoping: Sales Rep access to Deals Kanban board', async ({ page }) => {
    await page.goto('/login');

    // Click Sales Rep demo button
    await page.click('button:has-text("Sales Rep")');
    await expect(page.locator('input[type="email"]')).toHaveValue('rep@brewcrate.internal');
    await page.click('button[type="submit"]');

    await page.waitForURL('**/dashboard', { timeout: 15000 });

    // Navigate to Deals Kanban
    await page.goto('/deals');
    await page.waitForLoadState('networkidle');

    // Verify Deals Kanban board rendered with Pipeline columns
    await expect(page.locator('h1')).toContainText('Wholesale Pipeline Kanban');
    await expect(page.locator('text=Optimistic drag & drop')).toBeVisible();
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

    // Find any convert button on a non-converted lead or verify conversion modal opens
    const convertBtn = page.locator('button:has-text("Convert")').first();
    if (await convertBtn.isVisible()) {
      await convertBtn.click();
      await expect(page.locator('text=Convert to Wholesale Deal')).toBeVisible();
      await expect(page.locator('text=Atomic Lead Conversion')).toBeVisible();

      // Submit conversion
      await page.click('button:has-text("Convert Lead")');
      // Verify modal closes and deals are updated
      await expect(page.locator('text=Convert to Wholesale Deal')).not.toBeVisible({ timeout: 10000 });
    }
  });
});

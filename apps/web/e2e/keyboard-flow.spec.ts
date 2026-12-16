import { expect, test, type Page } from '@playwright/test';

/**
 * The core promise: an accountant can run the books without touching the
 * mouse. Every step below uses the keyboard only.
 */

async function createLedger(page: Page, name: string, group: string) {
  await page.keyboard.type(name);
  await page.keyboard.press('Enter'); // to group
  await page.keyboard.type(group);
  await page.keyboard.press('Enter'); // pick group
  await page.keyboard.press('Control+a');
  await expect(page.getByText(`Ledger "${name}" created`)).toBeVisible();
}

async function line(page: Page, ledger: string, debit: string | null, credit: string | null) {
  await page.keyboard.type(ledger);
  await page.keyboard.press('Enter'); // choose ledger
  await page.keyboard.press('Enter'); // to debit
  if (debit) await page.keyboard.type(debit);
  await page.keyboard.press('Enter'); // to credit
  if (credit) await page.keyboard.type(credit);
  await page.keyboard.press('Enter'); // to next line
}

test('keyboard only: set up company, enter a GST sale, read the books', async ({ page }) => {
  const company = `E2E Traders ${Date.now()}`;
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();

  // Company
  await page.keyboard.type(company);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Gateway')).toBeVisible();

  // Masters: C opens ledger creation from the Gateway
  await page.keyboard.press('c');
  await expect(page.getByRole('heading', { name: 'Ledger creation' })).toBeVisible();
  await createLedger(page, 'Acme Traders', 'Sundry Debtors');
  await createLedger(page, 'Sales', 'Sales Accounts');
  await createLedger(page, 'Output CGST', 'Duties & Taxes');
  await createLedger(page, 'Output SGST', 'Duties & Taxes');
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Gateway')).toBeVisible();

  // Sales voucher: V, then F8
  await page.keyboard.press('v');
  await page.keyboard.press('F8');
  await expect(page.getByLabel('Voucher type')).toHaveText('Sales');
  await page.getByRole('combobox', { name: 'Ledger line 1' }).focus();
  await line(page, 'Acme', '1180', null);
  await line(page, 'Sales', null, '1000'); // credit was pre-filled with 1180.00; typing replaces it
  await line(page, 'CGST', null, '90');
  await page.keyboard.type('SGST');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Credit line 4')).toHaveValue('90.00'); // balancing amount pre-filled
  await expect(page.getByLabel('Total debit')).toHaveText('1,180.00');
  await expect(page.getByLabel('Total credit')).toHaveText('1,180.00');
  await page.keyboard.press('Control+a');
  await expect(page.getByText('Sales S/0001 saved')).toBeVisible();

  // Trial balance via T, drill down with Enter, back with Esc
  await page.keyboard.press('Escape');
  await page.keyboard.press('t');
  await expect(page.getByLabel('Grand total debit')).toHaveText('1,180.00');
  await expect(page.getByLabel('Grand total credit')).toHaveText('1,180.00');
  await page.keyboard.press('Enter'); // first row: Acme Traders (Sundry Debtors sorts first)
  await expect(page.getByRole('heading', { name: /Ledger: / })).toBeVisible();
  await page.keyboard.press('Enter'); // drill into the voucher
  await expect(page.getByRole('heading', { name: 'Sales S/0001' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Gateway')).toBeVisible();

  // Dashboard reflects the sale
  await expect(page.getByLabel('Dashboard')).toContainText('1,180.00 Dr');

  // Search: Ctrl+K finds a ledger
  await page.keyboard.press('Control+k');
  await expect(page.getByPlaceholder('Search ledgers, vouchers, reports…')).toBeFocused();
  await page.keyboard.type('Acme');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Ledger: Acme Traders' })).toBeVisible();
});

test('unbalanced voucher is refused with a clear message', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.keyboard.type(`E2E Refusal ${Date.now()}`);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Gateway')).toBeVisible();
  await page.keyboard.press('c');
  await createLedger(page, 'Rent', 'Indirect Expenses');
  await createLedger(page, 'Landlord', 'Sundry Creditors');
  await page.keyboard.press('Escape');
  await page.keyboard.press('v');
  await page.keyboard.press('F7');
  await page.getByRole('combobox', { name: 'Ledger line 1' }).focus();
  await line(page, 'Rent', '500', null);
  await page.keyboard.type('Landlord');
  await page.keyboard.press('Enter'); // choose ledger
  await page.keyboard.press('Enter'); // to debit
  await page.keyboard.press('Enter'); // to credit, pre-filled with 500.00
  await page.keyboard.type('400');
  await page.keyboard.press('Control+a');
  await expect(page.getByText('Debit and credit differ by 100.00')).toBeVisible();
  await expect(page.getByText('saved')).toHaveCount(0);
});

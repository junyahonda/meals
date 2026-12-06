import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, devices } from 'playwright-core';

const url = process.env.APP_URL ?? 'http://localhost:8000/';
const screenshotDir = process.env.SCREENSHOT_DIR;

test('mobile planning, shopping, and custom meal flow', {timeout: 30_000}, async t => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}),
  });
  t.after(() => browser.close());
  const context = await browser.newContext({...devices['Pixel 7'], permissions: ['clipboard-read', 'clipboard-write']});
  const page = await context.newPage();
  const errors = [];
  const externalRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (new URL(request.url()).origin !== new URL(url).origin) externalRequests.push(request.url());
  });

  if (screenshotDir) await mkdir(screenshotDir, {recursive: true});
  const screenshot = async name => {
    if (screenshotDir) {
      await page.locator('#notice:empty').waitFor({state: 'attached'});
      await page.screenshot({path: join(screenshotDir, name), fullPage: true});
    }
  };

  await page.goto(url);
  assert.equal(await page.title(), 'Weekly Dinners');
  assert.equal(await page.locator('#week-grid select').count(), 7);
  assert.equal(await page.getByLabel('Monday', {exact: true}).locator('option').count(), 13);
  const groceries = page.locator('.tabs button[data-view=groceries]');
  await groceries.click();
  assert.match(await page.locator('#grocery-list').innerText(), /No groceries yet/);

  await page.getByRole('button', {name: 'Meal library'}).click();
  await page.getByRole('button', {name: '+ Add meal'}).click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('Meal name').fill('Crispy chickpea bowls');
  const ingredient = editor.getByRole('group', {name: 'Ingredient 1'});
  await ingredient.getByLabel('Name').fill('chickpeas');
  await ingredient.getByLabel('Quantity').fill('1.5');
  await ingredient.getByLabel('Unit').fill('CAN');
  await ingredient.getByLabel('Aisle').selectOption('Pantry');
  await editor.getByRole('button', {name: '+ Add ingredient'}).click();
  const second = editor.getByRole('group', {name: 'Ingredient 2'});
  await second.getByLabel('Name').fill('Chickpeas');
  await second.getByLabel('Quantity').fill('1');
  await second.getByLabel('Unit').fill('cup');
  await second.getByLabel('Aisle').selectOption('Pantry');
  await editor.getByRole('button', {name: 'Save meal'}).click();
  assert.ok(await page.getByRole('heading', {name: 'Crispy chickpea bowls'}).isVisible());
  assert.equal(await page.locator('#custom-meals .meal-info p').innerText(), 'Chickpeas');
  await screenshot('mobile-library.png');

  const week = page.getByRole('button', {name: 'This week', exact: true});
  await week.click();
  const monday = page.getByLabel('Monday', {exact: true});
  const tuesday = page.getByLabel('Tuesday', {exact: true});
  const wednesday = page.getByLabel('Wednesday', {exact: true});
  await monday.selectOption({label: 'Chickpea coconut curry'});
  await tuesday.selectOption({label: 'Crispy chickpea bowls'});
  await wednesday.selectOption({label: 'Vegetable fried rice'});
  assert.equal(await page.locator('#plan-count').innerText(), '3 of 7 dinners planned');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), page.viewportSize().width);
  await screenshot('mobile-week.png');

  await page.getByRole('button', {name: 'View grocery list'}).click();
  const pantry = page.locator('.grocery-group').filter({has: page.getByRole('heading', {name: 'Pantry', exact: true})});
  const chickpeas = pantry.getByRole('checkbox', {name: 'Chickpeas 2.5 can + 1 cup', exact: true});
  assert.ok(await chickpeas.isVisible());
  assert.equal(await pantry.getByRole('checkbox', {name: /^Chickpeas /i}).count(), 1);
  assert.ok(await pantry.getByRole('checkbox', {name: 'Rice 2 cup', exact: true}).isVisible());
  await chickpeas.check();
  assert.match(await page.locator('#shopping-progress').innerText(), /1 of \d+ items checked/);
  await page.evaluate(() => Object.defineProperty(navigator, 'share', {value: undefined, configurable: true}));
  await page.getByRole('button', {name: 'Copy / share'}).click();
  await page.getByText('Grocery list copied.', {exact: true}).waitFor();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /☑ Chickpeas — 2\.5 can \+ 1 cup/);
  await page.reload();
  assert.match(await tuesday.locator('option:checked').innerText(), /Crispy chickpea bowls/);
  await groceries.click();
  assert.ok(await chickpeas.isChecked());
  await screenshot('mobile-groceries.png');

  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  assert.match(await tuesday.locator('option:checked').innerText(), /Crispy chickpea bowls/);
  await context.setOffline(false);

  await page.getByRole('button', {name: 'Meal library'}).click();
  const edit = page.getByRole('button', {name: 'Edit Crispy chickpea bowls'});
  await edit.click();
  await ingredient.getByLabel('Quantity').fill('2');
  await editor.getByRole('button', {name: 'Save meal'}).click();
  await groceries.click();
  const updated = pantry.getByRole('checkbox', {name: 'Chickpeas 3 can + 1 cup', exact: true});
  assert.ok(await updated.isVisible());
  assert.equal(await updated.isChecked(), false);

  await page.getByRole('button', {name: 'Meal library'}).click();
  await edit.click();
  page.once('dialog', dialog => dialog.accept());
  await editor.getByRole('button', {name: 'Delete meal'}).click();
  await week.click();
  assert.equal(await tuesday.inputValue(), '');
  assert.equal(await page.locator('#plan-count').innerText(), '2 of 7 dinners planned');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', {name: 'Clear week'}).click();
  await groceries.click();
  assert.match(await page.locator('#grocery-list').innerText(), /No groceries yet/);
  assert.deepEqual(errors, []);
  assert.deepEqual(externalRequests, []);
});

test('open tabs keep each other’s dinner picks and grocery checkmarks', {timeout: 15_000}, async t => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}),
  });
  t.after(() => browser.close());
  const context = await browser.newContext();
  const [first, second] = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all([first.goto(url), second.goto(url)]);

  await first.getByLabel('Monday', {exact: true}).selectOption('lemon-chicken');
  await second.getByText('1 of 7 dinners planned', {exact: true}).waitFor({timeout: 5000});
  await second.getByLabel('Tuesday', {exact: true}).selectOption('black-bean-tacos');
  await first.getByText('2 of 7 dinners planned', {exact: true}).waitFor({timeout: 5000});
  assert.equal(await first.getByLabel('Monday', {exact: true}).inputValue(), 'lemon-chicken');
  assert.equal(await first.getByLabel('Tuesday', {exact: true}).inputValue(), 'black-bean-tacos');

  for (const tab of [first, second]) {
    await tab.locator('.tabs button[data-view=groceries]').click();
  }
  const lemons = 'Lemons 1 whole';
  await second.getByRole('checkbox', {name: lemons, exact: true}).check();
  await first.getByRole('checkbox', {name: lemons, exact: true, checked: true}).waitFor({timeout: 5000});
});

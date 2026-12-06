import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, devices } from 'playwright-core';

const url = process.env.APP_URL ?? 'http://localhost:8000/';
const screenshotDir = process.env.SCREENSHOT_DIR;
const phone = devices['Pixel 7'];

async function openPhone(t, options) {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}),
  });
  t.after(() => browser.close());
  return browser.newPage({...phone, ...options});
}

async function screenshot(page, name, fullPage = true) {
  if (!screenshotDir) return;
  await mkdir(screenshotDir, {recursive: true});
  await page.screenshot({path: join(screenshotDir, `fix-${name}.png`), fullPage});
}

test('Back, X and Escape close the editor without leaving a stack of entries', {timeout: 15_000}, async t => {
  const page = await openPhone(t);
  await page.goto('data:text/html,Previous%20page');
  await page.goto(url);
  await page.getByRole('button', {name: 'Meal library'}).click();
  const add = page.getByRole('button', {name: '+ Add meal'});
  const dialog = page.getByRole('dialog');
  const originalLength = await page.evaluate(() => history.length);
  for (const close of [
    () => page.goBack(),
    () => dialog.getByRole('button', {name: 'Close meal editor'}).click(),
    () => page.keyboard.press('Escape'),
  ]) {
    await add.click();
    assert.ok(await dialog.isVisible());
    assert.equal(await page.evaluate(() => history.length), originalLength + 1);
    assert.equal(await page.evaluate(() => history.state.weeklyDinnersEditor), true);
    await close();
    await dialog.waitFor({state: 'hidden'});
    await page.waitForFunction(() => !history.state?.weeklyDinnersEditor);
    assert.ok(await add.isVisible());
  }
  await page.goBack();
  assert.equal(await page.locator('body').innerText(), 'Previous page');
});

test('one Back closes the editor even with duplicate tagged entries and input focus changes', {timeout: 15_000}, async t => {
  const page = await openPhone(t, {viewport: {width: 320, height: 640}});
  await page.goto('data:text/html,Previous%20page');
  await page.goto(url);
  await page.getByRole('button', {name: 'Meal library'}).click();
  const add = page.getByRole('button', {name: '+ Add meal'});
  const dialog = page.getByRole('dialog');
  const length = () => page.evaluate(() => history.length);
  const originalLength = await length();

  await page.evaluate(() => history.pushState({weeklyDinnersEditor: true}, ''));
  await add.click();
  assert.equal(await length(), originalLength + 1, 'reuses the existing editor entry');
  await page.setViewportSize({width: 320, height: 320});
  await dialog.getByLabel('Quantity').focus();
  await dialog.getByLabel('Unit').focus();
  await page.setViewportSize({width: 320, height: 640});
  assert.equal(await length(), originalLength + 1, 'focus and viewport changes do not push history');
  await add.evaluate(button => button.click());
  assert.equal(await length(), originalLength + 1, 'reopening a visible editor is a no-op');

  await page.evaluate(() => history.pushState(history.state, ''));
  assert.equal(await length(), originalLength + 2);
  await page.goBack();
  await dialog.waitFor({state: 'hidden'});
  await page.waitForFunction(() => !history.state?.weeklyDinnersEditor);
  assert.ok(await add.isVisible());
  await page.goBack();
  assert.equal(await page.locator('body').innerText(), 'Previous page');
});

test('320px editor scrolls with a short viewport and saves pasted fractions; duplicate meals and dark mode render', {timeout: 30_000}, async t => {
  const page = await openPhone(t, {viewport: {width: 320, height: 640}, permissions: ['clipboard-read', 'clipboard-write']});
  await page.goto(url);
  const library = page.getByRole('button', {name: 'Meal library'});
  const add = page.getByRole('button', {name: '+ Add meal'});
  const dialog = page.getByRole('dialog');
  const fields = dialog.getByRole('group', {name: 'Ingredient 1'});
  const quantity = fields.getByLabel('Quantity');
  const unit = fields.getByLabel('Unit');
  const save = dialog.getByRole('button', {name: 'Save meal'});
  await library.click();
  await add.click();
  const editableControls = await dialog.locator('button:visible, input:visible, select:visible').all();
  for (const control of editableControls) {
    const box = await control.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, await control.evaluate(el => el.outerHTML));
  }
  await dialog.getByLabel('Meal name').fill('Soup');
  await fields.getByLabel('Name').fill('Stock');
  await page.setViewportSize({width: 320, height: 320});
  await unit.focus();
  await unit.fill('cup');
  await quantity.focus();
  await page.waitForFunction(() => {
    const body = document.querySelector('.editor-body');
    const port = body.getBoundingClientRect();
    return body.scrollTop > 0 && body.scrollHeight > body.clientHeight && port.bottom <= innerHeight &&
      ['quantity', 'unit'].every(name => {
        const input = body.querySelector(`[name=${name}]`).getBoundingClientRect();
        return input.top >= port.top && input.bottom <= port.bottom;
      });
  });
  await quantity.focus();
  await page.evaluate(() => navigator.clipboard.writeText('1/2'));
  await page.keyboard.press('Control+V');
  await page.waitForFunction(() => document.querySelector('[name=quantity]').value === '1/2');
  await screenshot(page, 'editor-320', false);
  await save.click();
  await page.waitForFunction(() => !history.state?.weeklyDinnersEditor);

  await page.setViewportSize(phone.viewport);
  await add.click();
  await dialog.getByLabel('Meal name').fill('Soup');
  await fields.getByLabel('Name').fill('Lentils');
  await unit.fill('cup');
  await quantity.fill('1/0');
  await save.click();
  assert.match(await quantity.evaluate(input => input.validationMessage), /number or fraction/i);
  assert.ok(await dialog.isVisible());
  await quantity.fill('1');
  await save.click();
  await page.waitForFunction(() => !history.state?.weeklyDinnersEditor);
  await page.getByRole('button', {name: 'This week', exact: true}).click();
  const monday = page.getByLabel('Monday', {exact: true});
  const tuesday = page.getByLabel('Tuesday', {exact: true});
  await monday.selectOption({label: 'Soup (Stock)'});
  await tuesday.selectOption({label: 'Soup (Lentils)'});
  assert.notEqual(await monday.inputValue(), await tuesday.inputValue());
  await screenshot(page, 'picker');

  const light = await page.locator('html').evaluate(el => getComputedStyle(el).backgroundColor);
  await page.emulateMedia({colorScheme: 'dark'});
  const dark = await page.locator('html').evaluate(el => getComputedStyle(el).backgroundColor);
  assert.notEqual(dark, light);
  assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).colorScheme), 'dark');
  assert.equal(await page.locator('meta[name=theme-color][media*="dark"]').getAttribute('content'), '#151c17');
  await screenshot(page, 'dark-week');
  await page.getByRole('button', {name: 'View grocery list'}).click();
  const stock = page.getByRole('checkbox', {name: 'Stock 0.5 cup', exact: true});
  assert.ok(await stock.isVisible());
  await stock.check();
  await screenshot(page, 'dark-groceries');
});

test('editing a meal name preserves the stored fraction behind the rounded quantity', {timeout: 15_000}, async t => {
  const page = await openPhone(t);
  await page.goto(url);
  const library = page.getByRole('button', {name: 'Meal library'});
  await library.click();
  await page.getByRole('button', {name: '+ Add meal'}).click();
  const dialog = page.getByRole('dialog');
  const mealName = dialog.getByLabel('Meal name');
  const quantity = dialog.getByLabel('Quantity');
  const save = dialog.getByRole('button', {name: 'Save meal'});
  await mealName.fill('Soup');
  await dialog.getByRole('group', {name: 'Ingredient 1'}).getByLabel('Name').fill('Stock');
  await quantity.fill('1/3');
  await dialog.getByLabel('Unit').fill('cup');
  await save.click();
  await page.waitForFunction(() => !history.state?.weeklyDinnersEditor);
  await page.reload();
  await library.click();
  await page.getByRole('button', {name: 'Edit Soup'}).click();
  assert.equal(await quantity.inputValue(), '0.33');
  await mealName.fill('Stock soup');
  await save.click();
  await page.waitForFunction(() => !history.state?.weeklyDinnersEditor);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('weekly-dinners-v1')).custom[0].ingredients[0].quantity);
  assert.equal(stored, 1 / 3);

  await page.getByRole('button', {name: 'This week', exact: true}).click();
  for (const day of ['Monday', 'Tuesday', 'Wednesday']) {
    await page.getByLabel(day, {exact: true}).selectOption({label: 'Stock soup'});
  }
  await page.getByRole('button', {name: 'View grocery list'}).click();
  assert.ok(await page.getByRole('checkbox', {name: 'Stock 1 cup', exact: true}).isVisible());
});

import { buildGroceries, categories, dinnerOptions, formatQuantity, groupIngredients, parseQuantity, starters } from './meals.js';

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const storageKey = 'weekly-dinners-v1';
const editorHistoryKey = 'weeklyDinnersEditor';
const $ = id => document.getElementById(id);

function emptyWeek() {
  return days.map(() => '');
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && saved.week.length === days.length) return saved;
  } catch {
    $('storage-warning').hidden = false;
  }
  return {week: emptyWeek(), custom: [], checked: {}};
}

let state = loadState();
const allMeals = () => [...starters, ...state.custom];
const groceryItems = () => buildGroceries(state.week, allMeals());
const editor = $('meal-editor');
const exactQuantities = new WeakMap();
let editingId;
let returningFromEditor = false;
let noticeTimer;

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    $('storage-warning').hidden = true;
  } catch {
    $('storage-warning').hidden = false;
  }
}

function tell(message) {
  $('notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').textContent = ''; }, 3000);
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function openView(id, focusHeading) {
  $('notice').textContent = '';
  for (const section of document.querySelectorAll('main > section')) section.hidden = section.id !== id;
  for (const button of document.querySelectorAll('.tabs button')) {
    if (button.dataset.view === id) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (focusHeading) {
    const heading = $(id).querySelector('h1');
    heading.tabIndex = -1;
    heading.focus({preventScroll: true});
  }
  window.scrollTo(0, 0);
}

function updatePlan() {
  const planned = state.week.filter(Boolean).length;
  $('plan-count').textContent = `${planned} of 7 dinners planned`;
  $('clear-week').disabled = planned === 0;
  document.querySelector('.week-action').disabled = planned === 0;
}

function renderWeek() {
  const options = dinnerOptions(allMeals());
  $('week-grid').replaceChildren(...days.map((day, i) => {
    const row = element('div', 'day');
    const label = element('label', 'day-label', day);
    const select = element('select', 'dinner-select');
    select.id = label.htmlFor = `dinner-${i}`;
    select.add(new Option('Choose dinner', ''));
    for (const [label, id] of options) select.add(new Option(label, id));
    select.value = state.week[i];
    row.classList.toggle('planned', Boolean(select.value));
    select.addEventListener('change', () => {
      state.week[i] = select.value;
      row.classList.toggle('planned', Boolean(select.value));
      updatePlan();
      updateGroceries();
    });
    row.append(label, select);
    return row;
  }));
  updatePlan();
}

function checked(item) {
  return state.checked[item.key] === item.checkValue;
}

function groceryProgress(items) {
  const count = items.filter(checked).length;
  $('shopping-progress').textContent = items.length
    ? `${count} of ${items.length} items checked` : 'From this week’s dinners.';
  $('grocery-count').textContent = items.length;
  $('grocery-count').hidden = !items.length;
}

function renderGroceries(items) {
  const list = $('grocery-list');
  $('share-list').disabled = items.length === 0;
  groceryProgress(items);
  list.replaceChildren();
  if (!items.length) {
    list.append(element('p', 'empty', 'No groceries yet. Choose a dinner in This week to start your list.'));
    return;
  }
  for (const category of categories) {
    const group = items.filter(item => item.category === category);
    if (!group.length) continue;
    const section = element('section', 'grocery-group');
    section.append(element('h2', 'list-heading', category));
    const rows = element('div', 'grocery-rows');
    for (const item of group) {
      const label = element('label', 'grocery-item');
      const box = element('input');
      box.type = 'checkbox';
      box.checked = checked(item);
      box.addEventListener('change', () => {
        if (box.checked) state.checked[item.key] = item.checkValue;
        else delete state.checked[item.key];
        save();
        groceryProgress(items);
      });
      label.append(box, element('span', 'item-name', item.name), element('span', 'amount', item.amount));
      rows.append(label);
    }
    section.append(rows);
    list.append(section);
  }
}

function updateGroceries() {
  const items = groceryItems();
  state.checked = Object.fromEntries(items.filter(checked).map(item => [item.key, item.checkValue]));
  save();
  renderGroceries(items);
}

function mealCard(meal, custom) {
  const card = element('article', 'meal-card');
  const info = element('div', 'meal-info');
  info.append(
    element('h3', '', meal.name),
    element('p', '', groupIngredients(meal.ingredients).map(item => item.name).join(' · ')),
  );
  card.append(info);
  if (custom) {
    const edit = element('button', 'quiet', 'Edit');
    edit.type = 'button';
    edit.setAttribute('aria-label', `Edit ${meal.name}`);
    edit.addEventListener('click', () => openEditor(meal));
    card.append(edit);
  }
  return card;
}

function renderLibrary() {
  $('starter-meals').replaceChildren(...starters.map(meal => mealCard(meal, false)));
  $('custom-meals').replaceChildren(...(state.custom.length
    ? state.custom.map(meal => mealCard(meal, true))
    : [element('p', 'empty', 'Save a favorite to see it here and in your week’s dinner picks.')]));
}

function field(text, control, className = '') {
  const wrapper = element('label', `field ${className}`);
  wrapper.append(document.createTextNode(text), control);
  return wrapper;
}

function ingredientInput(name, value, placeholder) {
  const input = element('input');
  input.name = name;
  input.required = true;
  input.value = value;
  input.placeholder = placeholder;
  return input;
}

function updateIngredientRows() {
  const rows = [...$('ingredient-fields').children];
  rows.forEach((row, index) => {
    const number = index + 1;
    row.querySelector('legend').textContent = `Ingredient ${number}`;
    const remove = row.querySelector('button');
    remove.disabled = rows.length === 1;
    remove.setAttribute('aria-label', `Remove ingredient ${number}`);
  });
}

function addIngredient(item = {}) {
  const row = element('fieldset', 'ingredient-row');
  const name = ingredientInput('ingredient', item.name ?? '', 'e.g. Mushrooms');
  const quantity = ingredientInput('quantity', item.quantity == null ? '' : formatQuantity(item.quantity), '1');
  const unit = ingredientInput('unit', item.unit ?? '', 'e.g. cup');
  const category = element('select');
  name.maxLength = 80;
  unit.maxLength = 24;
  quantity.inputMode = 'decimal';
  if (item.quantity != null) {
    exactQuantities.set(quantity, item.quantity);
    quantity.addEventListener('input', () => exactQuantities.delete(quantity), {once: true});
  }
  category.name = 'category';
  for (const option of categories) category.add(new Option(option, option));
  category.value = item.category ?? 'Other';

  const remove = element('button', 'quiet', 'Remove');
  remove.type = 'button';
  remove.addEventListener('click', () => {
    const next = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    updateIngredientRows();
    next.querySelector('input').focus();
  });
  row.append(element('legend'), field('Name', name, 'ingredient-name'),
    field('Quantity', quantity), field('Unit', unit), field('Aisle', category, 'ingredient-aisle'), remove);
  $('ingredient-fields').append(row);
  updateIngredientRows();
  return name;
}

function openEditor(meal) {
  if (editor.open || returningFromEditor) return;
  editingId = meal?.id;
  $('editor-title').textContent = meal ? 'Edit meal' : 'Add a meal';
  $('meal-name').value = meal?.name ?? '';
  $('meal-name').setCustomValidity('');
  $('delete-meal').hidden = !meal;
  $('ingredient-fields').replaceChildren();
  for (const item of meal?.ingredients ?? [{}]) addIngredient(item);
  if (!history.state?.[editorHistoryKey]) {
    history.pushState({...history.state, [editorHistoryKey]: true}, '');
  }
  editor.showModal();
  $('meal-name').focus();
}

function stepPastEditorEntry() {
  returningFromEditor = Boolean(history.state?.[editorHistoryKey]);
  if (returningFromEditor) history.back();
}

function keepEditorFieldVisible() {
  if (!editor.open) return;
  const viewport = window.visualViewport;
  if (viewport) editor.style.setProperty('--editor-viewport', `${viewport.height}px`);
  const field = document.activeElement?.closest('.field');
  if (editor.contains(field)) field.scrollIntoView({block: 'nearest', inline: 'nearest'});
}

function reportFieldError(input, message) {
  input.setCustomValidity(message);
  input.reportValidity();
  input.addEventListener('input', () => input.setCustomValidity(''), {once: true});
}

function saveMeal(event) {
  event.preventDefault();
  const nameInput = $('meal-name');
  const ingredientRows = [...$('ingredient-fields').children];
  const textInputs = [nameInput, ...$('ingredient-fields').querySelectorAll('input[type="text"], input:not([type])')];
  const blank = textInputs.find(input => !input.value.trim());
  if (blank) return reportFieldError(blank, 'Please enter a value.');
  const ingredients = [];
  for (const row of ingredientRows) {
    const quantityInput = row.querySelector('[name=quantity]');
    const quantity = exactQuantities.get(quantityInput) ?? parseQuantity(quantityInput.value);
    if (quantity === null) {
      return reportFieldError(quantityInput, 'Enter a number or fraction between 0.001 and 100,000.');
    }
    ingredients.push({
      name: row.querySelector('[name=ingredient]').value.trim(),
      quantity,
      unit: row.querySelector('[name=unit]').value.trim(),
      category: row.querySelector('[name=category]').value,
    });
  }
  const meal = {
    id: editingId ?? `custom-${crypto.randomUUID()}`,
    name: nameInput.value.trim(),
    ingredients,
  };

  if (editingId) state.custom = state.custom.map(old => old.id === editingId ? meal : old);
  else state.custom.push(meal);
  closeAfterMealChange(editingId ? 'Meal updated.' : 'Meal added.');
}

function closeAfterMealChange(message) {
  editor.close();
  renderLibrary();
  $('add-meal').focus();
  renderWeek();
  updateGroceries();
  tell(message);
}

function deleteMeal() {
  const meal = state.custom.find(item => item.id === editingId);
  if (!meal || !window.confirm(`Delete “${meal.name}”? It will also be removed from this week’s plan.`)) return;
  state.custom = state.custom.filter(item => item.id !== editingId);
  state.week = state.week.map(id => id === editingId ? '' : id);
  closeAfterMealChange('Meal deleted.');
}

async function shareList() {
  const items = groceryItems();
  const text = ['Weekly Dinners — Grocery list', ...categories.flatMap(category => {
    const group = items.filter(item => item.category === category);
    return group.length ? ['', category, ...group.map(item =>
      `${checked(item) ? '☑' : '☐'} ${item.name} — ${item.amount}`)] : [];
  })].join('\n');
  if (navigator.share) {
    try {
      await navigator.share({title: 'Grocery list', text});
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    tell('Grocery list copied.');
  } catch {
    tell('Couldn’t copy the list. Check your browser’s clipboard permissions.');
  }
}

document.querySelectorAll('button[data-view]').forEach(button => {
  button.addEventListener('click', () => openView(button.dataset.view, !button.closest('.tabs')));
});
$('clear-week').addEventListener('click', () => {
  if (!window.confirm('Clear all dinners and grocery checkmarks for this week?')) return;
  state.week = emptyWeek();
  state.checked = {};
  renderWeek();
  $('week-grid').querySelector('select').focus();
  updateGroceries();
  tell('Week cleared.');
});
$('share-list').addEventListener('click', shareList);
$('add-meal').addEventListener('click', () => openEditor());
$('close-editor').addEventListener('click', () => editor.close());
editor.addEventListener('close', () => {
  if (!editor.open && !returningFromEditor) stepPastEditorEntry();
});
window.addEventListener('popstate', () => {
  if (editor.open) {
    editor.close();
    stepPastEditorEntry();
  } else if (returningFromEditor) {
    stepPastEditorEntry();
  }
});
editor.addEventListener('focusin', keepEditorFieldVisible);
window.visualViewport?.addEventListener('resize', keepEditorFieldVisible);
$('add-ingredient').addEventListener('click', () => addIngredient().focus());
$('meal-form').addEventListener('submit', saveMeal);
$('delete-meal').addEventListener('click', deleteMeal);

function renderPlanner() {
  renderWeek();
  renderGroceries(groceryItems());
  renderLibrary();
}

window.addEventListener('storage', event => {
  if (event.storageArea !== localStorage || (event.key !== storageKey && event.key !== null)) return;
  state = loadState();
  renderPlanner();
});

renderPlanner();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

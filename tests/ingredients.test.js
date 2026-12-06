import assert from 'node:assert/strict';
import test from 'node:test';
import { buildGroceries, dinnerOptions, formatQuantity, groupIngredients, parseQuantity, starters } from '../site/meals.js';

function ingredient(name, quantity, unit) {
  return {name, quantity, unit, category: 'Pantry'};
}

test('ingredient names ignore case and whitespace while incompatible units remain distinct', () => {
  const meals = [
    {id: 'soup', ingredients: [ingredient('  Black   beans ', 1, 'can')]},
    {id: 'dip', ingredients: [ingredient('black BEANS', 0.5, ' CANS '), ingredient('black beans', 1, 'cup')]},
  ];
  const result = buildGroceries(['soup', 'dip', 'soup'], meals);
  assert.deepEqual(result.map(({name, amount}) => [name, amount]), [['Black beans', '2.5 can + 1 cup']]);
});

test('compatible units combine before display rounding and do not mix different measurements', () => {
  const result = groupIngredients([
    ingredient('Broth', 1, 'cup'), ingredient('Broth', 8, 'tablespoons'), ingredient('Broth', 24, 'tsp'),
    ingredient('Tomatoes', 1, 'lb'), ingredient('Tomatoes', 8, 'oz'),
    ingredient('Flour', 1, 'kg'), ingredient('Flour', 250, 'g'), ingredient('Flour', 2, 'cup'),
    ingredient('Milk', 0.5, 'l'), ingredient('Milk', 250, 'ML'),
    ingredient('Oil', 0.001, 'cup'), ingredient('Oil', 0.001, 'tsp'),
  ]);
  assert.deepEqual(result.map(({amount}) => amount), ['2 cup', '1.5 lb', '1.25 kg + 2 cup', '0.75 L', '0.05 tsp']);
});

test('the grocery checkmark identity is unchanged by equivalent units or component order', () => {
  const [original] = groupIngredients([ingredient('Flour', 1, 'kg'), ingredient('Flour', 1, 'cup')]);
  const [equivalent] = groupIngredients([ingredient('flour', 16, 'tbsp'), ingredient('flour', 1000, 'g')]);
  const [changed] = groupIngredients([ingredient('Flour', 2, 'cup'), ingredient('Flour', 1, 'kg')]);
  assert.equal(equivalent.key, original.key);
  assert.equal(equivalent.checkValue, original.checkValue);
  assert.notEqual(changed.checkValue, original.checkValue);
});

test('starter meals use a consistent unit for each ingredient', () => {
  const ingredients = new Map();
  for (const meal of starters) {
    for (const {name, unit} of meal.ingredients) {
      if (ingredients.has(name)) assert.equal(unit, ingredients.get(name), name);
      else ingredients.set(name, unit);
    }
  }
});

test('quantity parsing accepts decimal and fraction notation without accepting malformed amounts', () => {
  for (const [input, expected] of [
    ['1/2', 0.5], [' 1  1 / 2 ', 1.5], ['½', 0.5], ['1½', 1.5],
    ['⅓', 1 / 3], ['¾', 0.75], ['0,5', 0.5], ['.5', 0.5], ['100000', 100000],
    ['1/0', null], ['1//2', null], ['1/2 cup', null], ['0', null], ['-½', null], ['100001', null],
  ]) assert.equal(parseQuantity(input), expected, input);
});

test('quantity parsing distinguishes thousands separators from decimal commas', () => {
  for (const [input, expected] of [
    ['1,000', 1000], ['12,500', 12500], ['1,000.5', 1000.5], ['100,000', 100000],
    ['0,5', 0.5], ['0,125', 0.125], ['12,50', 12.5], ['1,00,0', null], ['100,001', null],
  ]) assert.equal(parseQuantity(input), expected, input);
});

test('fractions keep full precision before display and checkout signatures remain distinct', () => {
  const recipe = {id: 'soup', ingredients: [ingredient('Stock', parseQuantity('1/3'), 'cup')]};
  const [total] = buildGroceries(['soup', 'soup', 'soup'], [recipe]);
  const [slightlyLess] = groupIngredients([ingredient('Stock', 0.999, 'cup')]);
  assert.equal(recipe.ingredients[0].quantity, 1 / 3);
  assert.equal(total.amount, '1 cup');
  assert.equal(total.checkValue, JSON.stringify([['us-volume', 48000]]));
  assert.notEqual(total.checkValue, slightlyLess.checkValue);
  assert.equal(formatQuantity(1.33333333), '1.33');
  assert.equal(formatQuantity(0.001), '0.001');
});

test('dinner choices distinguish matching names without changing meal IDs', () => {
  const meals = [
    {id: 'a', name: 'Soup', ingredients: [ingredient('Stock', 1, 'cup')]},
    {id: 'b', name: 'Soup', ingredients: [ingredient('Lentils', 1, 'cup')]},
    {id: 'c', name: 'Soup', ingredients: [ingredient('stock', 2, 'cup')]},
    {id: 'd', name: 'Salad', ingredients: [ingredient('Lettuce', 1, 'head')]},
  ];
  assert.deepEqual(dinnerOptions(meals), [
    ['Soup (Stock)', 'a'], ['Soup (Lentils)', 'b'], ['Soup (Stock) (2)', 'c'], ['Salad', 'd'],
  ]);
});

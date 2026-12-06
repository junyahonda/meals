export const categories = ['Produce', 'Meat & seafood', 'Dairy & eggs', 'Bakery', 'Pantry', 'Frozen', 'Other'];

const [produce, meat, dairy, bakery, pantry, frozen] = categories;

export const starters = [
  ['lemon-chicken', 'Lemon chicken & potatoes', [
    ['Chicken thighs', 4, 'pieces', meat], ['Baby potatoes', 1, 'lb', produce],
    ['Lemons', 1, 'whole', produce], ['Green beans', 8, 'oz', produce],
  ]],
  ['black-bean-tacos', 'Black bean tacos', [
    ['Black beans', 1, 'can', pantry], ['Tortillas', 6, 'pieces', bakery],
    ['Avocados', 1, 'whole', produce], ['Limes', 1, 'whole', produce],
    ['Cheddar', 4, 'oz', dairy],
  ]],
  ['tomato-pasta', 'Tomato basil pasta', [
    ['Pasta', 8, 'oz', pantry], ['Crushed tomatoes', 1, 'can', pantry],
    ['Basil', 1, 'bunch', produce], ['Parmesan', 2, 'oz', dairy],
  ]],
  ['salmon-rice', 'Salmon & rice bowls', [
    ['Salmon fillets', 2, 'pieces', meat], ['Rice', 1, 'cup', pantry],
    ['Cucumbers', 1, 'whole', produce], ['Avocados', 1, 'whole', produce],
    ['Soy sauce', 2, 'tbsp', pantry],
  ]],
  ['chickpea-curry', 'Chickpea coconut curry', [
    ['Chickpeas', 1, 'can', pantry], ['Coconut milk', 1, 'can', pantry],
    ['Spinach', 5, 'oz', produce], ['Rice', 1, 'cup', pantry],
    ['Curry powder', 1, 'tbsp', pantry],
  ]],
  ['veg-fried-rice', 'Vegetable fried rice', [
    ['Rice', 1, 'cup', pantry], ['Eggs', 2, 'whole', dairy],
    ['Frozen mixed vegetables', 8, 'oz', frozen], ['Soy sauce', 2, 'tbsp', pantry],
  ]],
  ['chicken-wraps', 'Chicken Caesar wraps', [
    ['Chicken breast', 1, 'lb', meat], ['Romaine lettuce', 1, 'head', produce],
    ['Tortillas', 4, 'pieces', bakery], ['Parmesan', 2, 'oz', dairy],
    ['Caesar dressing', 0.25, 'cup', pantry],
  ]],
  ['broccoli-tofu', 'Broccoli & tofu stir-fry', [
    ['Firm tofu', 14, 'oz', produce], ['Broccoli', 1, 'head', produce],
    ['Rice', 1, 'cup', pantry], ['Soy sauce', 2, 'tbsp', pantry],
  ]],
  ['pesto-pasta', 'Pesto pasta & peas', [
    ['Pasta', 8, 'oz', pantry], ['Pesto', 0.25, 'cup', pantry],
    ['Frozen peas', 1, 'cup', frozen], ['Parmesan', 2, 'oz', dairy],
  ]],
  ['grilled-cheese', 'Grilled cheese & tomato soup', [
    ['Sourdough bread', 4, 'slices', bakery], ['Cheddar', 4, 'oz', dairy],
    ['Butter', 2, 'tbsp', dairy], ['Tomato soup', 1, 'can', pantry],
  ]],
  ['veggie-quesadillas', 'Pepper & bean quesadillas', [
    ['Tortillas', 4, 'pieces', bakery], ['Black beans', 1, 'can', pantry],
    ['Bell peppers', 2, 'whole', produce], ['Cheddar', 6, 'oz', dairy],
  ]],
  ['sheet-pan-sausage', 'Sheet-pan sausage & vegetables', [
    ['Italian sausage', 1, 'lb', meat], ['Baby potatoes', 1, 'lb', produce],
    ['Bell peppers', 2, 'whole', produce], ['Red onions', 1, 'whole', produce],
  ]],
].map(([id, name, items]) => ({
  id, name, ingredients: items.map(([name, quantity, unit, category]) => ({name, quantity, unit, category})),
}));

const units = new Map();
for (const [group, label, factor, aliases] of [
  ['us-volume', 'tsp', 1, ['teaspoon', 'teaspoons']],
  ['us-volume', 'tbsp', 3, ['tablespoon', 'tablespoons']],
  ['us-volume', 'cup', 48, ['cups']],
  ['us-weight', 'oz', 1, ['ounce', 'ounces']],
  ['us-weight', 'lb', 16, ['lbs', 'pound', 'pounds']],
  ['metric-weight', 'g', 1, ['gram', 'grams']],
  ['metric-weight', 'kg', 1000, ['kilogram', 'kilograms']],
  ['metric-volume', 'mL', 1, ['milliliter', 'milliliters']],
  ['metric-volume', 'L', 1000, ['liter', 'liters']],
  ['unit:can', 'can', 1, ['cans']],
]) {
  const unit = {group, label, factor};
  for (const alias of [label.toLowerCase(), ...aliases]) units.set(alias, unit);
}

function collapseWhitespace(value) {
  return value.trim().replace(/\s+/g, ' ');
}

export function parseQuantity(value) {
  const text = value.replace(/[¼-¾⅐-⅞]/g, fraction => ` ${fraction.normalize('NFKC')}`)
    .replace(/⁄/g, '/').trim();
  const fraction = text.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  const decimal = /^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i;
  const grouped = /^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d*)?(?:e[+-]?\d+)?$/i;
  const number = grouped.test(text) ? text.replaceAll(',', '') : text.replace(',', '.');
  const quantity = fraction
    ? Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3])
    : decimal.test(number) ? Number(number) : NaN;
  return quantity >= 0.001 && quantity <= 100000 ? quantity : null;
}

export function formatQuantity(quantity) {
  return Number(quantity.toFixed(quantity < 0.01 ? 3 : 2)).toString();
}

function displayUnit(baseQuantity, units) {
  const ordered = [...units].sort((a, b) => b.factor - a.factor);
  return ordered.find(unit => {
    const thousandths = baseQuantity * 1000 / unit.factor;
    return Math.abs(thousandths - Math.round(thousandths)) <= Number.EPSILON * Math.max(1, thousandths) * 4;
  }) ?? ordered.at(-1);
}

export function groupIngredients(items) {
  const ingredients = new Map();
  for (const item of items) {
    const name = collapseWhitespace(item.name);
    const key = JSON.stringify(name.toLowerCase());
    if (!ingredients.has(key)) {
      ingredients.set(key, {key, name: name.charAt(0).toUpperCase() + name.slice(1), category: item.category, totals: new Map()});
    }
    const {totals} = ingredients.get(key);
    const unitName = collapseWhitespace(item.unit).toLowerCase();
    const unit = units.get(unitName) ?? {group: `unit:${unitName}`, label: unitName, factor: 1};
    if (!totals.has(unit.group)) totals.set(unit.group, {baseQuantity: 0, units: new Set()});
    const total = totals.get(unit.group);
    total.baseQuantity += item.quantity * unit.factor;
    total.units.add(unit);
  }
  return [...ingredients.values()].map(({totals, ...item}) => ({
    ...item,
    amount: [...totals.values()].map(({baseQuantity, units}) => {
      const unit = displayUnit(baseQuantity, units);
      return `${formatQuantity(baseQuantity / unit.factor)} ${unit.label}`;
    }).join(' + '),
    checkValue: JSON.stringify([...totals.keys()].sort().map(key =>
      [key, Number((totals.get(key).baseQuantity * 1000).toPrecision(15))])),
  }));
}

export function buildGroceries(week, meals) {
  const items = week.flatMap(id => meals.find(meal => meal.id === id)?.ingredients ?? []);
  return groupIngredients(items).sort((a, b) =>
    categories.indexOf(a.category) - categories.indexOf(b.category) || a.name.localeCompare(b.name));
}

export function dinnerOptions(meals) {
  const normalize = name => collapseWhitespace(name).toLowerCase();
  const counts = new Map();
  for (const {name} of meals) {
    const key = normalize(name);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const used = new Set(counts.keys());
  return meals.map(meal => {
    if (counts.get(normalize(meal.name)) === 1) return [meal.name, meal.id];
    const hint = groupIngredients(meal.ingredients).slice(0, 2).map(item => item.name).join(', ');
    const base = hint ? `${meal.name} (${hint})` : meal.name;
    let label = base;
    for (let n = 2; used.has(normalize(label)); n++) label = `${base} (${n})`;
    used.add(normalize(label));
    return [label, meal.id];
  });
}

const { randomUUID } = require('node:crypto');

function check(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { statusCode: 400 });
}

function field(value, label, max) {
  check(typeof value === 'string' && value.trim() && value.length <= max,
    label + ' is required and must be at most ' + max + ' characters.');
  return value;
}

function validateContent(content) {
  check(Array.isArray(content?.categories), 'Expected a list of categories.');
  const ids = new Set();
  const names = new Set();

  function identifier(id = randomUUID()) {
    check(typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id) && !ids.has(id),
      'Each category and resource must have a unique ID.');
    ids.add(id);
    return id;
  }

  const categories = content.categories.map(category => {
    check(Array.isArray(category?.resources), 'Each category needs a resource list.');
    const id = identifier(category.id);
    const name = field(category.name, 'Category name', 100).trim();
    check(!names.has(name.toLowerCase()), 'A category with that name already exists.');
    names.add(name.toLowerCase());
    const resources = category.resources.map(item => {
      const title = field(item?.title, 'Title', 200);
      const description = field(item.description, 'Description', 2000);
      const link = field(item.link, 'Link', 2048).trim();
      check(/^https?:\/\/[^\s]+$/i.test(link) && URL.canParse(link),
        'Enter a valid HTTP or HTTPS URL.');
      return { id: identifier(item.id), title, description, link };
    });
    return { id, name, resources };
  });
  return { categories };
}

function resourceChanges(before, after) {
  function index(content) {
    const items = new Map();
    for (const category of content.categories) {
      category.resources.forEach((item, position) => {
        items.set(item.id, { ...item, category: category.id, position });
      });
    }
    return items;
  }
  const oldItems = index(before);
  const newItems = index(after);
  const removed = [...oldItems.values()].filter(item => !newItems.has(item.id))
    .map(({ id, title }) => ({ id, title }));
  const removedCategories = before.categories.filter(old =>
    !after.categories.some(current => current.id === old.id));
  const added = [...newItems.keys()].filter(id => !oldItems.has(id)).length;
  const updated = [...newItems.values()].filter(item => {
    const old = oldItems.get(item.id);
    return old && ['title', 'description', 'link', 'category', 'position'].some(key => old[key] !== item[key]);
  }).length;
  const changedCategories = after.categories.filter(category =>
    !before.categories.some(old => old.id === category.id && old.name === category.name)
  ).map(category => category.name);
  return { added, updated, removed, removedCategories, changedCategories };
}

function confirmChanges(before, after, request, publishing) {
  const { removed, removedCategories } = resourceChanges(before, after);
  if (!publishing) {
    check(!removedCategories.some(category => category.resources.length),
      'Move or remove the resources before deleting this category.');
  }
  const required = [...removed, ...removedCategories].map(item => item.id);
  const confirmed = request.confirmedIds ?? [];
  check(Array.isArray(confirmed) && required.length === confirmed.length &&
    required.every(id => confirmed.includes(id)), 'Confirm all removals before continuing.');
}

module.exports = { validateContent, resourceChanges, confirmChanges };

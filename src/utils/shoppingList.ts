import type { AggregatedShoppingItem } from './aggregator';

export interface CustomShoppingItem {
  id: string;
  name: string;
  category: string;
  amount: string;
  unit: string;
}

export type ShoppingGroups = Map<string, CustomShoppingItem[]>;

const normalize = (text: string) => text.trim().toLowerCase();

export function readCustomShoppingItems(storage: Pick<Storage, 'getItem'>): CustomShoppingItem[] {
  try {
    const items: unknown = JSON.parse(storage.getItem('dinerforged_custom_shopping') ?? '[]');
    if (!Array.isArray(items)) return [];
    const ids = new Set<string>();
    return items.filter((item): item is CustomShoppingItem => {
      if (!item || typeof item.id !== 'string' || !item.id.startsWith('custom-') || ids.has(item.id)) return false;
      if (!['name', 'category', 'amount', 'unit'].every((field) => typeof item[field] === 'string') || !item.name.trim()) return false;
      ids.add(item.id);
      return true;
    });
  } catch {
    return [];
  }
}

export function combineShoppingItems(
  planned: Record<string, AggregatedShoppingItem[]>,
  custom: CustomShoppingItem[],
): ShoppingGroups {
  const groups: ShoppingGroups = new Map();
  for (const [category, items] of Object.entries(planned)) {
    if (!items.length) continue;
    groups.set(category, items.map((item) => {
      const amount = String(item.amount);
      // Skip ordinal identity. A different required quantity is a new shopping task.
      const id = 'planned-v2:' + JSON.stringify([normalize(item.name), normalize(item.unit), amount]);
      return { name: item.name, amount, unit: item.unit, category, id };
    }));
  }
  for (const item of custom) {
    const items = groups.get(item.category);
    if (items) items.push(item);
    else groups.set(item.category, [item]);
  }
  return groups;
}

export function deleteCustomShoppingItem(items: CustomShoppingItem[], id: string) {
  return items.filter((item) => item.id !== id);
}

export function shoppingListText(groups: ShoppingGroups, checked: Record<string, boolean>) {
  const sections = ['🛒 Dinerforged Shopping List'];
  for (const [category, items] of groups) {
    sections.push([
      '--- ' + category.toUpperCase() + ' ---',
      ...items.map((item) => (checked[item.id] ? '[x] ' : '[ ] ') + item.name + ': ' + [item.amount, item.unit].filter(Boolean).join(' ')),
    ].join('\n'));
  }
  return sections.join('\n\n') + '\n';
}

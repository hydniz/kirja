/** Something to be read by a person without Kirja: a shopping list or the plan of a week. */
export interface ListToSend {
  title: string;
  /** Printed with boxes to tick. */
  isChecklist: boolean;
  groups: { name: string; items: ItemToSend[] }[];
}

export interface ItemToSend {
  /** What kind of thing it is, such as the meal of a dish. */
  label?: string;
  text: string;
  amount: string;
}

const line = ({ label, text, amount }: ItemToSend) =>
  label
    ? `- ${label}: ${[text, amount].filter(Boolean).join(', ')}`
    : `- ${[amount, text].filter(Boolean).join(' ')}`;

/** Plain text that any messenger shows well. */
export const listText = ({ title, groups }: ListToSend): string =>
  [
    title,
    ...groups
      .filter(({ items }) => items.length > 0)
      .map(({ name, items }) => [name, ...items.map(line)].join('\n')),
  ].join('\n\n');

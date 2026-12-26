/** The part of a shopping list that is still to buy, ready to be read by someone else. */
export interface ListToSend {
  title: string;
  groups: { name: string; items: { text: string; amount: string }[] }[];
}

/** Plain text that any messenger shows well. */
export const listText = ({ title, groups }: ListToSend): string =>
  [
    title,
    ...groups.map(({ name, items }) =>
      [
        name,
        ...items.map(({ text, amount }) => `- ${[amount, text].filter(Boolean).join(' ')}`),
      ].join('\n'),
    ),
  ].join('\n\n');

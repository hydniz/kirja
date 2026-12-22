import type { OvenMode, Source } from '@kirja/contracts';
import type { RecipeContent } from '@kirja/core';
import type { AmountOptions } from './IngredientList';

export interface PrintProps {
  content: RecipeContent;
  source: Source;
  /** Such as "8 Portionen", for the amounts as shown. */
  servings: string;
  options: AmountOptions;
  ovenMode: OvenMode;
}

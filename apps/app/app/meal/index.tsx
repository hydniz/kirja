import { useLocalSearchParams } from 'expo-router';
import { MealForm } from '@/features/meal/MealForm';
import { MealTimeline } from '@/features/meal/MealTimeline';
import { useMeal } from '@/features/meal/use-meal';

type Params = {
  /** Ids of recipes to add, with commas in between. */
  recipes?: string;
  variant?: string;
  servings?: string;
  date?: string;
  edit?: string;
};

export default function MealScreen() {
  const { recipes = '', variant, servings, date, edit } = useLocalSearchParams<Params>();
  const meal = useMeal();
  if (meal && !recipes && !date && !edit) return <MealTimeline key={meal.id} meal={meal} />;
  return (
    <MealForm
      key={`${recipes}/${date ?? ''}`}
      meal={meal}
      request={{
        recipeIds: recipes.split(',').filter(Boolean),
        variantId: variant ?? null,
        servings: Number(servings) || null,
        date: date ?? null,
      }}
    />
  );
}

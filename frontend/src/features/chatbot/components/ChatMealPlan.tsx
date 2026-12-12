import { useId, useState } from "react";
import {
  CalendarDays,
  ChevronRight,
  CookingPot,
  Minus,
  Plus,
} from "lucide-react";
import { Button, FoodMark, Nutrition } from "../../../components/common/ui";
import { RevealSequence } from "./ProgressiveResponse";
import { MEALS } from "../../../data/seed";
import type {
  Food,
  GeneratedMealDay,
  MealResult,
  MealType,
  Plan,
  PlanItem,
} from "../../../types";
import {
  carbohydrateLabel,
  dateLabel,
  number,
  sumNutrition,
} from "../../../utils";

function mealGroups(plan: Plan, foods: Food[]) {
  const catalog = new Map(foods.map((food) => [food.id, food]));
  return (Object.keys(MEALS) as MealType[]).flatMap((meal) => {
    const dishes = plan.items
      .filter((item) => item.meal === meal)
      .map((item) => {
        const food = catalog.get(item.dishId);
        return {
          item,
          food,
          name: food?.name || item.name || "Món trong thực đơn",
          energy: item.nutrition
            ? item.nutrition.energyKcal
            : food
              ? sumNutrition([item], [food]).energyKcal
              : null,
        };
      });
    if (!dishes.length) return [];
    const mainDishes = dishes.filter(
      ({ food }) =>
        food?.role === "MAIN_STARCH" || food?.role === "PROTEIN_DISH",
    );
    const featured = (mainDishes.length ? mainDishes : dishes).reduce(
      (first, dish) =>
        (dish.energy ?? -1) > (first.energy ?? -1) ? dish : first,
    );
    return [
      { meal, featured, others: dishes.filter((dish) => dish !== featured) },
    ];
  });
}

function planTotals(plan: Plan, foods: Food[]) {
  return plan.items.length &&
    plan.items.every(
      (item) => item.nutrition || foods.some((food) => food.id === item.dishId),
    )
    ? sumNutrition(plan.items, foods)
    : null;
}

export function mealPlanIntroduction(
  days: GeneratedMealDay[],
  plans: Plan[],
  foods: Food[],
  existing: boolean,
) {
  const first = days.find((day) => day.planId);
  const plan = plans.find((entry) => entry.id === first?.planId);
  if (!plan) return undefined;
  const date = dateLabel(plan.date, { day: "numeric", month: "long" });
  const savedDays = days.filter((day) => day.planId).length;
  const opening = existing
    ? days.length === 1
      ? `Bạn đã có thực đơn cho ngày ${date}.`
      : `Mình tìm thấy thực đơn đã lưu cho ${savedDays} ngày trong khoảng bạn hỏi.`
    : days.length === 1
      ? `Mình đã lên thực đơn cho ngày ${date}.`
      : `Mình đã lên thực đơn cho ${savedDays}/${days.length} ngày.`;
  const highlights = mealGroups(plan, foods)
    .slice(0, 2)
    .map(
      ({ meal, featured }) =>
        `${featured.name} cho ${MEALS[meal].name.toLocaleLowerCase("vi")}`,
    );
  const examples = new Intl.ListFormat("vi").format(highlights);
  const example = examples
    ? `${days.length > 1 ? `Ngày ${date} có` : "Trong ngày có"} ${examples.length > 68 ? highlights[0] : examples}.`
    : "";
  const energy = planTotals(plan, foods)?.energyKcal;
  const total =
    energy == null ? "" : `Tổng cả ngày khoảng ${number(energy)} kcal.`;
  return [opening, example, total].filter(Boolean).join(" ");
}

function DishPreview({
  dish,
  onFood,
  portionLabel,
}: {
  dish: ReturnType<typeof mealGroups>[number]["featured"];
  onFood: (food: Food, item: PlanItem) => void;
  portionLabel?: string;
}) {
  const { food, item, name, energy } = dish;
  const content = (
    <>
      {food ? (
        <FoodMark food={food} small />
      ) : (
        <span className="food-mark small" aria-hidden="true">
          <CookingPot size={17} />
        </span>
      )}
      <span className="chat-dish-info">
        <strong>{name}</strong>
        <small>
          {portionLabel ?? `${number(item.servingMultiplier, 2)} suất`}
          {energy != null && ` · ${number(energy)} kcal`}
        </small>
      </span>
    </>
  );
  return food ? (
    <button
      type="button"
      className="chat-dish-preview"
      aria-label={`Xem chi tiết ${name}`}
      aria-haspopup="dialog"
      onClick={() => onFood(food, item)}
    >
      {content}
      <ChevronRight size={15} aria-hidden="true" />
    </button>
  ) : (
    <div className="chat-dish-preview">{content}</div>
  );
}

export function ChatMealDishes({
  result,
  foods,
  onFood,
}: {
  result: MealResult;
  foods: Food[];
  onFood: (food: Food, item: PlanItem) => void;
}) {
  const id = useId();
  const selected = new Set(result.selectedItemIds);
  const catalog = new Map(foods.map((food) => [food.id, food]));
  const groups = (Object.keys(MEALS) as MealType[]).flatMap((meal) => {
    const items = result.plan?.items.filter(
      (item) => item.mealType === meal.toUpperCase() && selected.has(item.id),
    );
    return items?.length ? [{ meal, items }] : [];
  });
  if (!groups.length) return null;
  return (
    <section className="chat-meal-plan chat-meal-dishes" aria-labelledby={id}>
      <header className="chat-meal-plan-heading">
        <CookingPot size={17} aria-hidden="true" />
        <h3 id={id}>
          {groups.length === 1
            ? MEALS[groups[0].meal].name
            : "Các món trong thực đơn"}
        </h3>
      </header>
      <RevealSequence>
        {groups.map(({ meal, items }) => (
          <section className="chat-meal-dish-group" key={meal}>
            {groups.length > 1 && <h4>{MEALS[meal].name}</h4>}
            <ul className="chat-dish-results">
              <RevealSequence>
                {items.map((snapshot) => {
                  const {
                    id,
                    recipeId,
                    name,
                    amount,
                    unit,
                    nutrients,
                    carbohydrateDefinition,
                  } = snapshot;
                  const portionLabel =
                    unit === "serving"
                      ? undefined
                      : `${number(amount, 2)} ${unit}`;
                  const item: PlanItem = {
                    id,
                    dishId: recipeId,
                    name,
                    meal,
                    locked: false,
                    servingMultiplier: unit === "serving" ? amount : 1,
                    householdUnitDisplay: portionLabel,
                    carbohydrateDefinition,
                    nutrition: {
                      ...nutrients,
                      netCarbG: nutrients.carbohydrateG,
                    },
                  };
                  return (
                    <li key={id}>
                      <DishPreview
                        onFood={onFood}
                        portionLabel={portionLabel}
                        dish={{
                          item,
                          food: catalog.get(recipeId),
                          name,
                          energy: nutrients.energyKcal,
                        }}
                      />
                    </li>
                  );
                })}
              </RevealSequence>
            </ul>
          </section>
        ))}
      </RevealSequence>
    </section>
  );
}

export function ChatMealPlan({
  days,
  plans,
  foods,
  activePlanId,
  busy,
  onSelect,
  onFood,
}: {
  days: GeneratedMealDay[];
  plans: Plan[];
  foods: Food[];
  activePlanId?: string;
  busy: boolean;
  onSelect: (id: string) => void;
  onFood: (food: Food, item: PlanItem) => void;
}) {
  const id = useId();
  const [openedDate, setOpenedDate] = useState<string>();
  const [expanded, setExpanded] = useState<MealType[]>([]);
  const day =
    days.find((entry) => entry.date === openedDate) ??
    days.find((entry) => entry.planId) ??
    days[0];
  if (!day) return null;
  const plan = plans.find((entry) => entry.id === day.planId);
  const totals = plan ? planTotals(plan, foods) : null;
  const carbBasis =
    plan?.items.map(
      (item) =>
        item.carbohydrateDefinition ??
        foods.find((food) => food.id === item.dishId)?.carbohydrateDefinition,
    ) ?? [];
  return (
    <section className="chat-meal-plan" aria-labelledby={id}>
      <header className="chat-meal-plan-heading">
        <CalendarDays size={16} aria-hidden="true" />
        <h3 id={id}>Thực đơn {dateLabel(day.date)}</h3>
      </header>
      {days.length > 1 && (
        <div
          className="chat-meal-days"
          role="group"
          aria-label="Ngày trong thực đơn"
        >
          {days.map((entry) => (
            <Button
              key={entry.date}
              variant="secondary"
              aria-pressed={entry.date === day.date}
              disabled={busy}
              onClick={() => {
                setOpenedDate(entry.date);
                setExpanded([]);
                if (entry.planId) onSelect(entry.planId);
              }}
            >
              {dateLabel(entry.date, {
                weekday: "short",
                day: "numeric",
                month: "numeric",
              })}
            </Button>
          ))}
        </div>
      )}
      {day.planId && !plan && <p>Chưa tải được chi tiết thực đơn này.</p>}
      {!day.planId && <p>Chưa có phương án cho ngày này.</p>}
      {plan && (
        <>
          <RevealSequence>
            {mealGroups(plan, foods).map(({ meal, featured, others }) => {
              const label = MEALS[meal].name;
              const open = expanded.includes(meal);
              const listId = `${id}-${meal}`;
              return (
                <section className="chat-meal-group" key={meal}>
                  <div className="chat-meal-group-heading">
                    <h4>{label}</h4>
                    {!!others.length && (
                      <button
                        type="button"
                        className="chat-more-dishes"
                        aria-expanded={open}
                        aria-controls={listId}
                        aria-label={
                          open
                            ? `Thu gọn ${label.toLocaleLowerCase("vi")}`
                            : `Xem thêm ${others.length} món ${label.toLocaleLowerCase("vi")}`
                        }
                        onClick={() =>
                          setExpanded((current) =>
                            current.includes(meal)
                              ? current.filter((entry) => entry !== meal)
                              : [...current, meal],
                          )
                        }
                      >
                        {open ? (
                          <Minus size={13} aria-hidden="true" />
                        ) : (
                          <Plus size={13} aria-hidden="true" />
                        )}
                        {open ? "Thu gọn" : `${others.length} món`}
                      </button>
                    )}
                  </div>
                  <DishPreview dish={featured} onFood={onFood} />
                  {!!others.length && (
                    <ul
                      id={listId}
                      className="chat-extra-dishes"
                      hidden={!open}
                    >
                      {open &&
                        others.map((dish) => (
                          <li key={dish.item.id}>
                            <DishPreview dish={dish} onFood={onFood} />
                          </li>
                        ))}
                    </ul>
                  )}
                </section>
              );
            })}
            {totals && (
              <details className="chat-meal-nutrition">
                <summary>Xem tổng dinh dưỡng</summary>
                <Nutrition
                  value={totals}
                  carbLabel={carbohydrateLabel(carbBasis)}
                />
              </details>
            )}
            {plan.id !== activePlanId && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => onSelect(plan.id)}
              >
                Hỏi về thực đơn ngày này
              </Button>
            )}
          </RevealSequence>
        </>
      )}
    </section>
  );
}

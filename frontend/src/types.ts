import type { IngredientGroup } from "./data/ingredientGroups";

export type Nutrients = {
  energyKcal: number;
  netCarbG: number;
  proteinG: number;
  fatG: number;
  fiberG: number;
  sodiumMg: number;
};
export type CatalogMeal = "breakfast" | "lunch" | "dinner" | "snack";
// Older plans may still use the catalog's generic snack slot.
export type MealType = CatalogMeal | "morning_snack" | "afternoon_snack" | "evening_snack";
export type CatalogNutrients = { [K in keyof Nutrients]: number | null };
export type Ingredient = {
  ingredientGroup?: IngredientGroup;
  id: string;
  name: string;
  grams: number | null;
  recipeWeightG?: number | null;
  mainIngredient?: boolean;
  sourceAmountText?: string | null;
};
export type CookingIngredientLine = { name: string; amount: string };
export type CookingIngredients = {
  basis: "image" | "suggested" | "team";
  portionDivisor?: number | null;
  items?: CookingIngredientLine[] | null;
  additional?: CookingIngredientLine[] | null;
};
export type Food = {
  glycemicReview?: {
    status: "ESTIMATE" | "GI_ONLY" | "NOT_APPLICABLE" | "INSUFFICIENT";
    gi: number | null;
    gl: number | null;
    availableCarbG: number | null;
    basis: string;
    sources: { title: string; url: string }[];
    ingredients?: {
      name: string;
      amount: string;
      availableCarbG: number | null;
      gi: number | null;
      giSource: string | null;
      note: string;
    }[] | null;
  } | null;
  estimatedGi?: number | null;
  giModeled?: boolean;
  cholesterolMg?: number | null;
  glycemicLoad?: number | null;
  giLevel?: "LOW" | "MEDIUM" | "HIGH" | "UNKNOWN" | "NONE" | "NA";
  listed?: boolean;
  catalogUse?: "type2" | "estimate" | "lookup" | "reserve" | "personal";
  recipeServings?: number;
  cookingMethod?: string;
  mealSlots?: string[];
  id: string;
  name: string;
  category: string;
  description: string;
  emoji: string;
  color: string;
  image: string;
  imageSourceUrl?: string;
  imageCredit?: string;
  minutes: number | null;
  grams: number | null;
  meals: CatalogMeal[];
  allergens: string[];
  allergenScreening?: {
    basis: "image" | "suggested" | "recipe" | "unavailable";
    detected: string[];
    unresolved: string[];
    unclearIngredients: string[];
  };
  allergenEvidence?: Record<string, { status: string; method?: string; evidence?: string; sourceUrl?: string }>;
  ingredients: Ingredient[];
  cookingIngredients?: CookingIngredients | null;
  nutrition: CatalogNutrients;
  steps: string[];
  preparationGuideKind?: string;
  role?: string;
  servingRules?: { min: number; max: number; step: number };
  ingredientsComplete?: boolean;
  exclusionIngredientsComplete?: boolean;
  ingredientBasis?: "raw" | "cooked" | "source";
  sourceRecordId?: string | null;
  recipeSource?: string;
  sourceUrl?: string | null;
  nutritionBasis?: string | null;
  carbohydrateDefinition?: string | null;
  nutritionQualityJson?: string | null;
  browseStudyReference?: boolean;
  solverEligible?: boolean | null;
  type2ReferenceEligible?: boolean;
  type2PlanEligible?: boolean;
  type2GiReference?: {
    gi: number;
    availableCarbG?: number;
    food: string;
    source: string;
    locator: string;
    limitation: string;
    screeningGl?: number;
  };
  catalogSelectable?: boolean;
  isHistoricalOnly?: boolean;
  servingWeightBasis?: string | null;
  householdUnitLabel?: string | null;
};
export type WeightPace = "GRADUAL" | "MODERATE" | "STRONG";
export type WeightEnergy = { bmrKcal: number; maintenanceKcal: number; targetKcal: number };
export type Profile = {
  name: string;
  age: number;
  dateOfBirth?: string;
  gender: string;
  height: number;
  weight: number;
  targetWeight: number;
  activityLevel: string;
  goal: string;
  weightPace?: WeightPace;
  energyFormula?: "FIXED_V1" | "PERCENT_V2";
  unintentionalWeightLoss?: boolean | null;
  gainReviewConfirmed?: boolean;
  energyReviewStartedOn?: string | null;
  weightEnergy?: WeightEnergy | null;
  mealProfileIssue?: string;
  allergies: string[];
  excludedFoods: string[];
  preferences: string;
  pregnant: boolean;
  specialDiet: boolean;
  stableType2Only: boolean;
  confirmed: boolean;
  version: number;
};
export type PlanItem = {
  cholesterolMg?: number | null;
  glycemicLoad?: number | null;
  householdUnitDisplay?: string;
  completed?: boolean;
  name?: string;
  id: string;
  dishId: string;
  meal: MealType;
  servingMultiplier: number;
  locked: boolean;
  // Snapshot for this item including servingMultiplier; supplied by the optimizer.
  nutrition?: CatalogNutrients;
  carbohydrateDefinition?: string | null;
  estimatedGlycemicLoad?: boolean;
};
export type SolverStatus =
  | "OPTIMAL"
  | "FEASIBLE"
  | "INFEASIBLE"
  | "UNKNOWN"
  | "MODEL_INVALID"
  | "NOT_RUN";
export type PlanningMode = "MEDICAL" | "GENERAL_REFERENCE" | "TYPE2_REFERENCE" | "TEAM_TYPE2_REFERENCE" | "COMBINED_TYPE2";
export type Plan = {
  summary?: {
    planned: CatalogNutrients | null;
    recorded: CatalogNutrients | null;
    recordedCount: number;
    itemCount: number;
    byMeal: Record<string, CatalogNutrients>;
  };
  planningMode?: PlanningMode;
  energyPolicyVersion?: number | null;
  energyTolerancePct?: number | null;
  minEnergyKcal?: number | null;
  maxEnergyKcal?: number | null;
  actualCholesterolMg?: number | null;
  actualTotalGl?: number | null;
  mainMealCarbsLimitG?: number | null;
  snackCarbsLimitG?: number | null;
  medicalReference?: boolean;
  skippedItems?: PlanItem[];
  rating?: number | null;
  feedback?: string | null;
  id: string;
  date: string;
  profileVersion: number;
  version: number;
  items: PlanItem[];
  solverStatus: SolverStatus;
  dataMode: "demo" | "api";
  target: number;
  notes: string[];
  createdAt: string;
  changeSignature?: string;
  validationPassed?: boolean;
};
export type User = { role?: string; id: string; name: string; email: string; demo: boolean };
export type Citation = {
  id: string;
  title: string;
  quote: string;
  source_url: string;
  document_url?: string;
  section?: string;
  pdf_pages?: number[];
};
export type FoodChoice = { id: string; name: string; dataset?: string };

export type FeedbackReason = "inaccurate" | "off_topic" | "incomplete" | "unclear" | "sources" | "slow";
export type AnswerFeedback = {
  rating: "helpful" | "not_helpful" | null;
  reason?: FeedbackReason | null;
};

export type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  citations?: Citation[];
  warnings?: string[];
  clarificationQuestion?: string;
  foodChoices?: FoodChoice[];
  feedback?: AnswerFeedback;
  canRegenerate?: boolean;
  remoteId?: string;
  historySaved?: boolean;
  mealResult?: MealResult;
  dishQuery?: { terms: string[] };
  lookupChoices?: { id: string; name: string }[];
};
export type Conversation = {
  id: string;
  title: string;
  messages: Message[];
  sessionId?: string;
  updatedAt: string;
  loaded?: boolean;
  beforeTurn?: string;
  olderEditsCancelled?: boolean;
  planId?: string;
};
export type CheckIn = {
  id: string;
  date: string;
  weight: number;
  glucose?: number;
  note: string;
};
export type PantryItem = { key: string; name: string };
export type UserData = {
  pantry: PantryItem[];
  profile: Profile;
  foods: Food[];
  plans: Plan[];
  favorites: string[];
  disliked?: string[];
  checkedShopping: string[];
  checkIns: CheckIn[];
  conversations: Conversation[];
  completedMeals: string[];
  capabilities?: {
    weeklyGeneration?: boolean;
    swapOptions?: boolean;
    medicalCoverage?: boolean;
    generate: boolean;
    regenerate?: boolean;
    swap: boolean;
    favoriteRemoval: boolean;
    cookingTime: boolean;
    atomicVersions: boolean;
    reason?: string;
  };
};

export type MealGeneration = {
  date: string;
  days: 1 | 7;
};
export type GeneratedMealDay = { date: string; planId?: string; version?: number };
export type MealChangeIntent = {
  excludedTerms?: string[];
  preferredTerms?: string[];
  requestedServings?: number;
  keepDish?: boolean;
  replaceDish?: boolean;
  servingDirection?: number;
  servingFactor?: number;
  nutrientDirections?: Partial<Record<keyof Nutrients, number>>;
  wholeDay?: boolean;
};

export type MealResult = {
  view?: string;
  itemStates?: ("locked" | "completed")[];
  showDishes?: boolean;
  selectedItemIds?: string[];
  plan?: { items: {
    id: string; recipeId: string; name: string; mealType: Uppercase<MealType>;
    amount: number; unit: "serving" | "g" | "ml";
    carbohydrateDefinition?: string | null;
    nutrients: Omit<CatalogNutrients, "netCarbG"> & { carbohydrateG: number | null };
  }[] };
  pendingGeneration?: MealGeneration;
  generation?: MealGeneration;
  autoCreate?: boolean;
  generatedPlans?: GeneratedMealDay[];
  editor?: MealChangeIntent & {
    planId: string;
    baseVersion: number;
    itemIds: string[];
    targetMeal?: MealType;
    instruction: string;
  };
  dataMode?: string;
  context?: {
    plan_id: string;
    plan_version?: number;
    item_id?: string;
    meal_type?: string;
  };
  choices?: { itemId: string; label: string; action: string }[];
  proposal?: {
    id: string;
    planId: string;
    baseVersion: number;
    expiresAt: number;
  } | null;
};

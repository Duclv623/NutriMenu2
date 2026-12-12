import type { IngredientGroup } from "../../data/ingredientGroups";
import type { Food, Ingredient } from "../../types";

export const sections = {
  meat: { label: "Thịt", step: 20 },
  fish: { label: "Cá & hải sản", step: 20 },
  vegetables: { label: "Rau củ", step: 50 },
  fruit: { label: "Trái cây", step: 50 },
  starch: { label: "Tinh bột", step: 10 },
  eggs: { label: "Trứng & đậu phụ", step: 10 },
  dairy: { label: "Sữa & chế phẩm", step: 10 },
  nuts: { label: "Các loại hạt", step: 10 },
  seasoning: { label: "Gia vị cơ bản", step: 0 },
  oil: { label: "Dầu mỡ", step: 10 },
  other: { label: "Khác", step: 10 },
};
export type Section = keyof typeof sections;
export const groupSection: Record<IngredientGroup, Section> = {
  RICE_GRAIN: "starch",
  NOODLE_TUBER: "starch",
  PORK: "meat",
  BEEF: "meat",
  POULTRY: "meat",
  FISH_SEAFOOD: "fish",
  EGG: "eggs",
  SOY_TOFU: "eggs",
  LEAFY_VEG: "vegetables",
  ROOT_FRUIT_VEG: "vegetables",
  FRUIT: "fruit",
  MILK_DAIRY: "dairy",
  NUT_SEED: "nuts",
  CONDIMENT: "seasoning",
  OIL_FAT: "oil",
  MIXED: "other",
};

const normalize = (s: string) =>
  s.normalize("NFC").toLocaleLowerCase("vi").trim().replace(/\s+/g, " ");
// Exact matches only. Labels specifying a cooked product retain that distinction.
const aliases = new Map<string, { name: string; group: IngredientGroup }>();
function register(group: IngredientGroup, ...names: string[]) {
  for (const entry of names) {
    const [name, ...variants] = entry.split("|");
    for (const alias of [name, ...variants])
      aliases.set(normalize(alias), { name, group });
  }
}
register(
  "RICE_GRAIN",
  "Gạo",
  "Gạo tẻ",
  "Gạo nếp",
  "Gạo lứt",
  "Cơm gạo lứt chín",
  "Cơm trắng",
  "Yến mạch",
  "Bánh mì nguyên cám",
);
register(
  "NOODLE_TUBER",
  "Bánh phở",
  "Bún",
  "Bún tươi",
  "Miến",
  "Khoai lang",
  "Khoai tây",
  "Mì",
);
register(
  "PORK",
  "Thịt lợn|Thịt heo",
  "Thịt lợn nạc|Thịt heo nạc",
  "Thịt lợn vai xay",
);
register("BEEF", "Thịt bò", "Thịt bò nạc");
register(
  "POULTRY",
  "Thịt gà",
  "Ức gà",
  "Thịt gà ta lườn luộc",
  "Thịt gà ta đùi luộc",
);
register(
  "FISH_SEAFOOD",
  "Cá thu",
  "Cá rô phi",
  "Cá hồi",
  "Tôm",
  "Tôm tươi",
  "Cá chép",
  "Mực",
);
register(
  "LEAFY_VEG",
  "Rau cải",
  "Rau thơm",
  "Rau sống",
  "Rau muống",
  "Rau ngót",
  "Hành lá",
  "Bông cải xanh|Súp lơ xanh",
  "Cải xanh",
  "Xà lách",
);
register(
  "ROOT_FRUIT_VEG",
  "Cà rốt",
  "Cà chua",
  "Dưa chuột|Dưa leo",
  "Hành tây",
  "Bí đỏ",
  "Nấm hương",
  "Giá đỗ",
);
register(
  "FRUIT",
  "Cam",
  "Ổi",
  "Táo",
  "Chuối",
  "Chanh",
  "Xoài",
  "Thanh long",
  "Dưa hấu",
  "Đu đủ",
);
register("EGG", "Trứng gà", "Trứng vịt", "Trứng", "Trứng cút");
register("SOY_TOFU", "Đậu phụ|Đậu hũ", "Đậu nành|Đậu tương");
register(
  "MILK_DAIRY",
  "Sữa",
  "Sữa tươi",
  "Sữa chua",
  "Sữa chua không đường",
  "Sữa tươi không đường",
);
register(
  "NUT_SEED",
  "Hạt hạnh nhân|Hạnh nhân",
  "Lạc|Đậu phộng",
  "Vừng|Mè",
  "Hạt điều",
);
register(
  "CONDIMENT",
  "Muối",
  "Hạt tiêu|Tiêu|Tiêu xay",
  "Nước mắm",
  "Tỏi",
  "Tỏi băm",
  "Gừng",
  "Hành tím",
  "Hạt nêm",
  "Đường",
  "Nước tương|Xì dầu",
  "Ớt",
  "Tương ớt",
  "Bột ngọt|Mì chính",
);
register(
  "OIL_FAT",
  "Dầu ăn",
  "Dầu ô liu|Dầu oliu",
  "Dầu thực vật",
  "Mỡ lợn|Mỡ heo",
  "Bơ",
);
export function groupOf(i: Ingredient) {
  return i.ingredientGroup ?? aliases.get(normalize(i.name))?.group ?? "MIXED";
}

// Stable URL-safe identifiers for source lines without a catalog id and compact check keys.
export function fingerprint(value: string) {
  let a = 2166136261,
    b = 5381;
  for (let i = 0; i < value.length; i++) {
    a = Math.imul(a ^ value.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ value.charCodeAt(i);
  }
  return (a >>> 0).toString(36) + "-" + (b >>> 0).toString(36);
}

export function pantryKey(i: Ingredient) {
  if (/^\d+$/.test(i.id)) return "i-" + i.id;
  const name = aliases.get(normalize(i.name))?.name ?? i.name;
  return "n-" + fingerprint(normalize(name));
}

export function parseAmount(raw?: string | null) {
  const value = normalize(raw ?? "").replace(",", ".");
  const match =
    /^(\d+(?:\.\d+)?|½|¼|¾)\s*(kg|g|ml|l|quả|củ|chiếc|tép|lát|nhánh|thìa cà phê|thìa canh|nhúm|nắm)$/.exec(
      value,
    );
  if (!match) return null;
  const [, token, unit] = match;
  const n =
    token === "½"
      ? 0.5
      : token === "¼"
        ? 0.25
        : token === "¾"
          ? 0.75
          : Number(token);
  if (unit === "kg") return { value: n * 1000, unit: "g" };
  if (unit === "l") return { value: n * 1000, unit: "ml" };
  return { value: n, unit };
}

export function shoppingRecipe(food: Food) {
  const guide = food.cookingIngredients;
  const divisor =
    guide?.basis === "suggested"
      ? 1
      : guide?.basis === "image"
        ? guide.portionDivisor
        : null;
  const estimated = new Set<Ingredient>();
  const source = food.ingredients;
  const items = guide?.items;
  if (
    !items?.length ||
    divisor == null ||
    !Number.isFinite(divisor) ||
    divisor <= 0
  )
    return { ingredients: source, estimated, divisor: 1 };
  // A guide is an alternative source. Never also count its optional 'additional' recipe.
  function fromGuide(name: string, amount: string, original?: Ingredient) {
    const canonical = aliases.get(normalize(name))?.name ?? name.trim();
    const ingredient: Ingredient = {
      ...(original ?? {
        name: canonical,
        id: "guide-" + fingerprint(normalize(canonical)),
      }),
      grams: null,
      sourceAmountText: amount,
    };
    estimated.add(ingredient);
    return ingredient;
  }
  if (!source.length)
    return {
      ingredients: items.map((line) => fromGuide(line.name, line.amount)),
      estimated,
      divisor,
    };
  const ingredients = source.map((i) => {
    if (i.grams != null || parseAmount(i.sourceAmountText)) return i;
    const canonical = (name: string) =>
      aliases.get(normalize(name))?.name ?? normalize(name);
    const line = items.find(
      (line) => canonical(line.name) === canonical(i.name),
    );
    return line ? fromGuide(line.name, line.amount, i) : i;
  });
  return { ingredients, estimated, divisor };
}

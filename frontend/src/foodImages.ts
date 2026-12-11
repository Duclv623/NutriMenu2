import { ninImages } from "./data/ninImages";
import recipePhotos from "./data/recipePhotos.json";
import type { Food } from "./types";
import { safeUrl } from "./utils";

type RecipePhoto = { path: string; source: string; credit: string; mask?: string };
const photosByCode: Readonly<Record<string, RecipePhoto>> = recipePhotos;

export function recipePhoto(food: Food): RecipePhoto | undefined {
  const code = food.recipeSource;
  if (!code || !Object.hasOwn(photosByCode, code)) return;
  if (food.image && food.image !== ninImages[code]?.originalApiImageUrl) return;
  return photosByCode[code];
}

export function foodImageSources(food: Food): string[] {
  const photo = recipePhoto(food);
  const apiImage = safeUrl(food.image);
  const code = food.recipeSource;
  const source = code && Object.hasOwn(ninImages, code) ? ninImages[code] : undefined;
  const sources: string[] = [];
  if (photo) sources.push(photo.path);
  if (source && (!food.image || source.originalApiImageUrl === food.image)) {
    sources.push(source.localAssetPath);
  }
  if (apiImage) sources.push(apiImage);
  return sources;
}

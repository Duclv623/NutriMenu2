import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { FoodMark } from "../components/common/ui";
import { ninImages } from "../data/ninImages";
import recipePhotos from "../data/recipePhotos.json";
import { createDemoData } from "../data/seed";
import { foodImageSources } from "../foodImages";
import { FoodPhoto } from "../features/catalog/components/FoodPhoto";
import { AppRouter } from "../routes/AppRouter";
import { UserDataProvider } from "../store/UserDataProvider";

const code = "NIN_REAL_VPF_000398";
const image = ninImages[code];
const food = {
  ...createDemoData().foods[0],
  recipeSource: code,
  image: image.originalApiImageUrl,
};

function openPhotoDemo(path: string) {
  const data = createDemoData();
  sessionStorage.setItem("nutriguide.user", JSON.stringify({
    id: "photo-demo",
    name: data.profile.name,
    demo: true,
  }));
  localStorage.setItem("nutriguide.workspace.v1.photo-demo", JSON.stringify({
    ...data,
    foods: [food, ...data.foods.slice(1)],
    favorites: [],
  }));
  render(
    <MemoryRouter initialEntries={[path]}>
      <UserDataProvider>
        <AppRouter />
      </UserDataProvider>
    </MemoryRouter>,
  );
}

it("adds and removes a favorite from the card without opening a dialog", async () => {
  openPhotoDemo("/mon-an");
  fireEvent.change(await screen.findByRole("textbox", { name: "Tìm tên món ăn" }), {
    target: { value: food.name },
  });
  const heart = screen.getByRole("button", { name: `Yêu thích ${food.name}` });
  fireEvent.click(heart);
  expect(heart).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("link", { name: "Món yêu thích" }));
  const remove = await screen.findByRole("button", { name: `Bỏ yêu thích ${food.name}` });
  fireEvent.click(remove);
  expect(screen.queryByRole("button", { name: food.name })).not.toBeInTheDocument();
});

it("opens the meal plan photo and restores focus when it closes", async () => {
  openPhotoDemo("/thuc-don");
  const thumbnail = await screen.findByRole("button", { name: `Phóng to ảnh ${food.name}` });
  expect(thumbnail.querySelector("svg")).not.toBeInTheDocument();
  thumbnail.focus();
  fireEvent.click(thumbnail);
  const viewer = screen.getByRole("dialog", { name: food.name });
  expect(within(viewer).getByRole("img", { name: food.name })).toHaveAttribute("src", image.localAssetPath);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(viewer).not.toBeInTheDocument();
  expect(thumbnail).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: food.name }));
  expect(screen.getByRole("dialog", { name: "Chi tiết món ăn" })).toBeVisible();
});

describe("team recipe photos", () => {
  const recipe = { ...food, image: "", recipeSource: "NHOM_7002_STEAMED" };

  it("renders the local photo for a catalog recipe with an empty API image", () => {
    render(<FoodMark food={recipe} />);
    expect(screen.getByRole("img")).toHaveAttribute(
      "src",
      "/food-images/team-recipes/NHOM_7002_STEAMED.webp",
    );
  });

  it("keeps custom photos and never borrows a photo by dish name", () => {
    const custom = "https://example.com/own.jpg";
    expect(foodImageSources({ ...recipe, image: custom })).toEqual([custom]);
    expect(foodImageSources({ ...recipe, recipeSource: "QA" })).toEqual([]);
  });
});

it("shows the rice rolls on white in the card and zoom, and uses the original fallback without its cutout", () => {
  const recipeSource = "NIN_BULK_HAN_113009";
  const dish = { ...food, recipeSource, image: ninImages[recipeSource].originalApiImageUrl };
  const { rerender } = render(<FoodPhoto food={dish} />);
  const image = screen.getByRole("img");
  const mask = image.style.maskImage;
  expect(mask).toContain("/food-images/masks/");
  fireEvent.click(screen.getByRole("button", { name: /Phóng to ảnh/ }));
  expect(screen.getByRole("dialog").querySelector("img")?.style.maskImage).toBe(mask);
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.error(image);
  expect(screen.getByRole("img").style.maskImage).toBe("");
  rerender(<FoodPhoto food={{ ...dish, image: "https://example.com/custom.webp" }} />);
  expect(screen.getByRole("img").style.maskImage).toBe("");
});

describe("original NIN source photos", () => {
  it("prefers the catalog photo and retains the source fallbacks for the matching recipe", () => {
    const recipeSource = "NIN_BULK_VPF_000023";
    const source = ninImages[recipeSource];
    const photo = recipePhotos[recipeSource];
    const dish = { ...food, recipeSource, image: source.originalApiImageUrl };
    expect(foodImageSources(dish)).toEqual([photo.path, source.localAssetPath, dish.image]);
    expect(foodImageSources({ ...dish, image: "" })).toEqual([photo.path, source.localAssetPath]);
    const custom = "https://example.com/own.webp";
    expect(foodImageSources({ ...dish, image: custom })).toEqual([custom]);
    render(<FoodPhoto food={dish} />);
    fireEvent.click(screen.getByRole("button", { name: /Phóng to ảnh/ }));
    expect(screen.getByRole("link")).toHaveAttribute("href", photo.source);
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.error(screen.getByRole("img"));
    fireEvent.click(screen.getByRole("button", { name: /Phóng to ảnh/ }));
    expect(screen.getByRole("dialog").querySelector("img")).toHaveAttribute("src", source.localAssetPath);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("resolves a matching runtime code and original API URL to the saved photo", () => {
    expect(Object.keys(ninImages).filter((key) => key.startsWith("NIN_REAL_"))).toHaveLength(40);
    expect(foodImageSources(food)).toEqual([
      image.localAssetPath,
      image.originalApiImageUrl,
    ]);
    render(<FoodMark food={food} />);
    expect(screen.getByRole("img")).toHaveAttribute(
      "src",
      image.localAssetPath,
    );
  });

  it("uses the downloaded bulk photo for a new catalog dish without matching by name", () => {
    const bulkCode = "NIN_BULK_HAN_111001";
    const bulkImage = ninImages[bulkCode];
    expect(bulkImage).toBeDefined();
    const bulkFood = { ...food, recipeSource: bulkCode, image: bulkImage.originalApiImageUrl };
    expect(foodImageSources(bulkFood)[0]).toMatch(/^\/food-images\/nin-bulk-20261126\//);
    render(<FoodMark food={bulkFood} />);
    expect(screen.getByRole("img")).toHaveAttribute("src", bulkImage.localAssetPath);
  });

  it("preserves a custom API image when the known code's URL changes", () => {
    const custom = "https://example.com/custom-photo.webp";
    expect(foodImageSources({ ...food, image: custom })).toEqual([custom]);
  });

  it("does not map QA foods or unknown source keys by matching name or URL", () => {
    for (const recipeSource of [undefined, "QA", "NIN_REAL_VPF_999999"])
      expect(foodImageSources({ ...food, recipeSource })).toEqual([
        image.originalApiImageUrl,
      ]);
  });

  it("falls back to the original API photo, then the existing icon, and resets for a new photo", () => {
    const { rerender } = render(<FoodMark food={food} />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("img")).toHaveAttribute(
      "src",
      image.originalApiImageUrl,
    );
    fireEvent.error(screen.getByRole("img"));
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(document.querySelector(".food-mark svg")).toBeInTheDocument();
    rerender(
      <FoodMark
        food={{ ...food, image: "https://example.com/replacement.webp" }}
      />,
    );
    expect(screen.getByRole("img")).toHaveAttribute(
      "src",
      "https://example.com/replacement.webp",
    );
  });
});

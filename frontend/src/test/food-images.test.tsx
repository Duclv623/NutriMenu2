import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it } from "vitest";
import { FoodMark } from "../components/common/ui";
import { createDemoData } from "../data/seed";
import { FoodPhoto } from "../features/catalog/components/FoodPhoto";
import { AppRouter } from "../routes/AppRouter";
import { UserDataProvider } from "../store/UserDataProvider";

const image = "/api/food-images/NM_ST_001.webp";
const food = {
  ...createDemoData().foods[0],
  recipeSource: "NM_ST_001",
  image,
  imageSourceUrl: "https://example.org/rice",
  imageCredit: "Nguồn cơm",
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
  expect(within(viewer).getByRole("img", { name: food.name })).toHaveAttribute("src", new URL(image, window.location.origin).href);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(viewer).not.toBeInTheDocument();
  expect(thumbnail).toHaveFocus();

  fireEvent.click(screen.getByRole("button", { name: food.name }));
  expect(screen.getByRole("dialog", { name: "Chi tiết món ăn" })).toBeVisible();
});

it("shows the catalog photo without a source link or caption in the zoom viewer", () => {
  render(<FoodPhoto food={food} />);
  const src = new URL(image, window.location.origin).href;
  expect(screen.getByRole("img")).toHaveAttribute("src", src);
  fireEvent.click(screen.getByRole("button", { name: /Phóng to ảnh/ }));
  const viewer = screen.getByRole("dialog", { name: food.name });
  expect(within(viewer).getByRole("img", { name: food.name })).toHaveAttribute("src", src);
  expect(within(viewer).queryByRole("link")).not.toBeInTheDocument();
  expect(viewer).not.toHaveTextContent("Ảnh minh họa");
  expect(viewer).not.toHaveTextContent(food.imageCredit);
});

it("falls back to the icon without guessing by name or code and recovers for a new URL", () => {
  const { rerender } = render(<FoodMark food={food} />);
  fireEvent.error(screen.getByRole("img"));
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(document.querySelector(".food-mark svg")).toBeInTheDocument();
  for (const image of ["", "javascript:alert(1)"]) {
    rerender(<FoodMark food={{ ...food, image }} />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  }
  const custom = "https://example.org/custom.webp";
  rerender(<FoodMark food={{ ...food, image: custom }} />);
  expect(screen.getByRole("img")).toHaveAttribute("src", custom);
});

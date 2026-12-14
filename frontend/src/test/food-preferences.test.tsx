import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { createDemoData } from "../data/seed";
import { FoodLibraryPage } from "../features/catalog/pages/FoodLibraryPage";
import { foodService } from "../features/catalog/services/foodService";
import { profileService } from "../features/profile/services/profileService";
import { UserDataProvider } from "../store/UserDataProvider";

vi.mock("../lib/config", () => ({ API_MODE: "api" }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const data = createDemoData();
const food = { ...data.foods[0], id: "31", name: "Bánh bao nhân thịt", type2PlanEligible: true };
const dislike = "/api/foods/tools/users/me/dishes/31/dislike";
const undo = "Bỏ đánh dấu không thích";
const cardButton = (label: string) =>
  screen.findByRole("button", { name: `${label} ${food.name}` });

function openCatalog(content = [food]) {
  sessionStorage.setItem("nutriguide.user", JSON.stringify({ id: "2", name: "An" }));
  vi.spyOn(profileService, "get").mockResolvedValue(data.profile);
  vi.spyOn(foodService, "search").mockResolvedValue({ content, total: content.length, roles: [] });
  return render(
    <MemoryRouter initialEntries={["/mon-an"]}>
      <UserDataProvider><FoodLibraryPage /></UserDataProvider>
    </MemoryRouter>,
  );
}

it("shows a broken heart on the card, supports undo from either view and reloads saved preferences", async () => {
  let disliked = false;
  const writes: string[] = [];
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (url === "/api/foods/preferences") {
      return Response.json({ favorites: [], disliked: disliked ? [food.id] : [] });
    }
    writes.push(`${options.method} ${url}`);
    disliked = options.method === "POST";
    return new Response(null, { status: 204 });
  });
  const view = openCatalog();
  const card = await cardButton("Yêu thích");
  fireEvent.click(screen.getByRole("button", { name: food.name }));
  const detail = within(screen.getByRole("dialog"));
  const mark = () => detail.getByRole("button", { name: "Không thích" });
  expect(mark().querySelector(".lucide-heart-crack")).toBeInTheDocument();
  fireEvent.click(mark());
  const remove = await detail.findByRole("button", { name: undo });
  expect(detail.getByText(/Bạn đã đánh dấu không thích món này/)).toBeVisible();
  expect(detail.getByRole("button", { name: "Thêm vào thực đơn" })).toBeEnabled();
  expect(remove).toBeEnabled();
  expect(remove).toHaveAttribute("aria-pressed", "true");
  expect(card.querySelector(".lucide-heart-crack")).toBeInTheDocument();
  fireEvent.click(remove);
  await waitFor(() => expect(mark()).toHaveAttribute("aria-pressed", "false"));
  expect(card).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(mark());
  await detail.findByRole("button", { name: undo });
  fireEvent.click(detail.getByRole("button", { name: "Đóng" }));
  view.unmount();

  const reopened = openCatalog();
  const broken = await cardButton(undo);
  expect(broken.querySelector(".lucide-heart-crack")).toBeVisible();
  fireEvent.click(broken);
  expect(await cardButton("Yêu thích")).toHaveAttribute("aria-pressed", "false");
  reopened.unmount();
  openCatalog();
  expect((await cardButton("Yêu thích")).querySelector(".lucide-heart-crack")).toBeNull();
  expect(writes).toEqual(["POST", "DELETE", "POST", "DELETE"].map(method => `${method} ${dislike}`));
});

it("hides both actions only for personal dishes in a mixed catalog, even with old marks", async () => {
  const recipe = { ...food, id: "32", name: "Công thức riêng", catalogUse: "personal" as const };
  vi.spyOn(foodService, "preferences").mockResolvedValue({ favorites: [recipe.id], disliked: [] });
  openCatalog([recipe, food]);
  const name = await screen.findByRole("button", { name: recipe.name });
  expect(within(name.closest("article")!).queryByRole("button", { name: /thích/i })).toBeNull();
  expect(await cardButton("Yêu thích")).toBeVisible();
  fireEvent.click(name);
  expect(within(screen.getByRole("dialog")).queryByRole("button", { name: /thích/i })).toBeNull();
});

it("keeps a saved dislike if undo fails and lets the user retry", async () => {
  vi.spyOn(foodService, "preferences").mockResolvedValue({ favorites: [], disliked: [food.id] });
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ message: "Lỗi lưu" }, { status: 500 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetcher);
  openCatalog();
  const broken = await cardButton(undo);
  fireEvent.click(broken);
  await waitFor(() => expect(broken).toBeEnabled());
  expect(broken).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(broken);
  expect(await cardButton("Yêu thích")).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(2);
});

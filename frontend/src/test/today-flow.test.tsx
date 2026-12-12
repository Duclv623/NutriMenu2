import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { createDemoData } from "../data/seed";
import { foodService } from "../features/catalog/services/foodService";
import { activityService } from "../features/activity/services/activityService";
import { AppRouter } from "../routes/AppRouter";
import { UserDataProvider } from "../store/UserDataProvider";
import { emptyUserData } from "../store/userDataCache";
import type { Food, Plan, Profile } from "../types";
import { addDays, localDate } from "../utils";
import { estimateWeightEnergy } from "../features/profile/services/weightManagement";

vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openApp(profile: Profile, plans: Plan[] = [], path = "/", foods?: Food[]) {
  const data = createDemoData();
  vi.spyOn(foodService, "list").mockResolvedValue(foods ?? data.foods);
  const save = vi.fn((next: Profile) => {
    profile = { ...next, version: next.version + 1, weightEnergy: estimateWeightEnergy(next) };
    return Response.json(profile);
  });
  const log = vi.fn((key: string, completed: boolean) => {
    for (const plan of plans) {
      const item = plan.items.find((item) => plan.id + ":" + item.id === key);
      if (item) item.completed = completed;
    }
    return new Response(null, { status: 204 });
  });
  const generate = vi.fn((_url: string, body: { date: string; days: number }) =>
    Response.json(Array.from({ length: body.days }, (_, i) => ({
      ...data.plans[0], date: addDays(body.date, i), id: String(i + 1),
      solverStatus: "FEASIBLE", dataMode: "api", planningMode: "COMBINED_TYPE2",
      profileVersion: profile.version, target: profile.weightEnergy?.targetKcal,
    }))));
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (url === "/api/meal-plans/generate") {
      return generate(url, JSON.parse(String(options.body)));
    }
    switch (url) {
      case "/api/me/profile":
        return options.method === "PUT"
          ? save(JSON.parse(String(options.body)))
          : Response.json(profile);
      case "/api/me/meal-logs": {
        const { key, completed } = JSON.parse(String(options.body));
        return log(key, completed);
      }
      case "/api/meal-plans":
        return Response.json(plans);
      case "/api/meal-plans/capabilities":
        return Response.json({ generate: true, swap: true });
      case "/api/foods/preferences":
        return Response.json({ favorites: [], disliked: [] });
      case "/api/me/favorites":
      case "/api/me/shopping-list":
      case "/api/me/check-ins":
        return Response.json([]);
      default:
        throw new Error("Unexpected request " + url);
    }
  });
  sessionStorage.setItem(
    "nutriguide.user",
    JSON.stringify({ id: "test", name: profile.name, demo: false }),
  );
  render(
    <MemoryRouter initialEntries={[path]}>
      <UserDataProvider>
        <AppRouter />
      </UserDataProvider>
    </MemoryRouter>,
  );
  return { save, log, generate };
}

const enter = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { exact: true }), {
    target: { value },
  });
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

it("collects the first profile in three steps, retains answers and opens today's generator after a successful save", async () => {
  const { save } = openApp({ ...emptyUserData().profile, name: "Minh" });
  await screen.findByRole("heading", { name: "Bước 1 / 3" });
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  click("Tiếp tục");
  expect(
    screen.getByRole("radio", { name: /Duy trì cân nặng/ }),
  ).toBeRequired();
  fireEvent.click(screen.getByRole("radio", { name: /Duy trì cân nặng/ }));
  fireEvent.click(screen.getByRole("radio", { name: /Vận động nhẹ/ }));
  click("Tiếp tục");
  enter("Ngày sinh", "1990-05-10");
  enter("Giới tính", "female");
  enter("Chiều cao (cm)", "165");
  enter("Cân nặng hiện tại (kg)", "60");
  click("Quay lại");
  expect(screen.getByRole("radio", { name: /Duy trì cân nặng/ })).toBeChecked();
  click("Tiếp tục");
  expect(screen.getByLabelText("Cân nặng hiện tại (kg)")).toHaveValue(60);
  click("Tiếp tục");
  expect(save).not.toHaveBeenCalled();
  click("Lưu và xem Hôm nay");
  expect(screen.getByRole("alert")).toHaveTextContent("xác nhận");
  fireEvent.click(screen.getByRole("checkbox", { name: /Tôi mắc đái tháo đường típ 2/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đã kiểm tra/ }));
  save.mockImplementationOnce(() =>
    Response.json({ message: "Vui lòng thử lại" }, { status: 503 }),
  );
  click("Lưu và xem Hôm nay");
  expect(await screen.findByText("Vui lòng thử lại")).toBeInTheDocument();
  click("Lưu và xem Hôm nay");
  await screen.findByRole("heading", { name: "Hôm nay" });
  expect(save).toHaveBeenLastCalledWith(
    expect.objectContaining({
      goal: "maintain",
      height: 165,
      weight: 60,
      targetWeight: 60,
      confirmed: true,
      stableType2Only: true,
      version: 0,
    }),
  );
  fireEvent.click(await screen.findByRole("link", { name: "Tạo thực đơn hôm nay" }));
  const dialog = await screen.findByRole("dialog", { name: "Tạo thực đơn" });
  expect(dialog.querySelector('input[type="date"]')).toHaveValue(localDate());
});

it("records and undoes today's meal in place and advances to the next unrecorded dish only on success", async () => {
  const data = createDemoData();
  const plan = { ...data.plans[0], items: data.plans[0].items.slice(0, 2) };
  const { log } = openApp({ ...data.profile, dateOfBirth: "1990-05-10" }, [
    plan,
  ]);
  const next = (
    await screen.findByRole("heading", { name: "Món tiếp theo" })
  ).closest("section")!;
  const first = plan.items[0];
  const firstName = data.foods.find((f) => f.id === first.dishId)!.name;
  const record = () =>
    fireEvent.click(
      within(next).getByRole("button", { name: /Ghi nhận đã ăn/ }),
    );
  log.mockImplementationOnce(() =>
    Response.json({ message: "Chưa lưu được" }, { status: 503 }),
  );
  record();
  await screen.findByText("Chưa lưu được");
  expect(within(next).getByText(firstName)).toBeInTheDocument();
  record();
  await screen.findByText("1/2 món");
  expect(log).toHaveBeenLastCalledWith(plan.id + ":" + first.id, true);
  await vi.waitFor(() =>
    expect(
      within(next).getByRole("button", { name: /Ghi nhận đã ăn/ }),
    ).toBeEnabled(),
  );
  record();
  await screen.findByRole("heading", {
    name: "Đã ghi nhận đủ các món hôm nay",
  });
  const undo = screen.getByRole("button", { name: "Bỏ ghi nhận " + firstName });
  await vi.waitFor(() => expect(undo).toBeEnabled());
  fireEvent.click(undo);
  await screen.findByRole("heading", { name: "Món tiếp theo" });
  expect(log).toHaveBeenLastCalledWith(plan.id + ":" + first.id, false);
  expect(screen.getByText("1/2 món")).toBeInTheDocument();
});

it("opens existing profiles directly for editing", async () => {
  openApp(
    { ...createDemoData().profile, dateOfBirth: "1990-05-10" },
    [],
    "/ho-so",
  );
  await screen.findByRole("button", { name: "Lưu hồ sơ" });
  expect(screen.queryByText("Bước 1 / 3")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Ngày sinh")).toHaveValue("1990-05-10");
});

it("previews and saves the selected weight pace and hides pace for maintenance", async () => {
  const { save } = openApp({ ...createDemoData().profile, dateOfBirth: "1986-05-10", age: 40,
    gender: "male", height: 169, weight: 70, targetWeight: 62, activityLevel: "light", goal: "lose" }, [], "/ho-so");
  const pace = await screen.findByRole("radio", { name: /Mạnh mẽ.*1\.706 kcal\/ngày.*khoảng 18 tuần/ });
  expect(screen.getByRole("radio", { name: /Dần dần.*1\.906 kcal\/ngày.*khoảng 29 tuần/ })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: /Vừa phải.*1\.806 kcal\/ngày.*khoảng 22 tuần/ })).toBeChecked();
  fireEvent.click(pace);
  expect(screen.getByText("1.706 kcal/ngày theo mục tiêu")).toBeInTheDocument();
  click("Lưu hồ sơ");
  await vi.waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ weightPace: "STRONG" })));
  fireEvent.click(screen.getByRole("radio", { name: /Duy trì cân nặng/ }));
  expect(screen.queryByRole("radio", { name: /Mạnh mẽ/ })).not.toBeInTheDocument();
  expect(screen.getByText("2.206 kcal/ngày theo mục tiêu")).toBeInTheDocument();
});

it("offers personalised pace options after measurements during setup and updates the time as the goal changes", async () => {
  openApp({ ...emptyUserData().profile, name: "Minh" });
  await screen.findByRole("heading", { name: "Bước 1 / 3" });
  fireEvent.click(screen.getByRole("radio", { name: /Tăng cân/ }));
  fireEvent.click(screen.getByRole("radio", { name: /Vận động nhẹ/ }));
  click("Tiếp tục");
  expect(screen.queryByRole("radio", { name: /Vừa phải/ })).not.toBeInTheDocument();
  enter("Ngày sinh", "1986-01-01");
  enter("Giới tính", "male");
  enter("Chiều cao (cm)", "169");
  enter("Cân nặng hiện tại (kg)", "70");
  enter("Cân nặng mục tiêu (kg)", "75");
  const moderate = screen.getByRole("radio", { name: /Vừa phải.*kcal\/ngày.*75 kg sau khoảng 14 tuần/ });
  expect(moderate).toBeChecked();
  expect(moderate.closest("label")).not.toHaveTextContent("+400");
  enter("Cân nặng mục tiêu (kg)", "72");
  expect(moderate).toHaveAccessibleName(/72 kg sau khoảng 6 tuần/);
  click("Tiếp tục");
  await screen.findByText("Dự kiến đạt 72 kg sau khoảng 6 tuần.");
});

const savedProfile = {
  ...createDemoData().profile, dateOfBirth: "1986-05-10", goal: "lose",
  weightEnergy: { bmrKcal: 1604, maintenanceKcal: 2206, targetKcal: 1806 },
};

it.each([1, 7])("creates %i days using only dates and the saved profile version", async days => {
  const { generate } = openApp(savedProfile, [], "/thuc-don?create=1");
  const dialog = within(await screen.findByRole("dialog", { name: "Tạo thực đơn" }));
  expect(dialog.getByRole("button", { name: "1 ngày" })).toHaveAttribute("aria-pressed", "true");
  if (days === 7) click("7 ngày");
  expect(dialog.getByText(/đái tháo đường típ 2/)).toBeVisible();
  expect(dialog.getByText(/Giảm cân · Vận động nhẹ/)).toBeVisible();
  expect(dialog.getByText("1.806 kcal/ngày theo hồ sơ")).toBeVisible();
  expect(dialog.queryByRole("spinbutton")).not.toBeInTheDocument();
  expect(dialog.queryByText("Tùy chỉnh thêm")).not.toBeInTheDocument();
  enter(days === 7 ? "Ngày bắt đầu" : "Ngày thực đơn", "2026-12-29");
  click("Tạo thực đơn " + days + " ngày");
  await dialog.findByText("Đã lưu thực đơn cho " + days + " ngày");
  expect(generate).toHaveBeenCalledExactlyOnceWith("/api/meal-plans/generate",
    { date: "2026-12-29", days, profileVersion: savedProfile.version });
  const links = dialog.getAllByRole("link", { name: "Xem thực đơn" });
  expect(links).toHaveLength(days);
  expect(links.at(-1)).toHaveAttribute("href", "/thuc-don?date=" + addDays("2026-12-29", days - 1) + "&plan=" + days);
  fireEvent.click(links[0]);
  await screen.findByText("Cả ngày của bạn");
});

it("asks for a profile update when the server has no eligible energy estimate", async () => {
  const { generate } = openApp({ ...savedProfile, weightEnergy: null }, [], "/thuc-don?create=1");
  expect(await screen.findByRole("link", { name: "Mở hồ sơ dinh dưỡng" })).toHaveAttribute("href", "/ho-so");
  expect(screen.queryByRole("button", { name: "Tạo thực đơn 1 ngày" })).toBeNull();
  expect(generate).not.toHaveBeenCalled();
});

it("loads occupied dates from the catalog and includes the selected dish on the first day", async () => {
  const data = createDemoData();
  const dish: Food = {
    ...data.foods[0], id: "42", name: "Bí đỏ luộc", meals: ["lunch", "dinner"], role: "VEGGIE_DISH", nutritionBasis: "NHOM_RECIPE",
    catalogUse: "type2", type2ReferenceEligible: true, type2PlanEligible: true,
  };
  vi.spyOn(foodService, "search").mockResolvedValue({ content: [dish], total: 1, roles: ["VEGGIE_DISH"] });
  const { generate } = openApp(savedProfile, [data.plans[0]], "/mon-an", [dish, ...data.foods]);
  fireEvent.click(await screen.findByRole("button", { name: dish.name }));
  click("Thêm vào thực đơn");
  const date = addDays(localDate(), 1);
  expect(await screen.findByLabelText("Ngày thực đơn")).toHaveValue(date);
  click("7 ngày");
  expect(screen.getByRole("combobox", { name: /Món muốn có trong ngày đầu tiên/ })).toHaveValue(dish.id);
  click("Tạo thực đơn 7 ngày");
  await screen.findByText("Đã lưu thực đơn cho 7 ngày");
  expect(generate).toHaveBeenCalledExactlyOnceWith("/api/meal-plans/generate",
    { date, days: 7, profileVersion: savedProfile.version, includeDishId: dish.id });
});

it("protects the whole week when the last date is occupied", async () => {
  const plan = { ...createDemoData().plans[0], date: addDays(localDate(), 6) };
  const { generate } = openApp(savedProfile, [plan], "/thuc-don?create=1");
  await screen.findByRole("dialog", { name: "Tạo thực đơn" });
  click("7 ngày");
  expect(screen.getByRole("button", { name: "Tạo thực đơn 7 ngày" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Bắt đầu từ/ }));
  expect(screen.getByLabelText("Ngày bắt đầu")).toHaveValue(addDays(localDate(), 7));
  expect(generate).not.toHaveBeenCalled();
});

it("keeps a failed health entry editable and persists a successful entry to the health journal", async () => {
  const checkIn = vi
    .spyOn(activityService, "checkIn")
    .mockRejectedValueOnce(new Error("Chưa lưu số đo"))
    .mockImplementationOnce(async (entry) => ({
      ...entry,
      id: "saved-check-in",
    }));
  openApp({ ...createDemoData().profile, dateOfBirth: "1990-05-10" });
  await screen.findByRole("heading", { name: /Đường huyết hôm nay/ });
  enter("Đường huyết (mmol/L)", "6.4");
  enter("Cân nặng (kg)", "61");
  enter("Thời điểm đo", "Sau ăn 2 giờ");
  click("Lưu ghi nhận");
  expect(await screen.findByRole("alert")).toHaveTextContent("Chưa lưu số đo");
  expect(screen.getByLabelText("Đường huyết (mmol/L)")).toHaveValue(6.4);
  click("Lưu ghi nhận");
  await screen.findByText("Đã lưu ghi nhận sức khỏe hôm nay.");
  expect(checkIn).toHaveBeenLastCalledWith(
    expect.objectContaining({
      date: localDate(),
      glucose: 6.4,
      weight: 61,
      note: "Sau ăn 2 giờ",
    }),
  );
  expect(screen.getByLabelText("Đường huyết (mmol/L)")).toHaveValue(null);
  fireEvent.click(screen.getByRole("link", { name: /Xem nhật ký/ }));
  expect(
    await screen.findByRole("heading", { name: "Theo dõi sức khỏe" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Sau ăn 2 giờ")).toBeInTheDocument();
});

it("shows the saved health profile in settings and opens the existing editor", async () => {
  openApp(
    {
      ...createDemoData().profile,
      dateOfBirth: "1990-05-10",
      allergies: ["Sữa"],
      excludedFoods: ["thịt bò"],
    },
    [],
    "/cai-dat",
  );
  await screen.findByRole("heading", { name: /Hồ sơ sức khỏe · Phiên bản/ });
  expect(screen.getByRole("tab", { name: "Hồ sơ sức khỏe" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByText("Sữa")).toBeInTheDocument();
  expect(screen.getByText("thịt bò")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Tài khoản & bảo mật" }));
  expect(
    await screen.findByRole("heading", { name: "Đổi mật khẩu" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Hồ sơ sức khỏe" }));
  fireEvent.click(screen.getByRole("link", { name: "Chỉnh sửa" }));
  expect(await screen.findByLabelText("Ngày sinh")).toHaveValue("1990-05-10");
});

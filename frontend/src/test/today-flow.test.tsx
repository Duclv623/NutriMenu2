import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { createDemoData } from "../data/seed";
import { foodService } from "../features/catalog/services/foodService";
import { activityService } from "../features/activity/services/activityService";
import { AppRouter } from "../routes/AppRouter";
import { UserDataProvider } from "../store/UserDataProvider";
import { emptyUserData } from "../store/userDataCache";
import type { CheckIn, Food, Plan, Profile } from "../types";
import { profileService, type ProfileUpdate } from "../features/profile/services/profileService";
import { addDays, dateLabel, localDate } from "../utils";
import { mealPlanService } from "../features/meals/services/mealPlanService";
import { estimateWeightEnergy, demoPaceOption } from "../features/profile/services/weightManagement";

vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openApp(profile: Profile, plans: Plan[] = [], path = "/", foods?: Food[], checkIns: CheckIn[] = []) {
  const data = createDemoData();
  vi.spyOn(foodService, "list").mockResolvedValue(foods ?? data.foods);
  const save = vi.fn((next: ProfileUpdate) => {
    profile = { ...next, version: next.version + 1, energyFormula: next.acceptPercentageFormula
      ? "PERCENT_V2" : profile.energyFormula ?? "PERCENT_V2" };
    profile.weightEnergy = estimateWeightEnergy(profile);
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
      energyPolicyVersion: 2, energyTolerancePct: 3, minEnergyKcal: 1818.75, maxEnergyKcal: 1931.25,
      summary: { planned: { ...data.foods[0].nutrition, energyKcal: 1890 }, recorded: null,
        byMeal: { breakfast: { ...data.foods[0].nutrition, energyKcal: 378 } },
        itemCount: data.plans[0].items.length, recordedCount: 0 },
      profileVersion: profile.version, target: profile.weightEnergy?.targetKcal,
    }))));
  const shopping = vi.fn((url: string) => {
    const params = new URL(url, "http://test").searchParams;
    const date = params.get("fromDate");
    const one = params.get("toDate") === date;
    return Response.json({
      included: [{ id: "1", date }], missing: [], warnings: [], checked: [], originalChecked: [], pantry: [],
      total: 1, done: 0, remaining: 1, mealCount: 1, estimated: false, hasSource: false,
      groups: [{ section: "meat", label: "Thịt", rows: [{
        id: "server-row", name: "Thịt gà", section: "meat", unit: "g", basis: "raw", pantryKey: "i-42",
        purchaseAmount: one ? 317 : 642, rounded: false, bought: false, totalAmount: 301,
        parts: [{ date, key: "server-check", dish: "Gà luộc", amount: 301, bought: false, estimated: false }],
      }] }],
    });
  });
  const trends = vi.fn((url: string) => {
    const params = new URL(url, "http://test").searchParams;
    const days = Number(params.get("days"));
    return Response.json({
      days: Array.from({ length: days }, (_, i) => ({
        date: addDays(localDate(), i + 1 - days), planId: null, target: null, planned: null,
        recorded: null, recordedCount: 0, itemCount: 0,
      })),
      recordedDays: 2, completeDays: 1, average: days === 7 ? 1637 : 1521,
      signals: ["repeat"], repeatedDish: "Canh bí xanh", repeatedDays: 3,
    });
  });
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    if (url.startsWith("/api/meal-plans/trends?")) return trends(url);
    if (url.startsWith("/api/meal-plans/shopping-list?")) return shopping(url);
    if (url.startsWith("/api/meal-plans/generation-options?profileVersion=" + profile.version + "&date="))
      return Response.json({ ids: ["42"], conflicts: {} });
    if (url === "/api/meal-plans/generate") {
      return generate(url, JSON.parse(String(options.body)));
    }
    switch (url) {
      case "/api/me/profile/preview": {
        const input = JSON.parse(String(options.body));
        const draft = { ...input, age: 40 };
        const paces = ["GRADUAL", "MODERATE", "STRONG"] as const;
        return Response.json({ bmi: draft.weight * 10000 / draft.height ** 2,
          options: paces.map(pace => demoPaceOption(draft, pace)),
          legacyOptions: input.compareLegacy ? paces.map(pace => demoPaceOption({ ...draft, energyFormula: "FIXED_V1" }, pace)) : [] });
      }
      case "/api/me/profile":
        return options.method === "PUT"
          ? save(JSON.parse(String(options.body)))
          : Response.json(profile);
      case "/api/me/meal-logs": {
        const { key, completed } = JSON.parse(String(options.body));
        return log(key, completed);
      }
      case "/api/meal-plans":
        return Response.json(plans.map(plan => ({
          ...plan, summary: { planned: data.foods[0].nutrition, recorded: null, byMeal: {},
            itemCount: plan.items.length, recordedCount: plan.items.filter(item => item.completed).length },
        })));
      case "/api/meal-plans/capabilities":
        return Response.json({ generate: true, swap: true });
      case "/api/foods/preferences":
        return Response.json({ favorites: [], disliked: [] });
      case "/api/me/shopping-list":
      case "/api/me/pantry":
        return Response.json([]);
      case "/api/me/check-ins":
        return Response.json(checkIns);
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
  return { save, log, generate, shopping, trends };
}

const enter = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label, { exact: true }), {
    target: { value },
  });
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

it("displays the server's nutrition trends and refetches the selected interval", async () => {
  const { trends } = openApp({ ...createDemoData().profile, dateOfBirth: "1990-05-10" }, [], "/theo-doi");
  expect(await screen.findByText("1.637")).toBeVisible();
  expect(screen.getByText(/Canh bí xanh trong 3 ngày/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Khoảng thời gian biểu đồ dinh dưỡng"), { target: { value: "14" } });
  expect(await screen.findByText("1.521")).toBeVisible();
  expect(trends).toHaveBeenLastCalledWith("/api/meal-plans/trends?toDate=" + localDate() + "&days=14");
});

it("renders server quantities and reloads when the shopping range, completion filter or checks change", async () => {
  const data = createDemoData();
  const save = vi.spyOn(activityService, "shopping").mockResolvedValue();
  const { shopping } = openApp(data.profile, [], "/mua-sam?date=2026-12-31");
  expect(await screen.findByText("317 g")).toBeVisible();
  expect(foodService.list).not.toHaveBeenCalled();
  click("3 ngày");
  expect(await screen.findByText("642 g")).toBeVisible();
  expect(shopping).toHaveBeenLastCalledWith("/api/meal-plans/shopping-list?fromDate=2026-12-31&toDate=2027-01-02&includeCompleted=false");
  fireEvent.click(screen.getByRole("checkbox", { name: "Tính cả bữa đã ăn" }));
  fireEvent.click(await screen.findByRole("checkbox", { name: "Thịt gà" }));
  await vi.waitFor(() => expect(shopping).toHaveBeenCalledTimes(4));
  expect(shopping).toHaveBeenLastCalledWith(expect.stringContaining("includeCompleted=true"));
  expect(save).toHaveBeenCalledWith(["server-check"]);
});

it("keeps outstanding ingredients when the shopping or pantry request fails", async () => {
  const data = createDemoData();
  const stock = vi.spyOn(activityService, "setPantry").mockRejectedValue(new Error("Lỗi lưu trong bếp"));
  vi.spyOn(activityService, "shopping").mockRejectedValue(new Error("Lỗi lưu đã mua"));
  openApp(data.profile, data.plans, "/mua-sam", data.foods);
  const chicken = await screen.findByRole("checkbox", {name:"Thịt gà"});
  fireEvent.click(chicken);
  expect(await screen.findByText(/Lỗi lưu đã mua/)).toBeInTheDocument();
  expect(chicken).not.toBeChecked();
  click("Tôi đã có sẵn Thịt gà");
  expect(await screen.findByText(/Lỗi lưu trong bếp/)).toBeInTheDocument();
  expect(stock).toHaveBeenCalledWith(expect.objectContaining({name:"Thịt gà"}),true);
  expect(chicken).toBeInTheDocument();
});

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
  await screen.findByText(/kcal\/ngày theo mục tiêu/);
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
  const getCheckIns = vi.spyOn(activityService, "getCheckIns");
  const data = createDemoData();
  const plan = { ...data.plans[0], items: data.plans[0].items.slice(0, 2) };
  const { log } = openApp({ ...data.profile, dateOfBirth: "1990-05-10" }, [
    plan,
  ]);
  const next = (
    await screen.findByRole("heading", { name: "Món tiếp theo" })
  ).closest("section")!;
  expect(screen.getByRole("region", { name: "Dinh dưỡng hôm nay" })).toBeVisible();
  expect(screen.queryByText(/đường huyết/i)).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Thời điểm đo")).not.toBeInTheDocument();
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
  expect(getCheckIns).not.toHaveBeenCalled();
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
  const pace = await screen.findByRole("radio", { name: /Nhanh hơn.*1\.765 kcal\/ngày.*khoảng 20 tuần/ });
  expect(screen.getByRole("radio", { name: /Dần dần.*1\.985 kcal\/ngày.*khoảng 40 tuần/ })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: /Vừa phải.*1\.875 kcal\/ngày.*khoảng 27 tuần/ })).toBeChecked();
  fireEvent.click(pace);
  expect(screen.getByText("1.765 kcal/ngày theo mục tiêu")).toBeInTheDocument();
  click("Lưu hồ sơ");
  await vi.waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ weightPace: "STRONG" })));
  await screen.findByText("Hồ sơ đã được lưu");
  fireEvent.click(screen.getByRole("radio", { name: /Duy trì cân nặng/ }));
  expect(screen.queryByRole("radio", { name: /Nhanh hơn/ })).not.toBeInTheDocument();
  expect(await screen.findByText("2.206 kcal/ngày theo mục tiêu")).toBeInTheDocument();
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
  fireEvent.click(screen.getByRole("radio", { name: "Không" }));
  const moderate = await screen.findByRole("radio", { name: /Vừa phải.*kcal\/ngày.*75 kg sau khoảng 25 tuần/ });
  expect(moderate).toBeChecked();
  expect(moderate.closest("label")).toHaveTextContent("+221 kcal/ngày · 10%");
  enter("Cân nặng mục tiêu (kg)", "72");
  expect(await screen.findByRole("radio", { name: /72 kg sau khoảng 10 tuần/ })).toBeChecked();
  click("Tiếp tục");
  await screen.findByText("Dự kiến đạt 72 kg sau khoảng 10 tuần.");
});

const savedProfile = {
  ...createDemoData().profile, dateOfBirth: "1986-05-10", goal: "lose", age: 40,
  gender: "male", height: 169, weight: 70, targetWeight: 62,
  weightEnergy: { bmrKcal: 1604, maintenanceKcal: 2206, targetKcal: 1875 },
};

it("compares both calculations and upgrades only on explicit save", async () => {
  const { save } = openApp({ ...savedProfile, energyFormula: "FIXED_V1",
    weightEnergy: { ...savedProfile.weightEnergy, targetKcal: 1806 } }, [], "/ho-so");
  await screen.findByText(/Theo tỷ lệ mới.*1\.875/);
  expect(screen.getByText("1.806 kcal/ngày theo mục tiêu")).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đồng ý áp dụng cách tính/ }));
  await screen.findByText("1.875 kcal/ngày theo mục tiêu");
  expect(save).not.toHaveBeenCalled();
  click("Lưu hồ sơ");
  await screen.findByText("Hồ sơ đã được lưu");
  expect(save.mock.calls[0][0]).toMatchObject({ acceptPercentageFormula: true });
  expect(save.mock.calls[0][0]).not.toHaveProperty("weightEnergy");
  expect(screen.queryByText(/Mức hiện tại theo cách tính cũ/)).toBeNull();
});

it("shows the actual capped percent and disables an out-of-range pace", async () => {
  openApp({ ...savedProfile, weight: 100, activityLevel: "active" }, [], "/ho-so");
  expect(await screen.findByText(/giới hạn 500 kcal.*14,4%/)).toBeVisible();
  enter("Chiều cao (cm)", "145");
  enter("Cân nặng hiện tại (kg)", "47");
  enter("Cân nặng mục tiêu (kg)", "44");
  fireEvent.click(screen.getByRole("radio", { name: /Ít vận động/ }));
  expect(await screen.findByRole("radio", { name: /Nhanh hơn.*ngoài phạm vi/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Lưu hồ sơ" })).toBeDisabled();
  fireEvent.click(screen.getByRole("radio", { name: /Dần dần/ }));
  expect(screen.getByRole("button", { name: "Lưu hồ sơ" })).toBeEnabled();
});

it("clears the previous estimate when preview fails and waits for a successful retry", async () => {
  const preview = vi.spyOn(profileService, "preview");
  const { save } = openApp(savedProfile, [], "/ho-so");
  await screen.findByRole("radio", { name: /Vừa phải.*1\.875/ });
  preview.mockRejectedValueOnce(new Error("Không tải được ước tính."));
  enter("Cân nặng hiện tại (kg)", "68.8");
  await screen.findByText(/Không tải được ước tính/);
  expect(screen.queryByText(/kcal\/ngày theo mục tiêu/)).toBeNull();
  expect(screen.getByRole("button", { name: "Lưu hồ sơ" })).toBeDisabled();
  click("Thử lại");
  await screen.findByText("1.856 kcal/ngày theo mục tiêu");
  expect(screen.getByRole("button", { name: "Lưu hồ sơ" })).toBeEnabled();
  expect(save).not.toHaveBeenCalled();
});

it("lets a user save before expert review and releases a gain preview after confirmation", async () => {
  const { save } = openApp({ ...savedProfile, goal: "gain", targetWeight: 75, weightEnergy: null }, [], "/ho-so");
  fireEvent.click(await screen.findByRole("radio", { name: "Có" }));
  await screen.findByText(/Hãy trao đổi với bác sĩ.*xác nhận/);
  expect(screen.queryByText(/kcal\/ngày theo mục tiêu/)).toBeNull();
  click("Lưu hồ sơ");
  await screen.findByText("Hồ sơ đã được lưu");
  expect(save.mock.calls[0][0]).toMatchObject({ unintentionalWeightLoss: true, gainReviewConfirmed: false });
  fireEvent.click(screen.getByRole("checkbox", { name: /Tôi đã trao đổi/ }));
  await screen.findByText("2.427 kcal/ngày theo mục tiêu");
  click("Lưu hồ sơ");
  await screen.findByText("Hồ sơ đã được lưu");
  expect(save.mock.calls[1][0].gainReviewConfirmed).toBe(true);
});

it("takes the last weigh-in to a preview and only restarts the review on save", async () => {
  const today = localDate();
  const checkIns = [70, 72, 70, 68.8].map((weight, i) => ({
    id: String(i), date: addDays(today, [-28, -27, -1, 0][i]), weight, note: "",
  }));
  const { save } = openApp({ ...savedProfile, energyReviewStartedOn: addDays(today, -28) }, [],
    "/theo-doi", undefined, checkIns);
  await screen.findByText(/Cần xem lại mục tiêu/);
  expect(screen.getByText(/Giảm 1,6 kg/)).toBeVisible();
  fireEvent.click(screen.getByRole("link", { name: /Xem trước với cân nặng gần nhất/ }));
  await screen.findByText("1.856 kcal/ngày theo mục tiêu");
  expect(save).not.toHaveBeenCalled();
  click("Lưu hồ sơ");
  await screen.findByText("Hồ sơ đã được lưu");
  expect(save.mock.calls[0][0]).toMatchObject({ weight: 68.8, restartEnergyReview: true });
});

it.each([1, 7])("creates %i days using only dates and the saved profile version", async days => {
  const { generate } = openApp(savedProfile, [], "/thuc-don?create=1");
  const dialog = within(await screen.findByRole("dialog", { name: "Tạo thực đơn" }));
  expect(dialog.getByRole("button", { name: "1 ngày" })).toHaveAttribute("aria-pressed", "true");
  if (days === 7) click("7 ngày");
  expect(dialog.getByText(/đái tháo đường típ 2/)).toBeVisible();
  expect(dialog.getByText(/Giảm cân · Vận động nhẹ/)).toBeVisible();
  expect(dialog.getByText("1.875 kcal/ngày theo hồ sơ")).toBeVisible();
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
  expect(screen.queryByText(/Tổng dự kiến|1\.890 kcal \(\+0,8%\)/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Đánh giá thực đơn" })).toBeNull();
  expect(screen.getByText("Carbs", { selector: "dt" })).toBeVisible();
  expect(screen.queryByText(/Khoảng khi tạo thực đơn/)).toBeNull();
  expect(screen.getByText("Mục tiêu năng lượng").nextElementSibling).toHaveTextContent("1.875 kcal");
  expect(screen.getByRole("button", { name: "Chi tiết dinh dưỡng" })).toBeVisible();
  expect(screen.getByText("· 20%")).toBeVisible();
});

it("keeps swaps and meal logging available without lock or skip controls", async () => {
  const base = createDemoData().plans[0];
  const item = { ...base.items[0], id: "25", completed: false };
  const plan: Plan = { ...base, id: "42", planningMode: "COMBINED_TYPE2", items: [item] };
  openApp(savedProfile, [plan], "/thuc-don");
  const swap = await screen.findByRole("button", { name: "Đổi món / khẩu phần" });
  expect(swap).toBeEnabled();
  expect(screen.queryByRole("button", { name: /^(Giữ|Bỏ giữ) / })).toBeNull();
  expect(screen.queryByText(/Tùy chọn món|Bỏ qua món/)).toBeNull();

  const fetchStatus = vi.spyOn(globalThis, "fetch");
  for (const completed of [true, false]) {
    fetchStatus.mockImplementationOnce(async () => {
      item.completed = completed;
      return new Response(null, { status: 204 });
    });
    click(completed ? "Ghi nhận đã ăn" : "Đã ăn");
    expect(await screen.findByRole("button", { name: completed ? "Đã ăn" : "Ghi nhận đã ăn" })).toBeEnabled();
    expect(fetchStatus).toHaveBeenCalledWith(
      "/api/meal-plans/tools/users/me/meal-plans/42/items/25/status",
      expect.objectContaining({ method: "PATCH", body: JSON.stringify({ status: completed ? "COMPLETED" : "PLANNED" }) }),
    );
    expect(swap).toHaveProperty("disabled", completed);
  }
});

it("respects saved restrictions without showing old item controls", async () => {
  const base = createDemoData().plans[0];
  const plan: Plan = {
    ...base, planningMode: "COMBINED_TYPE2",
    items: [{ ...base.items[0], locked: true }, base.items[1]],
    skippedItems: [base.items[2]],
  };
  openApp(savedProfile, [plan], "/thuc-don");
  expect(await screen.findByText(/Thực đơn cũ có món đã bỏ qua/)).toBeVisible();
  expect(screen.queryByRole("button", { name: /^(Giữ |Bỏ giữ |Khôi phục)/ })).toBeNull();
  expect(screen.queryByText(/Tùy chọn món|Bỏ qua món|Món đã bỏ qua/)).toBeNull();
  const swaps = screen.getAllByRole("button", { name: "Đổi món / khẩu phần" });
  expect(swaps).toHaveLength(2);
  expect(swaps.filter(button => !button.hasAttribute("disabled"))).toHaveLength(1);
});

it("opens a rated plan's nutrition in one click and retries a failed request", async () => {
  const plan = { ...createDemoData().plans[0], id: "42", date: localDate(), rating: 4 };
  openApp(savedProfile, [plan], "/thuc-don");
  const details = await screen.findByRole("button", { name: "Chi tiết dinh dưỡng" });
  expect(screen.queryByRole("button", { name: /Sửa đánh giá/ })).toBeNull();
  const fetchDetails = vi.fn()
    .mockResolvedValueOnce(Response.json({ actualCaloriesKcal: 1890, actualNetCarbG: 225.3, actualTotalGl: 0 }))
    .mockResolvedValueOnce(Response.json({ message: "Lỗi tải số liệu" }, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ actualCholesterolMg: 145 }));
  vi.stubGlobal("fetch", fetchDetails);
  fireEvent.click(details);
  const dialog = within(screen.getByRole("dialog", { name: "Chi tiết dinh dưỡng" }));
  expect(await dialog.findByText("225,3 g")).toBeVisible();
  expect(dialog.getByText("GL").nextElementSibling).toHaveTextContent(/^0$/);
  expect(dialog.queryByRole("button", { name: "Xem số liệu" })).toBeNull();
  expect(fetchDetails).toHaveBeenCalledExactlyOnceWith(
    "/api/meal-plans/tools/users/me/meal-plans/42", expect.objectContaining({ method: "GET" }),
  );
  fireEvent.click(dialog.getByRole("button", { name: "Đóng" }));
  fireEvent.click(details);
  await screen.findByText("Lỗi tải số liệu");
  click("Thử lại");
  expect(await screen.findByText("145 mg")).toBeVisible();
});

it("asks for a profile update when the server has no eligible energy estimate", async () => {
  const { generate } = openApp({ ...savedProfile, weightEnergy: null }, [], "/thuc-don?create=1");
  expect(await screen.findByRole("link", { name: "Mở hồ sơ dinh dưỡng" })).toHaveAttribute("href", "/ho-so");
  expect(screen.queryByRole("button", { name: "Tạo thực đơn 1 ngày" })).toBeNull();
  expect(generate).not.toHaveBeenCalled();
});

it("shows GI and GL zeros for a planned half serving of boiled chicken eggs", async () => {
  const data = createDemoData();
  const egg: Food = { ...data.foods[0], name: "Trứng gà luộc", role: "PROTEIN_DISH", catalogUse: "estimate",
    nutritionBasis: "INGREDIENT_SUM_PER_SERVING", estimatedGi: 0, glycemicLoad: 0, cholesterolMg: 399.5 };
  const plan: Plan = { ...data.plans[0], date: localDate(), planningMode: "COMBINED_TYPE2",
    items: [{ ...data.plans[0].items[0], meal: "lunch", dishId: egg.id, servingMultiplier: 0.5,
      nutrition: egg.nutrition, glycemicLoad: 0, cholesterolMg: 199.75 }] };
  openApp(savedProfile, [plan], "/thuc-don", [egg]);
  expect(await screen.findByText(/GI 0 \(quy ước\).*GL ước tính 0/)).toBeVisible();
  click(egg.name);
  const detail = within(screen.getByRole("dialog", { name: "Chi tiết món ăn" }));
  const portion = detail.getByText("Khẩu phần trong thực đơn");
  fireEvent.click(portion);
  const planned = within(portion.closest("details")!);
  expect(planned.getByText("GL").nextElementSibling).toHaveTextContent(/^0$/);
  expect(planned.getByText("Cholesterol").nextElementSibling).toHaveTextContent(/^199,8 mg$/);
  const standard = within(detail.getByText("Dinh dưỡng mỗi khẩu phần").closest("section")!);
  expect(standard.getByText("Cholesterol").nextElementSibling).toHaveTextContent(/^399,5 mg$/);
});

it("loads occupied dates from the catalog and includes the selected dish on the first day", async () => {
  const data = createDemoData();
  const dish: Food = {
    ...data.foods[0], id: "42", name: "Bí đỏ luộc", meals: ["lunch", "dinner"], role: "VEGGIE_DISH", nutritionBasis: "NHOM_RECIPE",
    catalogUse: "type2", type2ReferenceEligible: true, type2PlanEligible: true,
  };
  vi.spyOn(foodService, "search").mockResolvedValue({ content: [dish], total: 1, roles: ["VEGGIE_DISH"] });
  vi.spyOn(foodService, "preferences").mockResolvedValue({ favorites: [], disliked: [dish.id] });
  const notOffered = { ...dish, id: "43", name: "Bí đỏ hấp" };
  const { generate } = openApp(savedProfile, [data.plans[0]], "/mon-an", [dish, notOffered, ...data.foods]);
  fireEvent.click(await screen.findByRole("button", { name: dish.name }));
  click("Thêm vào thực đơn");
  const date = addDays(localDate(), 1);
  expect(await screen.findByLabelText("Ngày thực đơn")).toHaveValue(date);
  click("7 ngày");
  const choices = await screen.findByRole("combobox", { name: /Món muốn có trong ngày đầu tiên/ });
  expect(choices).toHaveValue(dish.id);
  expect(screen.getByText(/Lựa chọn lần này sẽ giữ nguyên sở thích/)).toBeVisible();
  expect(within(choices).queryByText(notOffered.name)).toBeNull();
  click("Tạo thực đơn 7 ngày");
  await screen.findByText("Đã lưu thực đơn cho 7 ngày");
  expect(generate).toHaveBeenCalledExactlyOnceWith("/api/meal-plans/generate",
    { date, days: 7, profileVersion: savedProfile.version, includeDishId: dish.id });
});

it("ignores stale dates and requires a deliberate choice when a pinned dish repeats", async () => {
  const data = createDemoData();
  const dish: Food = { ...data.foods[0], id: "42", name: "Gà luộc", meals: ["lunch", "dinner"],
    role: "PROTEIN_DISH", nutritionBasis: "NHOM_RECIPE", catalogUse: "type2",
    type2ReferenceEligible: true, type2PlanEligible: true };
  vi.spyOn(foodService, "search").mockResolvedValue({ content: [dish], total: 1, roles: ["PROTEIN_DISH"] });
  vi.spyOn(foodService, "preferences").mockResolvedValue({ favorites: [], disliked: [] });
  type Options = Awaited<ReturnType<typeof mealPlanService.generationOptions>>;
  let resolveStale!: (value: Options) => void;
  const pending = new Promise<Options>(resolve => { resolveStale = resolve; });
  const options = vi.spyOn(mealPlanService, "generationOptions")
    .mockResolvedValueOnce({ ids: ["42"], conflicts: {} })
    .mockReturnValueOnce(pending)
    .mockResolvedValue({ ids: [], conflicts: { "42": addDays(localDate(), 4) } });
  const { generate } = openApp(savedProfile, [], "/mon-an", [dish, ...data.foods]);
  fireEvent.click(await screen.findByRole("button", { name: dish.name }));
  click("Thêm vào thực đơn");
  expect(await screen.findByRole("combobox", { name: /Món muốn có/ })).toHaveValue("42");
  const input = screen.getByLabelText("Ngày thực đơn");
  fireEvent.change(input, { target: { value: addDays(localDate(), 1) } });
  fireEvent.change(input, { target: { value: addDays(localDate(), 2) } });
  expect(options.mock.calls.at(-1)?.[1]).toBe(addDays(localDate(), 2));
  expect(options.mock.calls.at(-2)?.[2].aborted).toBe(true);
  resolveStale({ ids: ["42"], conflicts: {} });
  const warning = await screen.findByText(/Món đã chọn đã có/);
  expect(warning).toHaveTextContent(dateLabel(addDays(localDate(), 4)));
  expect(screen.getByRole("button", { name: "Tạo thực đơn 1 ngày" })).toBeDisabled();
  expect(generate).not.toHaveBeenCalled();
  click("Bỏ lựa chọn");
  expect(screen.getByRole("button", { name: "Tạo thực đơn 1 ngày" })).toBeEnabled();
});

it("confirms only the chosen day and dish, with eaten and scheduled dates shown separately", async () => {
  const data = createDemoData();
  const dish: Food = { ...data.foods[0], id: "42", name: "Gà luộc", meals: ["lunch", "dinner"],
    role: "PROTEIN_DISH", nutritionBasis: "NHOM_RECIPE", catalogUse: "type2",
    type2ReferenceEligible: true, type2PlanEligible: true };
  vi.spyOn(foodService, "search").mockResolvedValue({ content: [dish], total: 1, roles: ["PROTEIN_DISH"] });
  vi.spyOn(foodService, "preferences").mockResolvedValue({ favorites: ["42"], disliked: [] });
  const date = localDate();
  const occurrences = [{ date: addDays(date, -1), completed: true }, { date: addDays(date, 2), completed: false }];
  const repeat = { date, dishId: "42", occurrences };
  vi.spyOn(mealPlanService, "generationOptions").mockResolvedValue({
    ids: [], conflicts: { "42": occurrences[0].date }, repeats: { "42": repeat },
  });
  const { generate } = openApp(savedProfile, [], "/mon-an", [dish, ...data.foods]);
  fireEvent.click(await screen.findByRole("button", { name: dish.name }));
  click("Thêm vào thực đơn");
  const notice = await screen.findByLabelText("Xác nhận ăn lại");
  expect(notice).toHaveTextContent(/Đã ăn .*Có trong thực đơn/);
  for (const row of occurrences) expect(notice).toHaveTextContent(
    dateLabel(row.date, { day: "2-digit", month: "2-digit", year: "numeric" }));
  expect(screen.getByRole("button", { name: "Tạo thực đơn 1 ngày" })).toBeDisabled();
  click("Chọn món khác");
  const select = screen.getByRole("combobox", { name: /Món muốn có/ });
  expect(select).toHaveValue("");
  expect(generate).not.toHaveBeenCalled();
  fireEvent.change(select, { target: { value: "42" } });
  click("Vẫn chọn món này");
  click("Tạo thực đơn 1 ngày");
  await screen.findByText("Đã lưu thực đơn cho 1 ngày");
  expect(generate).toHaveBeenCalledExactlyOnceWith("/api/meal-plans/generate",
    { date, days: 1, profileVersion: savedProfile.version, includeDishId: dish.id, repeatConfirmation: repeat });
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

it("keeps the empty dashboard focused on planning and allows optional glucose entries in the journal", async () => {
  const getCheckIns = vi.spyOn(activityService, "getCheckIns");
  const checkIn = vi
    .spyOn(activityService, "checkIn")
    .mockRejectedValueOnce(new Error("Chưa lưu số đo"))
    .mockImplementationOnce(async (entry) => ({
      ...entry,
      id: "saved-check-in",
    }));
  openApp({ ...createDemoData().profile, dateOfBirth: "1990-05-10" });
  await screen.findByRole("link", { name: "Tạo thực đơn hôm nay" });
  expect(screen.queryByText(/đường huyết/i)).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Cân nặng (kg)")).not.toBeInTheDocument();
  expect(getCheckIns).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("link", { name: "Theo dõi sức khỏe" }));
  await screen.findByRole("heading", { name: "Theo dõi sức khỏe" });
  expect(getCheckIns).toHaveBeenCalledTimes(1);
  click("Thêm ghi nhận");
  const glucoseLabel = "Đường huyết (mmol/L) · không bắt buộc";
  expect(screen.getByLabelText(glucoseLabel)).not.toBeRequired();
  enter(glucoseLabel, "6.4");
  enter("Cân nặng (kg)", "61");
  enter("Ghi chú", "Sau ăn 2 giờ");
  click("Lưu ghi nhận");
  expect(await screen.findByRole("alert")).toHaveTextContent("Chưa lưu số đo");
  expect(screen.getByLabelText(glucoseLabel)).toHaveValue(6.4);
  click("Lưu ghi nhận");
  await screen.findByText("Đã thêm ghi nhận sức khỏe.");
  expect(checkIn).toHaveBeenLastCalledWith(
    expect.objectContaining({
      date: localDate(),
      glucose: 6.4,
      weight: 61,
      note: "Sau ăn 2 giờ",
    }),
  );
  const journal = within(screen.getByRole("table", { name: "Nhật ký ghi nhận sức khỏe" }));
  expect(journal.getByText("6,4 mmol/L")).toBeInTheDocument();
  expect(journal.getByText("Sau ăn 2 giờ")).toBeInTheDocument();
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
  await screen.findByRole("heading", { name: "Hồ sơ sức khỏe" });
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
  expect(screen.queryByText(/phiên bản/i)).not.toBeInTheDocument();
});

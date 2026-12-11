import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { createDemoData } from "../data/seed";
import { foodService } from "../features/catalog/services/foodService";
import { activityService } from "../features/activity/services/activityService";
import { AppRouter } from "../routes/AppRouter";
import { UserDataProvider } from "../store/UserDataProvider";
import { emptyUserData } from "../store/userDataCache";
import type { Plan, Profile } from "../types";
import { localDate } from "../utils";

vi.mock("../lib/config", () => ({ API_MODE: "api", RAG_ENABLED: true }));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function openApp(profile: Profile, plans: Plan[] = [], path = "/") {
  const data = createDemoData();
  vi.spyOn(foodService, "list").mockResolvedValue(data.foods);
  const save = vi.fn((next: Profile) => {
    profile = { ...next, version: next.version + 1 };
    return Response.json(profile);
  });
  const log = vi.fn((key: string, completed: boolean) => {
    for (const plan of plans) {
      const item = plan.items.find((item) => plan.id + ":" + item.id === key);
      if (item) item.completed = completed;
    }
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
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
  return { save, log };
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
      version: 0,
    }),
  );
  fireEvent.click(screen.getByRole("link", { name: "Tạo thực đơn hôm nay" }));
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

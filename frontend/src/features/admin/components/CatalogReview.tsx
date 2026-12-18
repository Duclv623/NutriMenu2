import { useEffect, useState } from "react";
import { Alert, Button, Loading, Modal } from "../../../components/common/ui";
import { ActionForm, serviceLabel } from "../../../components/common/ServiceAction";
import { usePageQuery, queryNumber, queryChoice } from "../../../lib/usePageQuery";
import { json, request } from "../../../lib/api";
import { serviceAction } from "../../../lib/serviceActions";
import { useApp } from "../../../store/UserDataProvider";
import type { Dish } from "../../catalog/services/foodService";

const endpoint = "/admin/catalog/admin/dishes";
const labels = {
  reserve: "Ẩn khỏi danh mục",
  lookup: "Chỉ tra cứu",
  estimate: "Gợi ý theo số liệu ước tính",
  type2: "Đã duyệt cho típ 2",
};
type Usage = keyof typeof labels;
type Row = {
  id: number;
  nameVi: string;
  code: string;
  catalogUse: Usage;
  active: boolean;
  eligibleForType2: boolean;
  supportsEstimates: boolean;
  recipeLocked: boolean;
};
type Page = { content: Row[]; total: number };
const size = 12;

function RecipeDialog({ row, copy, close, saved }: {
  row: Row;
  copy: boolean;
  close: () => void;
  saved: () => void;
}) {
  const [dish, setDish] = useState<Dish>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void request<Dish>(endpoint + "/" + row.id, { signal: controller.signal })
      .then((detail) => {
        if (controller.signal.aborted) return;
        if (!copy && detail.recipeLocked) {
          setError("Công thức nguồn chỉ cho phép sao chép.");
        } else {
          setDish(detail);
        }
      })
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [row.id, copy]);

  const chooseMeal = dish && dish.mealSlots.length > 1 &&
    dish.mealSlots.some((slot) => slot === "BREAKFAST" || slot === "SNACK");
  return (
    <Modal wide title={copy ? "Sao chép thành món mới" : "Sửa công thức"} onClose={close}>
      {error ? <Alert error>{error}</Alert> : !dish ? <Loading /> : (
        <ActionForm
          action={copy ? serviceAction("catalog", "POST", "admin/dishes")
            : serviceAction("catalog", "PUT", "admin/dishes/{id}")}
          fixed={copy ? {} : { "{id}": String(dish.id) }}
          initial={{
            code: copy ? "" : dish.code,
            nameVi: copy ? dish.nameVi + " (bản sao)" : dish.nameVi,
            cookingMethod: dish.cookingMethod === "AS_TESTED" ? "" : dish.cookingMethod ?? "",
            dishRole: dish.role,
            mealSlots: chooseMeal ? [] : dish.mealSlots,
            minServingScaledX2: String(dish.minServingScaledX2 / 2),
            maxServingScaledX2: String(dish.maxServingScaledX2 / 2),
            stepServingScaledX2: String(dish.stepServingScaledX2 / 2),
            householdUnitLabel: dish.householdUnitLabel,
            imageUrl: dish.imageUrl ?? "",
            diabeticCookingTip: dish.diabeticCookingTip ?? "",
            preparationSteps: dish.preparationGuideKind === "method_based" ? "" : dish.preparationSteps.join("\n"),
            recipeItems: dish.recipeBreakdown.length ? dish.recipeBreakdown.map((item) => ({
              ingredientId: String(item.ingredientId),
              ingredientNameVi: item.ingredientNameVi,
              rawWeightG: String(item.rawWeightG ?? ""),
              isMainIngredient: item.mainIngredient ?? item.isMainIngredient ?? false,
            })) : [{ ingredientId: "", rawWeightG: "", isMainIngredient: false }],
          }}
          description={<><p className="fineprint">
            {copy && <>Món gốc <strong>{dish.nameVi} ({dish.code})</strong> sẽ được giữ nguyên.
              Nhập mã mới để lưu bản sao ở chế độ “Chỉ tra cứu”. </>}
            Kiểm tra khối lượng sống cho một khẩu phần và các bước nấu.
            Dinh dưỡng sẽ được tính lại theo nguyên liệu và hệ số chế biến.
          </p>
            {chooseMeal && <Alert>
              Bữa của món gốc gồm {dish.mealSlots.map(serviceLabel).join(", ")}.
              Hãy chọn lại một bữa hoặc chọn cả trưa và tối cho công thức mới.
            </Alert>}
          </>}
          submitLabel={copy ? "Lưu bản sao" : "Lưu công thức"}
          onSuccess={saved}
        />
      )}
    </Modal>
  );
}

export function CatalogReview({ recipesOnly = false }: { recipesOnly?: boolean }) {
  const { reload, toast } = useApp();
  const { params, change } = usePageQuery();
  const keyword = (params.get("q") ?? "").slice(0, 200);
  const usage = queryChoice(params.get("usage"), Object.keys(labels), "all");
  const page = queryNumber(params.get("page"), 100000) - 1;
  const setPage = (index: number, mode: "push" | "replace" = "push") =>
    change({ page: index ? index + 1 : null }, mode);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Page>();
  const [saving, setSaving] = useState(false);
  const current = data?.content.find(row => String(row.id) === params.get("edit"));
  const editing = current && { row: current, copy: params.get("copy") === "1" };
  function setEditing(value?: { row: Row; copy: boolean }) {
    change({ edit: value?.row.id ?? null, copy: value?.copy ? 1 : null }, value ? "push" : "close");
  }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(
      async () => {
        const query = new URLSearchParams({
          keyword: keyword.trim(),
          usage,
          page: String(page),
          size: String(size),
        });
        try {
          const result = await request<Page>(endpoint + "?" + query, {
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          setData(result);
          if (!result.content.length && page > 0)
            setPage(Math.max(0, Math.ceil(result.total / size) - 1), "replace");
        } catch (failure) {
          if (!controller.signal.aborted) {
            setData(undefined);
            setError((failure as Error).message);
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      keyword ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [keyword, usage, page, revision]);

  async function save(row: Row, catalogUse?: Usage) {
    setSaving(true);
    setError("");
    try {
      const action = catalogUse ? "classification" : "status";
      await request(endpoint + "/" + row.id + "/" + action, {
        method: "PATCH",
        body: json(catalogUse ? { catalogUse } : { isActive: !row.active }),
      });
      setRevision((value) => value + 1);
      toast("Đã cập nhật " + row.nameVi + ".");
      await reload(true).catch(() =>
        toast("Đã lưu. Hãy tải lại để đồng bộ danh mục."),
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const pages = Math.ceil((data?.total ?? 0) / size);
  return (
    <div className="stack">
      <p className="fineprint">
        Công thức nguồn được giữ nguyên. Chọn “Sao chép” để tạo món có thể chỉnh sửa.
        {!recipesOnly && " Món cần được bật và có phân loại khác “Ẩn khỏi danh mục” để hiện trong thư viện."}
      </p>
      {editing && <RecipeDialog {...editing} close={() => setEditing(undefined)} saved={() => {
        setEditing(undefined);
        setRevision((value) => value + 1);
        toast(editing.copy ? "Đã lưu bản sao ở chế độ chỉ tra cứu." : "Đã cập nhật công thức.");
      }} />}
      <label>
        Tên hoặc mã món
        <input
          type="search"
          value={keyword}
          maxLength={200}
          onChange={(event) => {
            change({ q: event.target.value, page: null }, "replace");
          }}
        />
      </label>
      <label>
        Phân loại
        <select
          value={usage}
          onChange={(event) => {
            change({ usage: event.target.value === "all" ? null : event.target.value, page: null });
          }}
        >
          <option value="all">Tất cả món chung</option>
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <Alert error>
          {error}{" "}
          <Button onClick={() => setRevision((n) => n + 1)}>Tải lại</Button>
        </Alert>
      )}
      {loading ? (
        <Loading />
      ) : (
        data && (
          <>
            <p role="status">{data.total} kết quả</p>
            {!!data.content.length && (
              <div
                className="table-wrap"
                role="region"
                aria-label="Duyệt danh mục"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>Món ăn</th>
                      <th>Công thức</th>
                      {!recipesOnly && <><th>Phân loại</th><th>Hoạt động</th></>}
                    </tr>
                  </thead>
                  <tbody>
                    {data.content.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">
                          {row.nameVi}
                          <br />
                          <small>
                            {row.code} · ID {row.id}
                            {row.recipeLocked && " · Món nguồn"}
                          </small>
                        </th>
                        <td>
                          <div className="actions">
                            {!row.recipeLocked && (
                              <Button variant="secondary" disabled={saving}
                                onClick={() => setEditing({ row, copy: false })}>
                                Sửa
                              </Button>
                            )}
                            <Button variant="secondary" disabled={saving}
                              onClick={() => setEditing({ row, copy: true })}>
                              Sao chép
                            </Button>
                          </div>
                        </td>
                        {!recipesOnly && <>
                        <td>
                          <select
                            aria-label={"Phân loại " + row.nameVi}
                            disabled={saving}
                            value={row.catalogUse}
                            onChange={(event) =>
                              void save(row, event.target.value as Usage)
                            }
                          >
                            {Object.entries(labels).map(([key, label]) => (
                              <option
                                key={key}
                                value={key}
                                disabled={
                                  (key === "type2" && !row.eligibleForType2) || (key === "estimate" && !row.supportsEstimates)
                                }
                              >
                                {label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <Button
                            variant="secondary"
                            disabled={saving}
                            onClick={() => void save(row)}
                          >
                            {row.active ? "Tạm tắt" : "Bật lại"}
                          </Button>
                        </td>
                        </>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {pages > 1 && (
              <div className="pagination">
                <button
                  disabled={saving || page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  Trang trước
                </button>
                <span>
                  Trang {page + 1} / {pages}
                </span>
                <button
                  disabled={saving || page + 1 >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  Trang sau
                </button>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

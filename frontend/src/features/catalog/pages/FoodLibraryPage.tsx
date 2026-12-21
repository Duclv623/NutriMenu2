import { foodCategoryLabel } from "../utils/foodLabels";
import { dishGi, groupCatalogFoods, isListedFood, supportsFoodPreferences } from "../utils/catalogSelection";
import { usePageQuery, queryChoice, queryNumber } from "../../../lib/usePageQuery";
import { useApiResource } from "../../../lib/useApiResource";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Heart, HeartCrack, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";
import { API_MODE } from "../../../lib/config";
import { dishRoles } from "../../../lib/serviceActions";
import { allowedFood, CARBS_LABEL, number } from "../../../utils";
import type { Food } from "../../../types";
import { foodService, type CatalogPage } from "../services/foodService";
import {
  Button,
  Checkbox,
  Confirm,
  Empty,
  Alert,
  IconButton,
  PageTitle,
} from "../../../components/common/ui";
import { useFoodPreference } from "../components/CatalogTools";
import { FoodDetail, clearDishView } from "../components/FoodDetail";
import { FoodPhoto } from "../components/FoodPhoto";
import { RecipeEditor } from "../components/RecipeEditor";
import { MEALS } from "../../../data/seed";
import { CATALOG_MEALS } from "../../meals/services/energyBands";
const MIN_PAGE_SIZE = 12;
const DESKTOP_ROWS = 3;

function FoodSearchInput({ search, personal, onSearch }: {
  search: string;
  personal: boolean;
  onSearch: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const submitted = useRef<string | null>(null);

  // Let the keyboard own the text and caret. Only restore external URL changes.
  useLayoutEffect(() => {
    if (input.current && !composing.current && submitted.current !== search) {
      input.current.value = search;
    }
    submitted.current = null;
  }, [search]);

  function commit(value: string) {
    const keyword = value.normalize("NFC");
    if (keyword === search || keyword === submitted.current) return;
    submitted.current = keyword;
    onSearch(keyword);
  }

  return (
    <input
      ref={input}
      aria-label={personal ? "Tìm công thức" : "Tìm tên món ăn"}
      maxLength={200}
      defaultValue={search}
      onChange={(event) => {
        if (!composing.current) commit(event.currentTarget.value);
      }}
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={(event) => {
        composing.current = false;
        commit(event.currentTarget.value);
      }}
      placeholder={personal ? "Tìm công thức…" : "Bạn muốn tìm món gì?"}
    />
  );
}

function libraryGiLevel(food: Food) {
  const gi = dishGi(food);
  if (gi == null) return "NONE";
  return gi <= 55 ? "LOW" : gi < 70 ? "MEDIUM" : "HIGH";
}

export function FoodLibraryPage({
  favoritesOnly = false,
}: {
  favoritesOnly?: boolean;
}) {
  return (
    <FoodLibraryView
      favoritesOnly={favoritesOnly}
      fetchPage={API_MODE === "api" ? foodService.search : undefined}
    />
  );
}

export function FoodLibraryView({
  favoritesOnly = false,
  fetchPage,
}: {
  favoritesOnly?: boolean;
  fetchPage?: typeof foodService.search;
}) {
  const { userData: w, update, toast } = useApp();
  const { pending, toggle } = useFoodPreference();
  const { params, change } = usePageQuery();
  const search = (params.get("q") ?? "").slice(0, 200);
  const meal = queryChoice(params.get("meal"), ["all", ...CATALOG_MEALS], "all");
  const category = fetchPage
    ? queryChoice(params.get("role"), dishRoles, "Tất cả")
    : params.get("role") || "Tất cả";
  const compatible = params.get("compatible") === "1";
  const preference = favoritesOnly && API_MODE === "api"
    ? queryChoice(params.get("preference"), ["favorite", "dislike", "personal"], "favorite")
    : "favorite";
  const personal = favoritesOnly && preference === "personal";
  const giLevel = personal ? "all" : queryChoice(params.get("gi"), ["LOW", "MEDIUM", "HIGH", "all"], "all");
  const sort = queryChoice(params.get("sort"),
    ["name", "energyKcal", "energyKcalDesc", ...(!fetchPage ? ["time"] : [])], "name");
  const [deleting, setDeleting] = useState<Food | null>(null);
  const [picked, setPicked] = useState<Food>();
  const [pageSize, setPageSize] = useState(MIN_PAGE_SIZE);
  const requestedPage = queryNumber(params.get("page"), 100000) - 1;
  const pageAnchor = requestedPage * queryNumber(params.get("size"), 120, pageSize);
  const gridRef = useRef<HTMLDivElement>(null);
  const [remote, setRemote] = useState<CatalogPage>();
  const [loading, setLoading] = useState(!!fetchPage);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const listed = useMemo(
    () => (fetchPage ? [] : w.foods.filter(food => isListedFood(food) && (!personal || food.catalogUse === "personal"))),
    [w.foods, fetchPage, personal],
  );
  const categories = [
    "Tất cả",
    ...new Set(fetchPage ? remote?.roles : listed.map((f) => f.category)),
  ];
  const localGroups = useMemo(() => {
    const normalize = (s: string) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("vi")
        .replace(/đ/g, "d")
        .replace(/\s+/g, " ");
    const keyword = normalize(search.trim());
    const filtered = listed
      .filter(
        (f) =>
          (!favoritesOnly || personal || (supportsFoodPreferences(f) &&
            (preference === "favorite"
              ? w.favorites.includes(f.id)
              : w.disliked?.includes(f.id)))) &&
          normalize(f.name).includes(keyword) &&
          (category === "Tất cả" || f.category === category) &&
          (meal === "all" || f.meals.some(slot => slot === meal)) &&
          (giLevel === "all" || giLevel === libraryGiLevel(f)) &&
          (!compatible || allowedFood(f, w.profile)),
      )
      .sort((a, b) => {
        if (sort === "energyKcal")
          return (a.nutrition.energyKcal ?? Infinity) - (b.nutrition.energyKcal ?? Infinity);
        if (sort === "energyKcalDesc")
          return (b.nutrition.energyKcal ?? -Infinity) - (a.nutrition.energyKcal ?? -Infinity);
        if (sort === "time") return (a.minutes ?? Infinity) - (b.minutes ?? Infinity);
        return a.name.localeCompare(b.name, "vi") ||
          (a.recipeSource ?? "").localeCompare(b.recipeSource ?? "");
      });
    return groupCatalogFoods(filtered);
  }, [
    w,
    listed,
    search,
    category,
    meal,
    compatible,
    sort,
    favoritesOnly,
    giLevel,
    preference,
    personal,
  ]);
  const total = fetchPage ? (remote?.total ?? 0) : localGroups.length;
  const hasResults = total > 0;
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const measure = () => {
      const columns = getComputedStyle(grid)
        .gridTemplateColumns.trim()
        .split(/\s+/).length;
      setPageSize(Math.max(MIN_PAGE_SIZE, columns * DESKTOP_ROWS));
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(grid);
    return () => observer.disconnect();
  }, [hasResults]);

  const pageCount = Math.ceil(total / pageSize);
  // The URL uses one-based pages. Keep the same result visible after a resize.
  const requestedIndex = Math.floor(pageAnchor / pageSize);
  const pageIndex = fetchPage && !remote ? requestedIndex
    : Math.min(requestedIndex, Math.max(0, pageCount - 1));
  const pageStart = pageIndex * pageSize;
  const query = new URLSearchParams({
    keyword: search.trim(),
    meal,
    role: category === "Tất cả" ? "all" : category,
    preference: favoritesOnly ? preference : "all",
    gi: giLevel,
    compatible: String(compatible),
    sort,
    page: String(pageIndex),
    size: String(pageSize),
  }).toString();
  const favorites = favoritesOnly ? w.favorites : null;
  const disliked = favoritesOnly ? w.disliked : null;
  const profileVersion = compatible ? w.profile.version : null;
  useEffect(() => {
    if (!fetchPage) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(
      () => {
        fetchPage(query, controller.signal)
          .then((result) => {
            if (!controller.signal.aborted) setRemote(result);
          })
          .catch((failure: Error) => {
            if (!controller.signal.aborted) setError(failure.message);
          })
          .finally(() => {
            if (!controller.signal.aborted) setLoading(false);
          });
      },
      search.trim() ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchPage, query, search, favorites, disliked, profileVersion, retry]);
  const visible = fetchPage
    ? (remote?.content ?? [])
    : localGroups.slice(pageStart, pageStart + pageSize).map(([food]) => food);
  const hasCookingTimes = listed.some((food) => food.minutes !== null);
  const recipe = personal ? params.get("recipe") : null;
  const selectedId = recipe || params.get("dish");
  const cached = picked?.id === selectedId ? picked :
    visible.find(food => food.id === selectedId) ?? w.foods.find(food => food.id === selectedId);
  const readDish = useCallback((signal: AbortSignal) =>
    foodService.get(selectedId!, false, signal), [selectedId]);
  const direct = useApiResource(fetchPage && selectedId && /^[1-9]\d*$/.test(selectedId) && !cached && !loading ? readDish : null);
  const found = cached ?? direct.data;
  const editor = recipe === "new" ? "new" : recipe && found?.catalogUse === "personal" ? found : null;
  const selectedFood = !recipe && found;
  const firstPage = { page: null, size: null };
  const cleared = { ...firstPage, q: null, meal: null, role: null, gi: null, compatible: null, sort: null };
  function goToPage(index: number) {
    change(index > 0 ? { page: index + 1, size: pageSize } : firstPage);
  }
  function openFood(food: Food, edit = false) {
    setPicked(food);
    change(edit ? { recipe: food.id } : { dish: food.id });
  }
  function switchTab(next: typeof preference) {
    if (next === preference) return;
    setRemote(undefined);
    setLoading(!!fetchPage);
    change({
      ...(personal || next === "personal" ? cleared : firstPage),
      preference: next === "favorite" ? null : next,
    });
  }
  function onSaved(saved: Food) {
    update(state => ({
      ...state,
      foods: state.foods.length || !fetchPage
        ? [...state.foods.filter(food => food.id !== saved.id), saved] : state.foods,
    }));
    setPicked(saved);
    change({ ...cleared, recipe: null, dish: saved.id }, "replace");
    setRetry(value => value + 1);
    toast("Đã lưu công thức.");
  }
  async function removeRecipe(food: Food) {
    await foodService.deleteRecipe(food.id);
    update(state => ({
      ...state,
      foods: state.foods.length ? state.foods.filter(item => item.id !== food.id) : state.foods,
      favorites: state.favorites.filter(id => id !== food.id),
      disliked: state.disliked?.filter(id => id !== food.id),
    }));
    setPicked(undefined);
    change(cleared, "replace");
    setRetry(value => value + 1);
    toast("Đã xóa công thức.");
  }
  const createButton = <Button onClick={() => change({ recipe: "new" })}><Plus size={17} /> Nhập công thức</Button>;
  return (
    <div className="stack-lg">
      <PageTitle
        title={
          favoritesOnly
            ? API_MODE === "api"
              ? "Sở thích món ăn"
              : "Những món bạn yêu thích"
            : "Danh mục món ăn"
        }
      />
      {favoritesOnly && API_MODE === "api" && (
        <div className="workflow-tabs preference-tabs" aria-label="Sở thích món ăn">
          <Button
            variant={preference === "favorite" ? "primary" : "secondary"}
            aria-pressed={preference === "favorite"}
            onClick={() => switchTab("favorite")}
          >
            Yêu thích
          </Button>
          <Button
            variant={preference === "dislike" ? "primary" : "secondary"}
            aria-pressed={preference === "dislike"}
            onClick={() => switchTab("dislike")}
          >
            Không thích
          </Button>
          <Button
            variant={personal ? "primary" : "secondary"}
            aria-pressed={personal}
            onClick={() => switchTab("personal")}
          >
            Công thức của tôi
          </Button>
        </div>
      )}
      {personal && !loading && !error && !hasResults && !search && meal === "all" && category === "Tất cả" && !compatible ? (
        <Empty title="Hãy tạo công thức đầu tiên của bạn" action={createButton}>
          Lưu nguyên liệu và cách nấu để xem dinh dưỡng ước tính cho từng khẩu phần.
        </Empty>
      ) : (
        <>
          <div className={`panel library-filters${personal ? " recipe-filters" : ""}`}>
            <div className="search-input">
              <Search size={18} />
              <FoodSearchInput
                key={String(personal)}
                personal={personal}
                search={search}
                onSearch={(q) => change({ ...firstPage, q }, "replace")}
              />
            </div>
            <select
              aria-label="Lọc theo bữa"
              value={meal}
              onChange={(e) => change({ ...firstPage, meal: e.target.value === "all" ? null : e.target.value })}
            >
              <option value="all">Tất cả bữa ăn</option>
              {CATALOG_MEALS.map(key => (
                <option value={key} key={key}>
                  {MEALS[key].name}
                </option>
              ))}
            </select>
            <select
              aria-label="Sắp xếp món"
              value={sort}
              onChange={(e) => change({ ...firstPage, sort: e.target.value === "name" ? null : e.target.value })}
            >
              <option value="name">Theo tên A–Z</option>
              <option value="energyKcal">Năng lượng tăng dần</option>
              <option value="energyKcalDesc">Năng lượng giảm dần</option>
              {hasCookingTimes && <option value="time">Nấu nhanh nhất</option>}
            </select>
            {personal ? createButton : API_MODE === "api" && (
              <select
                aria-label="Lọc theo mức GI"
                value={giLevel}
                onChange={(event) => change({ ...firstPage, gi: event.target.value === "all" ? null : event.target.value })}
              >
                <option value="all">Tất cả mức GI</option>
                <option value="LOW">GI thấp</option>
                <option value="MEDIUM">GI trung bình</option>
                <option value="HIGH">GI cao</option>
              </select>
            )}
          </div>
          <div className="library-subfilters">
            <div className="chips">
              {categories.map((c) => (
                <button
                  key={c}
                  className={`chip ${category === c ? "active" : ""}`}
                  aria-pressed={category === c}
                  onClick={() => change({ ...firstPage, role: c === "Tất cả" ? null : c })}
                >
                  {foodCategoryLabel(c)}
                </button>
              ))}
            </div>
            <Checkbox
              checked={compatible}
              onChange={(value) => change({ ...firstPage, compatible: value ? 1 : null })}
            >
              Lọc theo dị ứng & món không ăn
            </Checkbox>
          </div>
          <div className="result-meta">
            <span>
              <SlidersHorizontal size={15} />
              {loading
                ? "Đang tìm món…"
                : error
                  ? "Không tải được danh mục"
                  : `${total} kết quả`}
            </span>
            {API_MODE === "demo" && (
              <span>Danh mục minh họa · Chưa xác minh dinh dưỡng</span>
            )}
          </div>
          {error ? (
            <Alert error>
              {error}{" "}
              <Button onClick={() => setRetry((r) => r + 1)}>Thử lại</Button>
            </Alert>
          ) : hasResults ? (
            <>
              <div
                className={personal ? "food-grid recipe-cards" : "food-grid"}
                ref={gridRef}
                aria-busy={loading}
                inert={loading}
              >
                {visible.map((food) => {
                  const favorite = w.favorites.includes(food.id);
                  const isDisliked = !!w.disliked?.includes(food.id);
                  const { energyKcal, netCarbG, proteinG } = food.nutrition;
                  const nutrient = (value: number | null, unit: string, digits = 1) => (
                    value != null && Number.isFinite(value)
                      ? <><strong>{number(value, digits)}</strong> {unit}</>
                      : <span className="food-nutrient-missing">Chưa có</span>
                  );
                  return (
                    <article className="food-card panel" key={food.id}>
                      <div className="food-card-media">
                        <FoodPhoto food={food} />
                        {supportsFoodPreferences(food) && (
                          <IconButton
                            type="button"
                            className="food-card-favorite"
                            label={
                              isDisliked
                                ? `Bỏ đánh dấu không thích ${food.name}`
                                : favorite
                                  ? `Bỏ yêu thích ${food.name}`
                                  : `Yêu thích ${food.name}`
                            }
                            aria-pressed={favorite || isDisliked}
                            disabled={pending.includes(food.id)}
                            onClick={() =>
                              void toggle(food, isDisliked ? "dislike" : "favorite")
                            }
                          >
                            {isDisliked ? (
                              <HeartCrack size={20} aria-hidden="true" />
                            ) : (
                              <Heart
                                size={20}
                                fill={favorite ? "currentColor" : "none"}
                                aria-hidden="true"
                              />
                            )}
                          </IconButton>
                        )}
                      </div>
                      <div className="food-card-content">
                        <span className="dish-category">
                          {foodCategoryLabel(food.category)}
                        </span>
                        <div className="food-card-tags">
                          {[...new Set(food.meals)].map(slot => (
                            <span className="food-card-tag" key={slot}>{MEALS[slot].name}</span>
                          ))}
                        </div>
                        <h2>
                          <button
                            type="button"
                            className="food-name"
                            onClick={() => openFood(food)}
                          >
                            {food.name}
                          </button>
                        </h2>
                        {personal ? <>
                          <p className="recipe-meta">
                            {number(food.nutrition.energyKcal, 1)} kcal/phần · {food.ingredients.length} nguyên liệu
                          </p>
                          <div className="recipe-actions">
                            <Button variant="secondary" onClick={() => openFood(food)}>Xem</Button>
                            <Button variant="ghost" onClick={() => openFood(food, true)}>Sửa</Button>
                            <IconButton label={`Xóa công thức ${food.name}`} disabled={pending.includes(food.id)}
                              onClick={() => setDeleting(food)}><Trash2 size={17} /></IconButton>
                          </div>
                        </> : (
                          <p className="food-card-nutrition" aria-label="Dinh dưỡng mỗi khẩu phần">
                            <span>{nutrient(energyKcal, "kcal", 0)}</span>
                            <span>{CARBS_LABEL} {nutrient(netCarbG, "g")}</span>
                            <span>Đạm {nutrient(proteinG, "g")}</span>
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
              <div className="pagination">
                <button
                  disabled={loading || pageIndex === 0}
                  onClick={() => goToPage(pageIndex - 1)}
                >
                  Trang trước
                </button>
                <span>
                  Trang {pageIndex + 1} / {pageCount}
                </span>
                <button
                  disabled={loading || pageIndex + 1 >= pageCount}
                  onClick={() => goToPage(pageIndex + 1)}
                >
                  Trang sau
                </button>
              </div>
            </>
          ) : loading ? null : (
            <Empty
              title={
                personal ? "Chưa tìm thấy công thức phù hợp" : favoritesOnly
                  ? "Chưa có món phù hợp với lựa chọn"
                  : "Chưa tìm thấy món ăn"
              }
            >
              Thử đổi bộ lọc hoặc tìm bằng từ khóa khác.
            </Empty>
          )}
        </>
      )}
      {direct.error && <Alert error>{direct.error} <Button onClick={direct.retry}>Thử lại</Button></Alert>}
      {editor && <RecipeEditor food={editor === "new" ? undefined : editor}
        onClose={() => change({ recipe: null }, "close")} onSaved={onSaved} />}
      {deleting && <Confirm title="Xóa công thức?"
        description={`“${deleting.name}” sẽ được gỡ khỏi công thức của bạn và danh sách sở thích.`}
        onClose={() => setDeleting(null)} onConfirm={() => removeRecipe(deleting)} />}
      {selectedFood && (
        <FoodDetail food={selectedFood} onClose={() => change({ dish: null, ...clearDishView }, "close")} />
      )}
    </div>
  );
}

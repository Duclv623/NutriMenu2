import { foodCategoryLabel } from "../utils/foodLabels";
import { groupCatalogFoods, isListedFood } from "../utils/catalogSelection";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Heart, Search, SlidersHorizontal } from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";
import { API_MODE } from "../../../lib/config";
import { allowedFood, number } from "../../../utils";
import type { Food } from "../../../types";
import { foodService, type CatalogPage } from "../services/foodService";
import {
  Button,
  Checkbox,
  Empty,
  Alert,
  IconButton,
  PageTitle,
} from "../../../components/common/ui";
import { useFoodPreference } from "../components/CatalogTools";
import { FoodDetail } from "../components/FoodDetail";
import { FoodPhoto } from "../components/FoodPhoto";
import { MEALS } from "../../../data/seed";
const MIN_PAGE_SIZE = 12;
const DESKTOP_ROWS = 3;

function libraryGi(food: Food) {
  return food.glycemicReview
    ? food.glycemicReview.gi
    : (food.type2GiReference?.gi ?? food.estimatedGi);
}

function libraryGiLevel(food: Food) {
  if (food.glycemicReview?.status === "NOT_APPLICABLE") return "NA";
  const gi = libraryGi(food);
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
  const { userData: w } = useApp();
  const { pending, save } = useFoodPreference();
  const [search, setSearch] = useState("");
  const [meal, setMeal] = useState("all");
  const [category, setCategory] = useState("Tất cả");
  const [compatible, setCompatible] = useState(false);
  const [giLevel, setGiLevel] = useState("all");
  const [preference, setPreference] = useState("favorite");
  const [sort, setSort] = useState("name");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(MIN_PAGE_SIZE);
  const [pageAnchor, setPageAnchor] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);
  const [remote, setRemote] = useState<CatalogPage>();
  const [loading, setLoading] = useState(!!fetchPage);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const listed = useMemo(
    () => (fetchPage ? [] : w.foods.filter(isListedFood)),
    [w.foods, fetchPage],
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
        .replace(/đ/g, "d");
    const filtered = listed
      .filter(
        (f) =>
          (!favoritesOnly ||
            (preference === "favorite"
              ? w.favorites.includes(f.id)
              : w.disliked?.includes(f.id))) &&
          normalize(f.name).includes(normalize(search)) &&
          (category === "Tất cả" || f.category === category) &&
          (meal === "all" || f.meals.includes(meal as keyof typeof MEALS)) &&
          (giLevel === "all" || giLevel === libraryGiLevel(f)) &&
          (!compatible || allowedFood(f, w.profile)),
      )
      .sort((a, b) =>
        sort === "energyKcal"
          ? (a.nutrition.energyKcal ?? Infinity) -
            (b.nutrition.energyKcal ?? Infinity)
          : sort === "time"
            ? (a.minutes ?? Infinity) - (b.minutes ?? Infinity)
            : a.name.localeCompare(b.name, "vi") ||
              (a.recipeSource ?? "").localeCompare(b.recipeSource ?? ""),
      );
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

  const lastResultIndex = Math.max(0, total - 1);
  useEffect(() => {
    setPageAnchor((anchor) => Math.min(anchor, lastResultIndex));
  }, [lastResultIndex]);
  const pageCount = Math.ceil(total / pageSize);
  // Keep the previously visible result on the page when the column count changes.
  const pageIndex = Math.floor(
    Math.min(pageAnchor, lastResultIndex) / pageSize,
  );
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
  const filter = (fn: () => void) => {
    fn();
    setPageAnchor(0);
  };
  const hasCookingTimes = listed.some((food) => food.minutes !== null);
  const selectedFood = visible.find((food) => food.id === selectedId);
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
        <div className="workflow-tabs" aria-label="Sở thích món ăn">
          <Button
            variant={preference === "favorite" ? "primary" : "secondary"}
            aria-pressed={preference === "favorite"}
            onClick={() => filter(() => setPreference("favorite"))}
          >
            Yêu thích
          </Button>
          <Button
            variant={preference === "dislike" ? "primary" : "secondary"}
            aria-pressed={preference === "dislike"}
            onClick={() => filter(() => setPreference("dislike"))}
          >
            Không thích
          </Button>
        </div>
      )}
      <div className="panel library-filters">
        <div className="search-input">
          <Search size={18} />
          <input
            aria-label="Tìm tên món ăn"
            maxLength={200}
            value={search}
            onChange={(e) => filter(() => setSearch(e.target.value))}
            placeholder="Bạn muốn tìm món gì?"
          />
        </div>
        <select
          aria-label="Lọc theo bữa"
          value={meal}
          onChange={(e) => filter(() => setMeal(e.target.value))}
        >
          <option value="all">Tất cả bữa ăn</option>
          {Object.entries(MEALS).map(([key, value]) => (
            <option value={key} key={key}>
              {value.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Sắp xếp món"
          value={sort}
          onChange={(e) => filter(() => setSort(e.target.value))}
        >
          <option value="name">Theo tên A–Z</option>
          <option value="energyKcal">Năng lượng tăng dần</option>
          {hasCookingTimes && <option value="time">Nấu nhanh nhất</option>}
        </select>
        {API_MODE === "api" && (
          <select
            aria-label="Lọc theo mức GI"
            value={giLevel}
            onChange={(event) => filter(() => setGiLevel(event.target.value))}
          >
            <option value="all">Tất cả mức GI</option>
            <option value="NONE">Chưa đủ căn cứ tính GI</option>
            <option value="NA">GI không áp dụng</option>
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
              key={foodCategoryLabel(c)}
              className={`chip ${category === c ? "active" : ""}`}
              aria-pressed={category === c}
              onClick={() => filter(() => setCategory(c))}
            >
              {foodCategoryLabel(c)}
            </button>
          ))}
        </div>
        <Checkbox
          checked={compatible}
          onChange={(value) => filter(() => setCompatible(value))}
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
            className="food-grid"
            ref={gridRef}
            aria-busy={loading}
            inert={loading}
          >
            {visible.map((food) => {
              const favorite = w.favorites.includes(food.id);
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
                    <IconButton
                      type="button"
                      className="food-card-favorite"
                      label={
                        favorite
                          ? `Bỏ yêu thích ${food.name}`
                          : `Yêu thích ${food.name}`
                      }
                      aria-pressed={favorite}
                      disabled={pending.includes(food.id)}
                      onClick={() =>
                        void save(food, favorite ? null : "favorite")
                      }
                    >
                      <Heart
                        size={20}
                        fill={favorite ? "currentColor" : "none"}
                        aria-hidden="true"
                      />
                    </IconButton>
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
                        onClick={() => setSelectedId(food.id)}
                      >
                        {food.name}
                      </button>
                    </h2>
                    <p className="food-card-nutrition" aria-label="Dinh dưỡng mỗi khẩu phần">
                      <span>{nutrient(energyKcal, "kcal", 0)}</span>
                      <span>Carb {nutrient(netCarbG, "g")}</span>
                      <span>Đạm {nutrient(proteinG, "g")}</span>
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="pagination">
            <button
              disabled={loading || pageIndex === 0}
              onClick={() => setPageAnchor(pageStart - pageSize)}
            >
              Trang trước
            </button>
            <span>
              Trang {pageIndex + 1} / {pageCount}
            </span>
            <button
              disabled={loading || pageIndex + 1 >= pageCount}
              onClick={() => setPageAnchor(pageStart + pageSize)}
            >
              Trang sau
            </button>
          </div>
        </>
      ) : loading ? null : (
        <Empty
          title={
            favoritesOnly
              ? "Chưa có món phù hợp với lựa chọn"
              : "Chưa tìm thấy món ăn"
          }
        >
          Thử đổi bộ lọc hoặc tìm bằng từ khóa khác.
        </Empty>
      )}
      {selectedFood && (
        <FoodDetail food={selectedFood} onClose={() => setSelectedId(null)} />
      )}
    </div>
  );
}

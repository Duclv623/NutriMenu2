import { foodCategoryLabel } from "../utils/foodLabels";
import { groupCatalogFoods, isListedFood } from "../utils/catalogSelection";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Heart, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { useApp } from "../../../store/UserDataProvider";
import { API_MODE } from "../../../lib/config";
import { allowedFood, number } from "../../../utils";
import type { Food } from "../../../types";
import {
  Button,
  Checkbox,
  Confirm,
  Empty,
  IconButton,
  PageTitle,
} from "../../../components/common/ui";
import { useFoodPreference } from "../components/CatalogTools";
import { FoodDetail } from "../components/FoodDetail";
import { FoodPhoto } from "../components/FoodPhoto";
import { RecipeEditor } from "../components/RecipeEditor";
import { foodService } from "../services/foodService";
import { MEALS } from "../../../data/seed";
const MIN_PAGE_SIZE = 12;
const DESKTOP_ROWS = 3;

function libraryGi(food: Food) {
  return food.glycemicReview ? food.glycemicReview.gi : food.type2GiReference?.gi ?? food.estimatedGi;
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
  const { userData: w, update, toast } = useApp();
  const { pending, save } = useFoodPreference();
  const [search, setSearch] = useState("");
  const [meal, setMeal] = useState("all");
  const [category, setCategory] = useState("Tất cả");
  const [compatible, setCompatible] = useState(false);
  const [giLevel, setGiLevel] = useState("all");
  const [preference, setPreference] = useState<"favorite" | "dislike" | "personal">("favorite");
  const personal = favoritesOnly && preference === "personal";
  const [editor, setEditor] = useState<Food | "new" | null>(null);
  const [deleting, setDeleting] = useState<Food | null>(null);
  const [sort, setSort] = useState("name");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState(MIN_PAGE_SIZE);
  const [pageAnchor, setPageAnchor] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);
  const listed = useMemo(() => w.foods.filter(food =>
    isListedFood(food) && (!personal || food.catalogUse === "personal")), [w.foods, personal]);
  const categories = ["Tất cả", ...new Set(listed.map((f) => f.category))];
  const groups = useMemo(() => {
    const normalize = (s: string) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLocaleLowerCase("vi")
        .replace(/đ/g, "d");
    const filtered = listed
      .filter(
        (f) =>
          (!favoritesOnly || personal ||
            (preference === "favorite"
              ? w.favorites.includes(f.id)
              : w.disliked?.includes(f.id))) &&
          normalize(f.name).includes(normalize(search.trim())) &&
          (category === "Tất cả" || f.category === category) &&
          (meal === "all" || f.meals.includes(meal as keyof typeof MEALS)) &&
          (giLevel === "all" || giLevel === libraryGiLevel(f)) &&
          (!compatible || allowedFood(f, w.profile)),
      )
      .sort((a, b) =>
        sort === "energyKcal"
          ? (a.nutrition.energyKcal ?? Infinity) - (b.nutrition.energyKcal ?? Infinity)
          : sort === "time"
            ? (a.minutes ?? Infinity) - (b.minutes ?? Infinity)
            : a.name.localeCompare(b.name, "vi") || (a.recipeSource ?? "").localeCompare(b.recipeSource ?? ""),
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
    personal,
  ]);
  const hasResults = groups.length > 0;
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const measure = () => {
      const columns = getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length;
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

  const lastResultIndex = Math.max(0, groups.length - 1);
  useEffect(() => {
    setPageAnchor((anchor) => Math.min(anchor, lastResultIndex));
  }, [lastResultIndex]);
  const pageCount = Math.ceil(groups.length / pageSize);
  // Keep the previously visible result on the page when the column count changes.
  const pageIndex = Math.floor(Math.min(pageAnchor, lastResultIndex) / pageSize);
  const pageStart = pageIndex * pageSize;
  const filter = (fn: () => void) => {
    fn();
    setPageAnchor(0);
  };
  const hasCookingTimes = listed.some((food) => food.minutes !== null);
  const selectedFood = groups.find(([food]) => food.id === selectedId)?.[0];
  function resetFilters() {
    setSearch("");
    setMeal("all");
    setCategory("Tất cả");
    setGiLevel("all");
    setCompatible(false);
    setSort("name");
    setPageAnchor(0);
  }
  function switchTab(next: typeof preference) {
    if (next === preference) return;
    if (personal || next === "personal") resetFilters();
    setPageAnchor(0);
    setPreference(next);
  }
  function onSaved(saved: Food) {
    update(state => ({
      ...state,
      foods: [...state.foods.filter(food => food.id !== saved.id), saved],
    }));
    resetFilters();
    setEditor(null);
    setSelectedId(saved.id);
    toast("Đã lưu công thức.");
  }
  async function removeRecipe(food: Food) {
    await foodService.deleteRecipe(food.id);
    update(state => ({
      ...state,
      foods: state.foods.filter(item => item.id !== food.id),
      favorites: state.favorites.filter(id => id !== food.id),
      disliked: state.disliked?.filter(id => id !== food.id),
    }));
    resetFilters();
    toast("Đã xóa công thức.");
  }
  const createButton = <Button onClick={() => setEditor("new")}><Plus size={17} /> Nhập công thức</Button>;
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
      {personal && listed.length === 0 ? (
        <Empty title="Hãy tạo công thức đầu tiên của bạn" action={createButton}>
          Lưu nguyên liệu và cách nấu để xem dinh dưỡng ước tính cho từng khẩu phần.
        </Empty>
      ) : <>
      <div className={`panel library-filters${personal ? " recipe-filters" : ""}`}>
        <div className="search-input">
          <Search size={18} />
          <input
            aria-label={personal ? "Tìm công thức" : "Tìm tên món ăn"}
            value={search}
            onChange={(e) => filter(() => setSearch(e.target.value))}
            placeholder={personal ? "Tìm công thức…" : "Bạn muốn tìm món gì?"}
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
        {personal ? createButton : API_MODE === "api" && (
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
          {groups.length} kết quả
        </span>
        {API_MODE === "demo" && (
          <span>Danh mục minh họa · Chưa xác minh dinh dưỡng</span>
        )}
      </div>
      {hasResults ? (
        <>
          <div className={personal ? "food-grid recipe-cards" : "food-grid"} ref={gridRef}>
            {groups.slice(pageStart, pageStart + pageSize).map(([food]) => {
              const favorite = w.favorites.includes(food.id);
              return (
                <article className="food-card panel" key={food.id}>
                  <div className="food-card-media">
                    <FoodPhoto food={food} />
                    <IconButton
                      type="button"
                      className="food-card-favorite"
                      label={favorite ? `Bỏ yêu thích ${food.name}` : `Yêu thích ${food.name}`}
                      aria-pressed={favorite}
                      disabled={pending.includes(food.id)}
                      onClick={() => void save(food, favorite ? null : "favorite")}
                    >
                      <Heart size={20} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
                    </IconButton>
                  </div>
                  <div className="food-card-content">
                    <span className="dish-category">{foodCategoryLabel(food.category)}</span>
                    <h2>
                      <button
                        type="button"
                        className="food-name"
                        onClick={() => setSelectedId(food.id)}
                      >
                        {food.name}
                      </button>
                    </h2>
                    {personal && <>
                      <p className="recipe-meta">
                        {number(food.nutrition.energyKcal, 1)} kcal/phần · {food.ingredients.length} nguyên liệu
                      </p>
                      <div className="recipe-actions">
                        <Button variant="secondary" onClick={() => setSelectedId(food.id)}>Xem</Button>
                        <Button variant="ghost" onClick={() => setEditor(food)}>Sửa</Button>
                        <IconButton label={`Xóa công thức ${food.name}`} disabled={pending.includes(food.id)}
                          onClick={() => setDeleting(food)}><Trash2 size={17} /></IconButton>
                      </div>
                    </>}
                  </div>
                </article>
              );
            })}
          </div>
          <div className="pagination">
            <button
              disabled={pageIndex === 0}
              onClick={() => setPageAnchor(pageStart - pageSize)}
            >
              Trang trước
            </button>
            <span>
              Trang {pageIndex + 1} / {pageCount}
            </span>
            <button
              disabled={pageIndex + 1 >= pageCount}
              onClick={() => setPageAnchor(pageStart + pageSize)}
            >
              Trang sau
            </button>
          </div>
        </>
      ) : (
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
      </>}
      {editor && <RecipeEditor food={editor === "new" ? undefined : editor}
        onClose={() => setEditor(null)} onSaved={onSaved} />}
      {deleting && <Confirm title="Xóa công thức?"
        description={`“${deleting.name}” sẽ được gỡ khỏi công thức của bạn và danh sách sở thích.`}
        onClose={() => setDeleting(null)} onConfirm={() => removeRecipe(deleting)} />}
      {selectedFood && (
        <FoodDetail food={selectedFood} onClose={() => setSelectedId(null)} />
      )}
    </div>
  );
}

import { Clock3, Heart, HeartCrack, Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { queryChoice, usePageQuery } from "../../../lib/usePageQuery";
import { foodAllergenLabel, foodCategoryLabel } from "../utils/foodLabels";
import { dishChoices, dishGi, dishGl, formatDishGi, isListedFood, supportsFoodPreferences } from "../utils/catalogSelection";
import type { Food, PlanItem } from "../../../types";
import { FoodPhoto } from "./FoodPhoto";
import { OptimizerGenerateDialog, clearGeneration } from "../../meals/components/OptimizerGenerateDialog";
import { chatDishRestrictionReasons } from "../../meals/services/mealChangeOptions";
import { useApp } from "../../../store/UserDataProvider";
import { API_MODE } from "../../../lib/config";
import {
  carbsText,
  ingredientWeightLabel,
  number,
  isPublishedGiCode,
  isSourceFood,
  safeUrl,
  servingLabel,
  sourceNutritionNote,
  itemNutrition,
  localDate,
} from "../../../utils";
import {
  Alert,
  Badge,
  Button,
  Modal,
  Nutrition,
} from "../../../components/common/ui";
import { serviceAction, type Action } from "../../../lib/serviceActions";
import { ActionForm, serviceLabel } from "../../../components/common/ServiceAction";
import {
  ComparisonResult,
  ServingResult,
  useFoodPreference,
} from "./CatalogTools";

export const clearDishView = {
  dishTab: null, whole: null, add: null, multiplier: null, compare: null, ...clearGeneration,
};

export function FoodDetail({
  localOnly = false,
  food,
  onClose,
  plannedItem,
  referenceOnly = false,
}: {
  food: Food;
  onClose: () => void;
  plannedItem?: PlanItem;
  referenceOnly?: boolean;
  localOnly?: boolean;
}) {
  const nutrients = plannedItem && itemNutrition(plannedItem, food);
  return (
    <Modal title="Chi tiết món ăn" onClose={onClose} wide>
      <DishHeader food={food} referenceOnly={referenceOnly} localOnly={localOnly} />
      {plannedItem && (
        <p className="fineprint">
          {plannedItem.name && plannedItem.name !== food.name && <>Tên trong thực đơn đã lưu là {plannedItem.name}. </>}
          Nguyên liệu và cách chuẩn bị bên dưới lấy từ danh mục hiện tại.
        </p>
      )}
      {plannedItem && (
        <details className="chat-planned-portion dish-planned-portion">
          <summary><h3>Khẩu phần trong thực đơn</h3> · {plannedItem.householdUnitDisplay || servingLabel(food, plannedItem.servingMultiplier)}
            {nutrients?.energyKcal != null && <> · {number(nutrients.energyKcal, 1)} kcal</>}
          </summary>
          {nutrients && (
            <Nutrition
              compact
              value={nutrients}
              cholesterolMg={plannedItem.cholesterolMg}
              glycemicLoad={plannedItem.glycemicLoad}
            />
          )}
        </details>
      )}
      <FoodDetailContent key={food.id} food={food} localOnly={localOnly} />
    </Modal>
  );
}

function DishHeader({ food, referenceOnly, localOnly }: { food: Food; referenceOnly: boolean; localOnly: boolean }) {
  const { userData } = useApp();
  const { params, change } = usePageQuery(localOnly);
  const favorite = userData.favorites.includes(food.id);
  const disliked = userData.disliked?.includes(food.id);
  const { pending, toggle } = useFoodPreference();
  const busy = pending.includes(food.id);
  const restrictions = chatDishRestrictionReasons(food, userData.profile);
  const canInclude = !referenceOnly && API_MODE === "api" && food.type2PlanEligible === true
    && !food.isHistoricalOnly && !restrictions.length;
  return (
    <header className="dish-overview">
      <FoodPhoto key={food.id} food={food} />
      <div className="dish-overview-info">
        <Badge tone="neutral">{foodCategoryLabel(food.category)}</Badge>
        {food.catalogUse === "lookup" && <Badge tone="neutral">Chỉ tra cứu</Badge>}
        <h2>{food.name}</h2>
        {disliked && <p className="fineprint">Bạn đã đánh dấu không thích món này. Hệ thống sẽ ưu tiên món khác khi lên thực đơn.</p>}
        {!!restrictions.length && <Alert>Chưa thể áp dụng vào thực đơn.</Alert>}
        {food.catalogUse === "personal" ? (
          <p>{food.cookingMethod && `${serviceLabel(food.cookingMethod)} · `}{food.recipeServings} khẩu phần · {food.householdUnitLabel} mỗi phần</p>
        ) : (food.grams != null || food.householdUnitLabel) && <p>Khẩu phần · {servingLabel(food)}</p>}
        {food.minutes != null && <p><Clock3 size={15} /> {food.minutes} phút</p>}
        {supportsFoodPreferences(food) && <div className="actions">
          <Button
            variant="secondary"
            onClick={() => void toggle(food, "favorite")}
            busy={busy}
            disabled={busy}
            aria-pressed={favorite}
            aria-label={favorite ? `Bỏ yêu thích ${food.name}` : `Yêu thích ${food.name}`}
          >
            <Heart size={17} fill={favorite ? "currentColor" : "none"} />
            {favorite ? "Bỏ yêu thích" : "Yêu thích"}
          </Button>
          {API_MODE === "api" && (
            <Button
              variant={disliked ? "danger" : "secondary"}
              disabled={busy}
              onClick={() => void toggle(food, "dislike")}
              aria-pressed={!!disliked}
            >
              <HeartCrack size={17} aria-hidden="true" />
              {disliked ? "Bỏ đánh dấu không thích" : "Không thích"}
            </Button>
          )}
          {canInclude && <Button onClick={() => change({ add: 1 })}><Plus size={17} />Thêm vào thực đơn</Button>}
        </div>}
      </div>
      {canInclude && params.get("add") === "1" && <OptimizerGenerateDialog localOnly={localOnly} date={localDate()} initialDishId={food.id}
        onClose={() => change({ add: null, ...clearGeneration }, "close")} />}
    </header>
  );
}

function FoodDetailContent({ food, localOnly }: { food: Food; localOnly: boolean }) {
  const { userData, loadMealData, chatMealsReady } = useApp();
  const { params, change } = usePageQuery(localOnly);
  const tab = queryChoice(params.get("dishTab"),
    API_MODE === "api" && !food.browseStudyReference && !(food.catalogUse === "personal" && food.isHistoricalOnly)
      ? ["ingredients", "steps", "serving", "compare"] : ["ingredients", "steps"], "ingredients");
  function setTab(id: string) {
    change({ dishTab: id === "ingredients" ? null : id, whole: null, multiplier: null, compare: null }, "replace");
  }
  const wholeRecipe = params.get("whole") === "1";
  const [compareError, setCompareError] = useState("");
  useEffect(() => {
    if (tab !== "compare" || chatMealsReady) return;
    let active = true;
    setCompareError("");
    void loadMealData().catch((error: Error) => {
      if (active) setCompareError(error.message);
    });
    return () => { active = false; };
  }, [tab, chatMealsReady, loadMealData]);
  const gl = dishGl(food);
  const cooking = food.cookingIngredients;
  const cookingItems = cooking?.items ?? food.ingredients.map(item => ({
    name: item.name,
    amount: wholeRecipe && item.recipeWeightG != null
      ? item.recipeWeightG
      : item.grams ?? item.sourceAmountText,
  }));
  let sourceAnnotations: string[] = [];
  let portionReviewNote = "";
  let portionSources: string[] = [];
  let referenceNutritionUrl: string | undefined;
  try {
    const quality = JSON.parse(food.nutritionQualityJson || "{}");
    portionReviewNote = typeof quality.portionReviewNote === "string" ? carbsText(quality.portionReviewNote) : "";
    portionSources = Array.isArray(quality.portionReviewSources) ? quality.portionReviewSources.filter((url: unknown) => typeof url === "string" && safeUrl(url)) : [];
    const reference = quality.perFieldEvidence?.sodiumMg;
    if (reference?.method === "SCALED_REFERENCE_COMPOSITION" && typeof reference.sourceUrl === "string") {
      referenceNutritionUrl = safeUrl(reference.sourceUrl);
    }
    sourceAnnotations = (
      Array.isArray(quality.nonQuantifiedSourceAnnotations)
        ? quality.nonQuantifiedSourceAnnotations
        : []
    ).flatMap((item: { name_vi?: unknown }) =>
      typeof item?.name_vi === "string" ? [item.name_vi] : [],
    );
  } catch {
    // Malformed metadata is not nutritional evidence.
  }
  const tools: {
    id: string;
    title: string;
    action: Action;
    fixed: Record<string, string>;
    render: (value: unknown) => ReactNode;
  }[] = [
    {
      id: "serving",
      title: "Khẩu phần",
      action: serviceAction("catalog", "GET", "dishes/{id}/calculate-serving"),
      fixed: { "{id}": food.id },
      render: (value: unknown) => (
        <ServingResult value={value} />
      ),
    },
    {
      id: "compare",
      title: "So sánh",
      action: serviceAction("catalog", "GET", "dishes/compare"),
      fixed: { "?dish1": food.id },
      render: (value: unknown) => <ComparisonResult value={value} />,
    },
  ];
  const tool =
    API_MODE === "api" ? tools.find((entry) => entry.id === tab) : undefined;
  return (
    <>
      {food.description && food.description !== food.householdUnitLabel && <p>{food.description}</p>}
      {(Object.values(food.nutrition).some(value => value != null) || food.cholesterolMg != null || gl != null) && <section className="dish-nutrition">
        <h3>{food.catalogUse === "personal" ? "Dinh dưỡng ước tính mỗi khẩu phần" : "Dinh dưỡng mỗi khẩu phần"}</h3>
        <Nutrition
          knownOnly
          value={food.nutrition}
          cholesterolMg={food.cholesterolMg}
          gi={formatDishGi(dishGi(food), food.giModeled)}
          glycemicLoad={gl}
          carbLabel={food.catalogUse === "personal" ? "Carbs thuần" : undefined}
        />
      </section>}
      {(isSourceFood(food) || food.nutritionBasis === "NHOM_RECIPE") && (
        <details className="dish-evidence">
          <summary>Nguồn dữ liệu</summary>
          <div className="stack">
            <p>{food.recipeSource && `Mã món ${food.recipeSource}`}
              {food.sourceRecordId && food.sourceRecordId !== food.recipeSource && ` · Bản ghi ${food.sourceRecordId}`}</p>
            {!food.browseStudyReference && <p className="fineprint">
              {sourceNutritionNote(food)}
            </p>}
            {portionReviewNote && <p className="fineprint">{portionReviewNote}{" "}
              {portionSources.map((url, index) => (
                <a key={url} href={safeUrl(url)} target="_blank" rel="noreferrer">
                  [{index + 1}] {new URL(safeUrl(url)!).hostname.replace(/^www\./, "")}{" "}
                </a>
              ))}
            </p>}
            {referenceNutritionUrl && (
              <p className="fineprint">
                Một số chỉ số dinh dưỡng, gồm natri, được quy đổi từ bảng thành phần thực phẩm.{" "}
                <a href={referenceNutritionUrl} target="_blank" rel="noreferrer">Xem bảng thành phần</a>
              </p>
            )}
            {sourceAnnotations.length > 0 && (
              <p className="fineprint">
                Nguồn không ghi định lượng riêng: {sourceAnnotations.join(", ")}.
                Danh sách mua sắm chỉ gồm các nguyên liệu có định lượng; cần kiểm
                tra thêm gia vị và nước theo công thức nguồn.
              </p>
            )}
            {safeUrl(food.sourceUrl || undefined) && (
              <a
                className="text-link"
                href={safeUrl(food.sourceUrl || undefined)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {isPublishedGiCode(food.recipeSource) ? "Xem báo cáo thử nghiệm" : "Xem nguồn Viện Dinh dưỡng"}
              </a>
            )}
          </div>
        </details>
      )}
      {Object.entries(food.allergenEvidence ?? {}).map(([tag, finding]) => {
        const source = safeUrl(finding.sourceUrl);
        const summary = finding.status === "PRESENT" ? "có trong thành phần"
          : finding.status === "ABSENT_CONFIRMED" ? "đã xác minh không có" : "chưa rõ";
        return (
          <p className="fineprint" key={tag}>
            <strong>{foodAllergenLabel(tag)}</strong> · {summary}
            {finding.evidence && <> · {finding.evidence}</>}
            {source && <> · <a className="text-link" href={source} target="_blank" rel="noopener noreferrer">
              {finding.method === "NIN_INGREDIENT_IMAGE" ? "Xem ảnh thành phần" : "Xem nguồn"}
            </a></>}
          </p>
        );
      })}
      {food.allergens.length > 0 && (
        <Alert>
          Thành phần có thể gây dị ứng:{" "}
          <strong>{food.allergens.map(foodAllergenLabel).join(", ")}</strong>. Kiểm tra đầy đủ nguyên
          liệu trước khi dùng.
        </Alert>
      )}
      {!food.browseStudyReference && <><div className="tabs workflow-tabs" aria-label="Thông tin món ăn">
        <button
          className={tab === "ingredients" ? "active" : ""}
          aria-pressed={tab === "ingredients"}
          onClick={() => setTab("ingredients")}
        >
          Nguyên liệu
        </button>
        <button
          className={tab === "steps" ? "active" : ""}
          aria-pressed={tab === "steps"}
          onClick={() => setTab("steps")}
        >
          Cách chuẩn bị
        </button>
        {API_MODE === "api" && !(food.catalogUse === "personal" && food.isHistoricalOnly) &&
          tools.map((entry) => (
            <button
              type="button"
              key={entry.id}
              className={tab === entry.id ? "active" : ""}
              aria-pressed={tab === entry.id}
              onClick={() => setTab(entry.id)}
            >
              {entry.title}
            </button>
          ))}
      </div>
      {tab === "compare" && !chatMealsReady ? (
        compareError ? <Alert error>{compareError}</Alert> : <p role="status">Đang tải danh sách món…</p>
      ) : tool ? (
        <ActionForm
          key={tool.id}
          localOnly={localOnly}
          action={tool.action}
          fixed={tool.fixed}
          choices={{
            "?dish2": dishChoices(userData.foods.filter(item => isListedFood(item) && item.id !== food.id)),
          }}
          renderResult={tool.render}
        />
      ) : tab === "ingredients" ? (
        <div className="ingredient-list">
          {food.catalogUse === "personal" && (
            <p className="fineprint">
              Khối lượng sống cho {wholeRecipe ? `cả món (${food.recipeServings} khẩu phần)` : "một khẩu phần"}.{" "}
              {(food.recipeServings ?? 1) > 1 && (
                <button type="button" className="text-link" onClick={() => change({ whole: wholeRecipe ? null : 1 }, "replace")}>
                  {wholeRecipe ? "Xem một phần" : "Xem cả món"}
                </button>
              )}
            </p>
          )}
          {cooking?.basis === "suggested" && (
            <p className="fineprint">Nguyên liệu và lượng gợi ý cho một phần nấu tại nhà. Ảnh của Viện chỉ minh họa món. Các chỉ số dinh dưỡng trên trang thuộc phần ăn của Viện.</p>
          )}
          {cooking?.basis === "team" && (
            <p className="fineprint">Định lượng cho một khẩu phần theo công thức nhóm.</p>
          )}
          {cooking?.basis === "image" && (
            <p className="fineprint">
              Lượng ghi cho toàn bộ món trong ảnh của Viện.{" "}
              {cooking.portionDivisor && cooking.portionDivisor > 1 && (
                <>Một khẩu phần trên ứng dụng bằng 1/{cooking.portionDivisor} lượng ghi dưới đây.{" "}</>
              )}
              Các thành phần đã nấu chín được ghi theo tên trên ảnh.{" "}
              {safeUrl(food.image) && <a href={safeUrl(food.image)} target="_blank" rel="noreferrer">Đối chiếu ảnh gốc</a>}
            </p>
          )}
          {!cooking && food.ingredientBasis === "source" && (
            <p className="fineprint">
              Định lượng được giữ theo ảnh nguồn; nguồn chưa xác định đầy đủ
              trạng thái sống/chín của nguyên liệu.
            </p>
          )}
          {!cookingItems.length && (
            <Alert>Chưa có danh sách nguyên liệu cho món này.</Alert>
          )}
          {cookingItems.map((i, index) => (
            <div key={`${i.name}-${index}`}>
              <span>{i.name}</span>
              <strong>{ingredientWeightLabel(i.amount)}</strong>
            </div>
          ))}
          {!!cooking?.additional?.length && <>
            <h3>{cooking.basis === "team" ? "Nước dùng để nấu" : "Nguyên liệu gợi ý thêm để tự làm"}</h3>
            {cooking.additional.map(i => (
              <div key={i.name}>
                <span>{i.name}</span>
                <strong>{ingredientWeightLabel(i.amount)}</strong>
              </div>
            ))}
          </>}
        </div>
      ) : (
        <div>
          {cooking?.basis === "image" && <p className="fineprint">Các bước dưới đây là hướng dẫn nấu tại nhà do nhóm biên soạn cho phiên bản này.</p>}
          {cooking?.basis === "suggested" && <p className="fineprint">Các bước áp dụng cho phần nguyên liệu gợi ý nấu tại nhà.</p>}
          {food.preparationGuideKind === "method_based" &&
            food.steps.length > 0 && (
              <Alert>
                Gợi ý dựa trên nguyên liệu và phương pháp chế biến trong danh
                mục. Chưa có công thức nấu hoàn chỉnh được kiểm chứng cho món
                này.
              </Alert>
            )}
          <ol className="recipe-steps" aria-label="Các bước chuẩn bị">
            {!food.steps.length && <li>Chưa có hướng dẫn nấu cho món này.</li>}
            {food.steps.map((s, index) => (
              <li key={index}>{s}</li>
            ))}
          </ol>
        </div>
      )}</>}
      {API_MODE === "demo" && (
        <p className="fineprint">
          Công thức và giá trị dinh dưỡng của món mẫu chỉ dùng để tham khảo.
        </p>
      )}
    </>
  );
}

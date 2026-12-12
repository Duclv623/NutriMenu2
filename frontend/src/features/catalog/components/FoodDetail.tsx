import { Clock3, Heart, Plus, ThumbsDown } from "lucide-react";
import { useState } from "react";
import { foodAllergenLabel, foodCategoryLabel } from "../utils/foodLabels";
import { dishChoices, isListedFood } from "../utils/catalogSelection";
import type { Food, PlanItem } from "../../../types";
import { FoodPhoto } from "./FoodPhoto";
import { OptimizerGenerateDialog } from "../../meals/components/OptimizerGenerateDialog";
import { chatDishRestrictionReasons } from "../../meals/services/mealChangeOptions";
import { useApp } from "../../../store/UserDataProvider";
import { API_MODE } from "../../../lib/config";
import {
  ingredientAmount,
  isCurrentCatalogCode,
  isPublishedGiCode,
  number,
  isSourceFood,
  safeUrl,
  servingLabel,
  sourceNutritionNote,
  carbohydrateLabel,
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
import type { ReactNode } from "react";
import { ActionForm, serviceLabel } from "../../../components/common/ServiceAction";
import {
  AlternativesResult,
  ComparisonResult,
  SafetyResult,
  ServingResult,
  useFoodPreference,
} from "./CatalogTools";

export function FoodDetail({
  food: original,
  onClose,
  plannedItem,
}: {
  food: Food;
  onClose: () => void;
  plannedItem?: PlanItem;
}) {
  const { userData } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const food =
    userData.foods.find((entry) => entry.id === selectedId) ?? original;
  const nutrients = plannedItem && itemNutrition(plannedItem, original);
  return (
    <Modal title="Chi tiết món ăn" onClose={onClose} wide>
      {food.id !== original.id && (
        <Button variant="ghost" onClick={() => setSelectedId(null)}>
          Quay lại {original.name}
        </Button>
      )}
      <DishHeader food={food} />
      {plannedItem && food.id === original.id && (
        <details className="chat-planned-portion dish-planned-portion">
          <summary><h3>Khẩu phần trong thực đơn</h3> · {plannedItem.householdUnitDisplay || servingLabel(food, plannedItem.servingMultiplier)}</summary>
          {nutrients && <Nutrition compact value={nutrients}
            carbLabel={carbohydrateLabel([plannedItem.carbohydrateDefinition ?? food.carbohydrateDefinition])} />}
        </details>
      )}
      <FoodDetailContent key={food.id} food={food} onSelect={setSelectedId} />
    </Modal>
  );
}

function DishHeader({ food }: { food: Food }) {
  const { userData, loadMealData, toast } = useApp();
  const favorite = userData.favorites.includes(food.id);
  const disliked = userData.disliked?.includes(food.id);
  const { pending, save } = useFoodPreference();
  const busy = pending.includes(food.id);
  const [generate, setGenerate] = useState(false);
  const restrictions = chatDishRestrictionReasons(food, userData.profile);
  const canInclude = API_MODE === "api" && food.type2PlanEligible === true
    && !food.isHistoricalOnly && !disliked && !restrictions.length;
  return (
    <header className="dish-overview">
      <FoodPhoto key={food.id} food={food} />
      <div className="dish-overview-info">
        <Badge tone="neutral">{foodCategoryLabel(food.category)}</Badge>
        {food.catalogUse === "lookup" && <Badge tone="neutral">Chỉ tra cứu</Badge>}
        <h2>{food.name}</h2>
        {!!restrictions.length && <Alert>Chỉ tra cứu; chưa thể áp dụng vào thực đơn. {restrictions.join(" ")}</Alert>}
        {food.catalogUse === "personal" ? (
          <p>{food.cookingMethod && `${serviceLabel(food.cookingMethod)} · `}{food.recipeServings} khẩu phần · {food.householdUnitLabel} mỗi phần</p>
        ) : (food.grams != null || food.householdUnitLabel) && <p>Khẩu phần · {servingLabel(food)}</p>}
        {food.minutes != null && <p><Clock3 size={15} /> {food.minutes} phút</p>}
        {!(food.catalogUse === "personal" && food.isHistoricalOnly) && <div className="actions">
          <Button
            variant="secondary"
            onClick={() => void save(food, favorite ? null : "favorite")}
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
              variant="secondary"
              disabled={busy || disliked}
              onClick={() => void save(food, "dislike")}
              aria-pressed={!!disliked}
            >
              <ThumbsDown size={17} />{" "}
              {disliked ? "Đã đánh dấu không thích" : "Không thích"}
            </Button>
          )}
          {canInclude && <Button onClick={() => void loadMealData().then(() => setGenerate(true)).catch((e: Error) => toast(e.message))}><Plus size={17} />Thêm vào thực đơn</Button>}
        </div>}
      </div>
      {generate && <OptimizerGenerateDialog date={localDate()} initialDishId={food.id} onClose={() => setGenerate(false)} />}
    </header>
  );
}

function GlycemicReview({ review }: { review: NonNullable<Food["glycemicReview"]> }) {
  const { gi, gl, availableCarbG } = review;
  const knownContributions = (review.ingredients ?? []).flatMap(item =>
    item.availableCarbG != null && item.gi != null ? [item.availableCarbG * item.gi / 100] : []);
  const unresolved = (review.ingredients ?? []).filter(item =>
    item.availableCarbG == null || (item.availableCarbG > 0 && item.gi == null));
  return (
    <section aria-label="Đối chiếu GI và GL">
      <strong>
        {review.status === "NOT_APPLICABLE" ? "GI không áp dụng · GL ước tính 0 mỗi khẩu phần"
          : gi == null ? "Chưa đủ căn cứ tính GI và GL"
          : <>GI ước tính {number(gi, 1)} · {gl == null ? "Chưa tính được GL" : `GL ước tính ${number(gl, 2)} mỗi khẩu phần`}</>}
      </strong>
      <p className="fineprint">{review.basis}</p>
      {!!review.ingredients?.length && <details>
        <summary>Định lượng và phép tính theo nguyên liệu</summary>
        <p className="fineprint">Cho một khẩu phần, GL của mỗi nguyên liệu = gam carb khả dụng × GI tham chiếu ÷ 100.
          GL món là tổng các đóng góp. GI món = 100 × tổng GL ÷ tổng gam carb khả dụng (thang glucose = 100).</p>
        <ul className="fineprint">
          {review.ingredients.map((item, index) => <li key={index}>
            <strong>{item.name} · {item.amount}</strong>{" — "}
            {item.availableCarbG == null ? "Chưa rõ lượng carb khả dụng"
              : <>{number(item.availableCarbG, 5)} g carb khả dụng</>}
            {item.gi != null && item.availableCarbG != null
              ? <> · GI tham chiếu {item.gi} · đóng góp GL ≈ {number(item.availableCarbG * item.gi / 100, 3)}</>
              : item.availableCarbG === 0 ? " · đóng góp GL 0" : " · chưa tính được đóng góp GL"}
            <br />{item.note} {item.giSource && safeUrl(item.giSource) &&
              <a href={safeUrl(item.giSource)} target="_blank" rel="noreferrer">Nguồn GI</a>}
          </li>)}
        </ul>
        {review.status === "INSUFFICIENT" && knownContributions.length > 0 && unresolved.length > 0 &&
          <p className="fineprint">Các nguyên liệu có GI tham chiếu đóng góp khoảng{" "}
            {number(knownContributions.reduce((sum, value) => sum + value, 0), 3)} GL mỗi khẩu phần.
            Cần thêm dữ liệu của {unresolved.map(item => item.name.toLocaleLowerCase("vi")).join(", ")} để tính cả món.</p>}
      </details>}
      {gi != null && gl != null && availableCarbG != null && <p className="fineprint">
        GL mỗi khẩu phần ≈ {number(gi, 1)} × {number(availableCarbG, 4)} g carb khả dụng ÷ 100 ≈ {number(gl, 2)}.
      </p>}
      <ul className="fineprint">
        {review.sources.filter(s => safeUrl(s.url)).map(s => <li key={s.url}>
          <a href={safeUrl(s.url)} target="_blank" rel="noreferrer">{s.title}</a>
        </li>)}
      </ul>
    </section>
  );
}

function FoodDetailContent({
  food,
  onSelect,
}: {
  food: Food;
  onSelect: (id: string) => void;
}) {
  const { userData, loadMealData, toast } = useApp();
  const [tab, setTab] = useState("ingredients");
  const [wholeRecipe, setWholeRecipe] = useState(false);
  const cooking = food.cookingIngredients;
  const cookingItems = cooking?.items ?? food.ingredients.map(item => ({
    name: item.name,
    amount: item.recipeWeightG != null
      ? `${number(wholeRecipe ? item.recipeWeightG : item.grams, 2)} g`
      : ingredientAmount(item),
  }));
  let sourceAnnotations: string[] = [];
  const currentSource = food.nutritionBasis === "NIN_SOURCE_PORTION" ||
    isCurrentCatalogCode(food.recipeSource ?? "");
  let portionReviewNote = "";
  let portionSources: string[] = [];
  let sourceGiStatus = "";
  let measuredGiSourceUrl: string | undefined;
  let pendingGiReference: { gi: number; url?: string } | undefined;
  let screeningGl: number | undefined;
  let referenceNutritionUrl: string | undefined;
  let sourceGlIsBound = false;
  let sourceGiIsBound = false;
  try {
    const quality = JSON.parse(food.nutritionQualityJson || "{}");
    portionReviewNote = typeof quality.portionReviewNote === "string" ? quality.portionReviewNote : "";
    portionSources = Array.isArray(quality.portionReviewSources) ? quality.portionReviewSources.filter((url: unknown) => typeof url === "string" && safeUrl(url)) : [];
    sourceGiStatus = String(
      quality.glycemicEvidence?.status ||
        quality.perFieldEvidence?.estimatedGi?.giStatus ||
        "",
    );
    const measuredGi = quality.perFieldEvidence?.estimatedGi;
    if (measuredGi?.method === "MATCHED_MEASURED_GI" && typeof measuredGi.sourceUrl === "string") {
      measuredGiSourceUrl = safeUrl(measuredGi.sourceUrl);
    }
    const glycemicReference = quality.glycemicEvidence?.reference;
    if (glycemicReference?.referenceMatch && typeof glycemicReference.referenceGi === "number") {
      pendingGiReference = {
        gi: glycemicReference.referenceGi,
        url: typeof glycemicReference.sourceUrl === "string" ? safeUrl(glycemicReference.sourceUrl) : undefined,
      };
    }
    const screeningValue = quality.glycemicEvidence?.screening?.screeningGl;
    if (typeof screeningValue === "number") screeningGl = screeningValue;
    const reference = quality.perFieldEvidence?.sodiumMg;
    if (reference?.method === "SCALED_REFERENCE_COMPOSITION" && typeof reference.sourceUrl === "string") {
      referenceNutritionUrl = safeUrl(reference.sourceUrl);
    }
    sourceGlIsBound = String(
      quality.perFieldEvidence?.glycemicLoad?.method || "",
    ).startsWith("GL_UPPER_BOUND");
    sourceGiIsBound = String(
      quality.perFieldEvidence?.estimatedGi?.method || "",
    ).includes("BOUND");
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
    advanced?: string[];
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
      id: "safety",
      title: "Đối chiếu hồ sơ",
      action: serviceAction("catalog", "POST", "dishes/{id}/safety-check"),
      fixed: { "{id}": food.id },
      advanced: ["maxAllowedGlPerMeal", "patientContraindications"],
      render: (value: unknown) => <SafetyResult value={value} />,
    },
    {
      id: "similar",
      title: "Món tương đương",
      action: serviceAction("catalog", "GET", "dishes/{id}/alternatives"),
      fixed: { "{id}": food.id },
      render: (value: unknown) => (
        <AlternativesResult value={value} onSelect={onSelect} />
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
      {Object.values(food.nutrition).some(value => value != null) && <section className="dish-nutrition">
        <h3>{food.catalogUse === "personal" ? "Dinh dưỡng ước tính mỗi khẩu phần" : "Dinh dưỡng mỗi khẩu phần"}</h3>
        <Nutrition knownOnly value={food.nutrition} carbLabel={food.catalogUse === "personal" ? "Carbohydrate thuần" : carbohydrateLabel([food.carbohydrateDefinition])} />
      </section>}
      {(isSourceFood(food) || food.nutritionBasis === "NHOM_RECIPE") && (
        <details className="dish-evidence">
          <summary>GI, GL và nguồn dữ liệu</summary>
          <div className="stack">
            {!food.browseStudyReference && <p className="fineprint">
              {sourceNutritionNote(food)}
            </p>}
            {food.glycemicReview && <GlycemicReview review={food.glycemicReview} />}
            {!food.glycemicReview && (currentSource || food.nutritionBasis === "NHOM_RECIPE") && (
              <p className="fineprint">
                {food.type2GiReference ? <>
                  GI tham chiếu {number(food.type2GiReference.gi, 2)} của mẫu {food.type2GiReference.food}.
                  {food.type2GiReference.screeningGl != null && (
                    <> GL ước tính {number(food.type2GiReference.screeningGl, 2)} cho một khẩu phần, tính bằng GI tham chiếu × {
                      food.type2GiReference.availableCarbG != null
                        ? `${number(food.type2GiReference.availableCarbG, 2)} g carb khả dụng`
                        : food.nutritionBasis === "NHOM_RECIPE" ? "carb khả dụng" : "glucid nguồn NIN"
                    } ÷ 100.</>
                  )}{" "}
                  {food.type2GiReference.limitation}{" "}
                  <a href={safeUrl(food.type2GiReference.source)} target="_blank" rel="noreferrer">
                    {food.type2GiReference.locator}
                  </a>
                </> : sourceGiStatus === "PORTION_CARB_LIMIT" ? "Hệ thống giới hạn khẩu phần theo lượng carb của công thức khi chưa có GI tham chiếu." : sourceGiStatus === "LOW_CARB_PROXY" ? "GL thấp ước tính theo quy ước hệ thống. Giá trị GI và GL còn thiếu." : sourceGiStatus === "NOT_APPLICABLE_ZERO_CARBOHYDRATE"
                  ? "GI không áp dụng. GL bằng 0 vì khẩu phần đã đối chiếu không có carbohydrate khả dụng."
                  : sourceGiStatus === "LOW_CARB_GL_SCREENING" || sourceGiStatus === "LOW_CARB_CONSERVATIVE_GL_UPPER_BOUND"
                    ? `GL sàng lọc${screeningGl === undefined ? "" : ` ${number(screeningGl, 2)}`} theo giả định GI 100 và lượng Glucid theo nguồn NIN. GI và GL của món đang chờ xác minh.`
                    : sourceGiStatus === "REFERENCE_PENDING_MATCH" && pendingGiReference
                      ? <>GI {number(pendingGiReference.gi, 2)} của mẫu tham chiếu. Cần xác minh mẫu và lượng carbohydrate khả dụng của khẩu phần NIN trước khi tính GL. {pendingGiReference.url && <a href={pendingGiReference.url} target="_blank" rel="noreferrer">Nguồn GI tham chiếu</a>}</>
                    : sourceGiStatus === "MATCHED_MEASURED_GI"
                    ? <>{typeof food.estimatedGi === "number" && typeof food.glycemicLoad === "number"
                          ? <>GI {number(food.estimatedGi, 2)} · GL {number(food.glycemicLoad, 2)} {food.browseStudyReference ? "theo phần thử" : "mỗi khẩu phần"}.</>
                          : "GI theo phép đo của mẫu đã đối chiếu. GL tính theo khẩu phần."}{" "}
                        {measuredGiSourceUrl && <a href={measuredGiSourceUrl} target="_blank" rel="noreferrer">Nguồn phép đo GI</a>}</>
                    : "Chưa có dữ liệu GI và GL đã đối chiếu cho món này."}
              </p>
            )}
            {portionReviewNote && <p className="fineprint">{portionReviewNote}{" "}
              {portionSources.map((url, index) => <a key={url} href={safeUrl(url)} target="_blank" rel="noreferrer">[Nguồn {index + 1}] </a>)}
            </p>}
            {referenceNutritionUrl && (
              <p className="fineprint">
                Một số chỉ số dinh dưỡng, gồm natri, được quy đổi từ bảng thành phần thực phẩm.{" "}
                <a href={referenceNutritionUrl} target="_blank" rel="noreferrer">Xem bảng thành phần</a>
              </p>
            )}
            {!food.glycemicReview && sourceGiStatus && !currentSource && food.nutritionBasis !== "NHOM_RECIPE" && (
              <p className="fineprint">
                {sourceGiStatus === "NOT_APPLICABLE_ZERO_CARBOHYDRATE"
                  ? "GI không áp dụng vì món không có carbohydrate khả dụng theo dữ liệu đã đối chiếu."
                  : sourceGiStatus === "LOW_CARB_CONSERVATIVE_GL_UPPER_BOUND"
                    ? "GL dùng giả định GI 100 để sàng lọc. GI và GL của món đang chờ xác minh."
                    : sourceGiStatus === "MATCHED_MEASURED_GI"
                    ? "GI lấy từ phép đo của mẫu đã đối chiếu. GL tính theo carbohydrate khả dụng của khẩu phần này."
                    : sourceGiStatus === "REFERENCE_PENDING_MATCH" ||
                      sourceGiStatus === "SOURCE_GI_REQUIRES_PORTION_CARB_REVIEW"
                      ? "Có dữ liệu GI tham chiếu đang được đối chiếu với món và khẩu phần."
                      : sourceGiStatus === "NOT_APPLICABLE"
                        ? "GI không áp dụng cho món không có hoặc chỉ có lượng carbohydrate nhỏ; giá trị 0 trong dữ liệu là ký hiệu kỹ thuật, không phải GI được đo."
                        : sourceGiIsBound
                          ? "GI dùng giá trị giả định 100 để kiểm tra khi còn thành phần chưa xác định. Đây không phải GI được đo hoặc cận trên sinh lý được bảo đảm; GL cũng dựa trên giả định này."
                          : "GI của món được ước tính từ nguyên liệu và dữ liệu tham chiếu; chưa có phép đo GI của chính món này."}{" "}
                {sourceGlIsBound &&
                  "GL dùng giả định kiểm tra GI 100 cho lượng carbohydrate đã công bố, không coi GL bằng 0; đây không phải cận trên đáp ứng sinh lý được bảo đảm."}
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
          liệu và nguy cơ nhiễm chéo trước khi dùng.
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
              onClick={() => {
                if (entry.id === "compare" || entry.id === "similar") {
                  void loadMealData().then(() => setTab(entry.id)).catch((e: Error) => toast(e.message));
                } else setTab(entry.id);
              }}
            >
              {entry.title}
            </button>
          ))}
      </div>
      {tool ? (
        <ActionForm
          key={tool.id}
          action={tool.action}
          fixed={tool.fixed}
          advanced={tool.advanced}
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
                <button type="button" className="text-link" onClick={() => setWholeRecipe(!wholeRecipe)}>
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
              Lượng ghi cho toàn bộ món trong ảnh của Viện. Các thành phần đã nấu chín được ghi theo tên trên ảnh.{" "}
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
              <strong>{i.amount}</strong>
            </div>
          ))}
          {!!cooking?.additional?.length && <>
            <h3>{cooking.basis === "team" ? "Nước dùng để nấu" : "Nguyên liệu gợi ý thêm để tự làm"}</h3>
            {cooking.additional.map(i => <div key={i.name}><span>{i.name}</span><strong>{i.amount}</strong></div>)}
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

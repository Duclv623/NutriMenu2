import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Alert, Button, Checkbox, IconButton, Modal, Nutrition } from "../../../components/common/ui";
import { serviceLabel } from "../../../components/common/ServiceAction";
import { cookingMethods, dishRoles, mealSlots } from "../../../lib/serviceActions";
import type { CatalogNutrients, Food } from "../../../types";
import { foodService, type PersonalRecipe } from "../services/foodService";
import { foodCategoryLabel } from "../utils/foodLabels";
import { RecipeIngredients, type RecipeRow } from "./RecipeIngredients";
import "./recipes.css";

function RecipePreview({ value }: { value: CatalogNutrients }) {
  return <section className="recipe-preview" aria-live="polite">
    <h3>Dinh dưỡng ước tính mỗi khẩu phần</h3>
    <Nutrition value={value} carbLabel="Carbohydrate thuần" />
  </section>;
}

export function RecipeEditor({ food, onClose, onSaved }: {
  food?: Food;
  onClose: () => void;
  onSaved: (saved: Food) => void;
}) {
  const [name, setName] = useState(food?.name ?? "");
  const [role, setRole] = useState(food?.role ?? "");
  const [method, setMethod] = useState(food?.cookingMethod ?? "");
  const [servings, setServings] = useState(String(food?.recipeServings ?? 1));
  const [unit, setUnit] = useState(food?.householdUnitLabel ?? "1 phần");
  const [image, setImage] = useState(food?.image ?? "");
  const [slots, setSlots] = useState(food?.mealSlots ?? []);
  const [rows, setRows] = useState<RecipeRow[]>(() => food ? food.ingredients.map((row, key) => ({
    key, ingredient: { id: Number(row.id), nameVi: row.name },
    weight: String(row.recipeWeightG ?? row.grams ?? ""), main: !!row.mainIngredient,
  })) : [{ key: 0, weight: "", main: true }]);
  const [steps, setSteps] = useState(() =>
    (food?.preparationGuideKind === "personal_recipe" ? food.steps : []).map((text, key) => ({ text, key })));
  const key = useRef(Math.max(rows.length, steps.length));
  const [preview, setPreview] = useState<CatalogNutrients>();
  const [busy, setBusy] = useState<"preview" | "save" | null>(null);
  const [error, setError] = useState("");
  const version = useRef(0);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error || preview) result.current?.scrollIntoView({ block: "nearest" });
  }, [error, preview]);

  function invalidate() {
    version.current++;
    setPreview(undefined);
    setError("");
  }

  function moveStep(index: number, delta: number) {
    const next = steps.slice();
    next.splice(index + delta, 0, next.splice(index, 1)[0]);
    setSteps(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "preview"
      ? "preview" : "save";
    const current = version.current;
    setError("");
    try {
      if (!name.trim() || !unit.trim()) throw new Error("Vui lòng nhập tên món và đơn vị khẩu phần.");
      const count = Number(servings);
      if (!Number.isSafeInteger(count) || count < 1) throw new Error("Số khẩu phần phải là số nguyên dương.");
      if (!slots.length) throw new Error("Chọn ít nhất một bữa ăn phù hợp.");
      if (!rows.length) throw new Error("Thêm ít nhất một nguyên liệu.");
      const ids = new Set<number>();
      const recipeItems = rows.map(({ ingredient, weight, main }, index) => {
        if (!ingredient) throw new Error(`Hãy chọn nguyên liệu ${index + 1} từ danh mục.`);
        if (ids.has(ingredient.id)) throw new Error(`“${ingredient.nameVi}” bị trùng. Hãy gộp định lượng vào một dòng.`);
        ids.add(ingredient.id);
        const grams = Number(weight);
        if (!(grams >= 0.1)) throw new Error("Khối lượng nguyên liệu phải từ 0,1 g.");
        if (grams / count < 0.01 || grams / count > 9999.99)
          throw new Error(`Mỗi phần cần từ 0,01 đến 9.999,99 g ${ingredient.nameVi}. Hãy kiểm tra số gam và số khẩu phần.`);
        return { ingredientId: ingredient.id, rawWeightG: grams, mainIngredient: main };
      });
      const recipe: PersonalRecipe = {
        nameVi: name.trim(), dishRole: role, cookingMethod: method, recipeServings: count,
        mealSlots: slots, householdUnitLabel: unit.trim(), imageUrl: image.trim() || undefined,
        recipeItems, preparationSteps: steps.map(step => step.text.trim()).filter(Boolean),
      };
      setBusy(action);
      if (action === "preview") {
        const value = await foodService.previewRecipe(recipe);
        if (current === version.current) setPreview(value);
      } else {
        onSaved(await foodService.saveRecipe(recipe, food?.id));
      }
    } catch (failure) {
      if (current === version.current) setError((failure as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return <Modal wide title={food ? "Sửa công thức" : "Nhập công thức"} onClose={() => { if (busy !== "save") onClose(); }}>
    <form className="recipe-editor" onSubmit={submit} onChange={() => setError("")}>
      <fieldset disabled={busy === "save"}>
        <section className="recipe-section">
          <h3>Thông tin món ăn</h3>
          <div className="recipe-fields">
            <label className="recipe-full">Tên món
              <input required maxLength={200} placeholder="Ví dụ Ức gà áp chảo" value={name} onChange={e => setName(e.target.value)} />
            </label>
            <label>Nhóm món
              <select required value={role} onChange={e => setRole(e.target.value)}>
                <option value="">Chọn nhóm món</option>
                {dishRoles.map(item => <option key={item} value={item}>{foodCategoryLabel(item)}</option>)}
              </select>
            </label>
            <label>Cách chế biến
              <select required value={method} onChange={e => { setMethod(e.target.value); invalidate(); }}>
                <option value="">Chọn cách chế biến</option>
                {cookingMethods.map(item => <option key={item} value={item}>{serviceLabel(item)}</option>)}
              </select>
            </label>
            <label>Số khẩu phần
              <input type="number" required min="1" step="1" value={servings}
                onChange={e => { setServings(e.target.value); invalidate(); }} />
            </label>
            <label>Đơn vị khẩu phần
              <input required maxLength={100} placeholder="Ví dụ 1 đĩa" value={unit} onChange={e => setUnit(e.target.value)} />
            </label>
            <fieldset className="recipe-full">
              <legend>Bữa ăn phù hợp</legend>
              <div className="recipe-slots">
                {mealSlots.map(slot => (
                  <Checkbox key={slot} checked={slots.includes(slot)}
                    onChange={checked => setSlots(current => {
                      if (!checked) return current.filter(value => value !== slot);
                      return slot === "LUNCH" || slot === "DINNER"
                        ? [...current.filter(value => value === "LUNCH" || value === "DINNER"), slot]
                        : [slot];
                    })}>
                    {serviceLabel(slot)}
                  </Checkbox>
                ))}
              </div>
            </fieldset>
            <label className="recipe-full">Đường dẫn ảnh (tùy chọn)
              <input type="url" maxLength={500} placeholder="https://…" value={image}
                onChange={e => setImage(e.target.value)} />
            </label>
          </div>
        </section>
        <RecipeIngredients rows={rows} nextKey={() => key.current++}
          update={next => { setRows(next); invalidate(); }} />
        <section className="recipe-section">
          <h3>Các bước chế biến <span className="fineprint">(tùy chọn)</span></h3>
          {steps.map((step, index) => (
            <div className="recipe-step" key={step.key}>
              <label>Bước {index + 1}
                <textarea rows={2} value={step.text} onChange={e => setSteps(steps.map(row =>
                  row.key === step.key ? { ...row, text: e.target.value } : row))} />
              </label>
              <div>
                <IconButton type="button" label={`Đưa bước ${index + 1} lên`} disabled={!index}
                  onClick={() => moveStep(index, -1)}><ArrowUp size={16} /></IconButton>
                <IconButton type="button" label={`Đưa bước ${index + 1} xuống`} disabled={index === steps.length - 1}
                  onClick={() => moveStep(index, 1)}><ArrowDown size={16} /></IconButton>
                <IconButton type="button" label={`Xóa bước ${index + 1}`}
                  onClick={() => setSteps(steps.filter(row => row.key !== step.key))}><Trash2 size={16} /></IconButton>
              </div>
            </div>
          ))}
          <Button type="button" variant="secondary" onClick={() => setSteps([...steps, { key: key.current++, text: "" }])}>
            <Plus size={16} /> Thêm bước
          </Button>
        </section>
      </fieldset>
      <div ref={result}>
        {preview && <RecipePreview value={preview} />}
        {error && <Alert error>{error}</Alert>}
        <div className="modal-actions">
          <Button type="button" variant="ghost" disabled={busy === "save"} onClick={onClose}>Hủy</Button>
          <Button type="submit" value="preview" variant="secondary" busy={busy === "preview"} disabled={!!busy}>
            Xem trước dinh dưỡng
          </Button>
          <Button type="submit" value="save" busy={busy === "save"} disabled={!!busy}>Lưu công thức</Button>
        </div>
      </div>
    </form>
  </Modal>;
}

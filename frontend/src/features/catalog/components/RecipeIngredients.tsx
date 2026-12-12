import { useEffect, useId, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { Alert, Button, Checkbox, IconButton } from "../../../components/common/ui";
import { findRecipeIngredients } from "../../../lib/serviceActions";

type Choice = { id: number; nameVi: string };
export type RecipeRow = {
  key: number;
  ingredient?: Choice;
  weight: string;
  main: boolean;
};

function IngredientPicker({ index, selected, onChange }: {
  index: number;
  selected?: Choice;
  onChange: (choice?: Choice) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState(selected?.nameVi ?? "");
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Choice[]>([]);
  const [cursor, setCursor] = useState(-1);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setItems([]);
    setCursor(-1);
    setError("");
    const timer = setTimeout(() => {
      void findRecipeIngredients(query.trim())
        .then(({ content }) => { if (active) setItems(content); })
        .catch((e: Error) => { if (active) setError(e.message); })
        .finally(() => { if (active) setLoading(false); });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open]);

  function select(choice: Choice) {
    setQuery(choice.nameVi);
    setOpen(false);
    onChange(choice);
  }

  return <div className="recipe-picker">
    <div className="search-input">
      <Search size={16} aria-hidden />
      <input
        role="combobox" required autoComplete="off" placeholder="Tìm nguyên liệu…"
        aria-label={`Nguyên liệu ${index + 1}`} aria-expanded={open}
        aria-controls={id} aria-autocomplete="list"
        aria-activedescendant={open && cursor >= 0 ? `${id}-${cursor}` : undefined}
        value={query}
        onFocus={(event) => { event.target.select(); setOpen(true); }}
        onClick={() => setOpen(true)}
        onChange={(event) => { setQuery(event.target.value); setOpen(true); onChange(); }}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.stopPropagation();
            setOpen(false);
          }
          if (event.key === "Enter") {
            event.preventDefault();
            if (open && items[cursor]) select(items[cursor]);
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            if (!items.length) return;
            const next = event.key === "ArrowDown" ? (cursor + 1) % items.length :
              cursor <= 0 ? items.length - 1 : cursor - 1;
            setCursor(next);
            document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
          }
        }}
      />
    </div>
    {open && <div className="recipe-options" id={id} role="listbox" aria-label="Kết quả tìm nguyên liệu">
      {loading ? <span>Đang tìm…</span> : error ? <Alert error>{error}</Alert> :
        !items.length ? <span>Chưa tìm thấy nguyên liệu phù hợp. Thử tên khác.</span> :
        items.map((item, i) => (
          <button type="button" tabIndex={-1} key={item.id} id={`${id}-${i}`}
            role="option" aria-selected={cursor === i}
            onMouseDown={event => event.preventDefault()}
            onClick={() => select(item)}>{item.nameVi}</button>
        ))}
    </div>}
  </div>;
}

export function RecipeIngredients({ rows, update, nextKey }: {
  rows: RecipeRow[];
  update: (next: RecipeRow[]) => void;
  nextKey: () => number;
}) {
  const edit = (key: number, patch: Partial<RecipeRow>) =>
    update(rows.map(row => row.key === key ? { ...row, ...patch } : row));

  return <section className="recipe-section">
    <h3>Nguyên liệu</h3>
    <p className="fineprint">Nhập khối lượng sống cho <strong>toàn bộ món</strong>. Chọn từng nguyên liệu từ danh mục.</p>
    {rows.map((row, index) => (
      <div className="recipe-line" key={row.key}>
        <IngredientPicker index={index} selected={row.ingredient}
          onChange={ingredient => edit(row.key, { ingredient })} />
        <label className="recipe-grams">
          <input type="number" required min="0.1" max="99999999.99" step="0.01"
            aria-label={`Khối lượng nguyên liệu ${index + 1} (g)`} placeholder="Số gam"
            value={row.weight} onChange={e => edit(row.key, { weight: e.target.value })} />
          <span>g</span>
        </label>
        <Checkbox checked={row.main} onChange={main => edit(row.key, { main })}>Nguyên liệu chính</Checkbox>
        <IconButton label={`Xóa nguyên liệu ${index + 1}`} type="button"
          onClick={() => update(rows.filter(item => item.key !== row.key))}><Trash2 size={16} /></IconButton>
      </div>
    ))}
    <Button type="button" variant="secondary"
      onClick={() => update([...rows, { key: nextKey(), weight: "", main: !rows.length }])}>
      <Plus size={16} /> Thêm nguyên liệu
    </Button>
  </section>;
}

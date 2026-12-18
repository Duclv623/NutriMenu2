import { useEffect, useState } from "react";
import { usePageQuery } from "../../../lib/usePageQuery";
import { CatalogReview } from "../components/CatalogReview";
import { MealTemplateEditor } from "../components/MealTemplateEditor";
import { Carrot, ChevronRight, ListChecks, Search, SlidersHorizontal, UtensilsCrossed } from "lucide-react";
import { Navigate } from "react-router-dom";
import { ActionForm, asObject, ResultValue, type ActionData } from "../../../components/common/ServiceAction";
import { Alert, Button, Loading, Modal, PageTitle } from "../../../components/common/ui";
import { API_MODE } from "../../../lib/config";
import {
  actionKey,
  isAdminAction,
  serviceAccess,
  serviceAction,
  serviceActions,
  type Action,
} from "../../../lib/serviceActions";
import { useApp } from "../../../store/UserDataProvider";

const groups = [
  { id: "ingredients", title: "Nguyên liệu", icon: Carrot },
  { id: "dishes", title: "Danh mục món ăn", icon: UtensilsCrossed },
  { id: "solver", title: "Cấu hình thực đơn", icon: SlidersHorizontal },
  { id: "diagnostics", title: "Kiểm tra dữ liệu", icon: ListChecks },
] as const;

function actionGroup(path: string) {
  if (path.startsWith("internal/") || path.includes("/diagnostics/") ||
      /\/(audit-logs|metrics\/summary|dry-run|benchmark-profiles)$/.test(path))
    return "diagnostics";
  if (path.startsWith("admin/optimizer/")) return "solver";
  return path.startsWith("admin/dishes") ? "dishes" : "ingredients";
}

const operations = serviceActions.filter(
  (action) =>
    isAdminAction(action) ||
    action.path.startsWith("internal/dishes/") ||
    action.path === "internal/optimizer/capabilities",
);

function IngredientResults({ value, method }: { value: unknown; method: Action["method"] }) {
  const { toast } = useApp();
  const [rows, setRows] = useState<ActionData[]>(() =>
    asObject(value) && Array.isArray(value.content) ? value.content.filter(asObject) : []);
  const [editing, setEditing] = useState<{ row: ActionData; action: Action }>();
  function select(row: ActionData, verb: "PUT" | "DELETE") {
    setEditing({ row, action: serviceAction("catalog", verb, "admin/ingredients/{id}") });
  }
  if (!rows.length) return <p>Không có nguyên liệu phù hợp với bộ lọc.</p>;
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Kết quả tìm nguyên liệu">
      {editing && <Modal wide title={editing.action.label} onClose={() => setEditing(undefined)}>
        <ActionForm action={editing.action}
          fixed={{ "{id}": String(editing.row.id) }}
          initial={Object.fromEntries(editing.action.fields.filter((field) => field.name !== "{id}").map((field) => {
            const raw = editing.row[field.name];
            return [field.name, Array.isArray(raw) ? raw.map(String) : String(raw ?? field.initial ?? "")];
          }))}
          description={<p>{String(editing.row.nameVi)} · {String(editing.row.vfcCode)} · ID {String(editing.row.id)}</p>}
          onSuccess={(saved) => {
            setRows(rows.flatMap((row) => row.id !== editing.row.id ? [row] : asObject(saved) ? [saved] : []));
            toast(editing.action.method === "DELETE" ? "Đã xóa nguyên liệu." : "Đã cập nhật nguyên liệu.");
            setEditing(undefined);
          }}
        />
      </Modal>}
      <table>
        <caption>Danh sách nguyên liệu</caption>
        <thead><tr><th>Nguyên liệu</th><th>Mã nguyên liệu</th><th>Năng lượng (kcal/100 g)</th><th>Thao tác</th><th>Chi tiết</th></tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={String(row.id)}>
            <th scope="row">{String(row.nameVi ?? "—")}<br /><small>ID {String(row.id)}</small></th>
            <td>{String(row.vfcCode ?? "—")}</td>
            <td>{String(row.caloriesPer100g ?? "—")}</td>
            <td>{row.sourceLocked || row.componentSource != null ? <small>Nguồn · Chỉ đọc</small> :
              <div className="actions">
                {method !== "DELETE" && <Button variant="secondary" onClick={() => select(row, "PUT")}>Sửa</Button>}
                {method !== "PUT" && <Button variant="danger" onClick={() => select(row, "DELETE")}>Xóa</Button>}
              </div>}
            </td>
            <td><details><summary>Xem</summary><ResultValue value={row} /></details></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function IngredientLookup({ method }: { method: Action["method"] }) {
  return <ActionForm action={serviceAction("catalog", "GET", "admin/ingredients")}
    advanced={["?page", "?size"]}
    description={<p className="fineprint">
      Tìm theo tên hoặc mã nguyên liệu. Nguyên liệu nguồn chỉ dùng để tra cứu và lập công thức.
      Muốn thay đổi thành phần dinh dưỡng, hãy thêm nguyên liệu với mã mới.
    </p>}
    renderResult={(value) => <IngredientResults value={value} method={method} />}
  />;
}

export function ServiceAdministration() {
  const { user } = useApp();
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const { params, change } = usePageQuery();
  const group = groups.find(item => item.id === params.get("group"))?.id ?? "ingredients";
  const selected = params.get("tool");
  const search = params.get("tools") ?? "";
  const clearTool = {
    q: null, page: null, usage: null, edit: null, copy: null, template: null, slot: null, result: null,
    ...Object.fromEntries([...params.keys()].filter(key => key.startsWith("filter_")).map(key => [key, null])),
  };
  const setSelected = (tool: string) => change({ ...clearTool, tool });
  const setSearch = (tools: string) => change({ tools }, "replace");
  useEffect(() => {
    if (API_MODE !== "api") return;
    let active = true;
    void serviceAccess()
      .then((access) => {
        if (active) setRole(access.role);
      })
      .catch((failure: Error) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);
  if (API_MODE !== "api") return <Navigate to="/" replace />;
  if (error) return <Alert error>{error}</Alert>;
  if (!role) return <Loading />;
  if (role !== "ADMIN")
    return <Alert error>Cần quyền quản trị để mở trang này.</Alert>;
  const currentGroup = groups.find((item) => item.id === group)!;
  const actions = operations.filter((entry) => actionGroup(entry.path) === group);
  const normalize = (value: string) => value.toLocaleLowerCase("vi")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim();
  const matches = actions.filter((entry) => normalize(entry.label).includes(normalize(search)));
  const action = actions.find((entry) => actionKey(entry) === selected)
    ?? actions.find((entry) => entry.method === "GET")
    ?? actions.find((entry) => entry.path === "admin/dishes" && entry.method === "POST")
    ?? actions[0];

  return (
    <div className="stack-lg admin-page">
      <PageTitle title="Quản trị dinh dưỡng" />
      <nav className="admin-sections" aria-label="Phân hệ quản trị">
        {groups.map(({ id, title, icon: Icon }) => (
          <button type="button" key={id} aria-pressed={id === group}
            onClick={() => {
              if (group === id) return;
              change({ ...clearTool, group: id, tool: null, tools: null });
            }}>
            <Icon size={20} aria-hidden="true" />
            {title}
          </button>
        ))}
      </nav>
      <div className="workflow-admin">
        <section className="panel admin-tools" aria-label="Thao tác quản trị">
          <h2>{currentGroup.title}</h2>
          <select className="admin-action-picker" aria-label="Chọn thao tác quản trị"
            value={action ? actionKey(action) : ""} onChange={(event) => setSelected(event.target.value)}>
            {actions.map((entry) => <option key={actionKey(entry)} value={actionKey(entry)}>{entry.label}</option>)}
          </select>
          <label className="admin-search">
            <Search size={17} aria-hidden="true" />
            <input type="search" aria-label="Tìm thao tác trong nhóm" placeholder="Tìm thao tác…"
              value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <div className="admin-tool-list">
            {matches.map((entry) => (
              <button type="button" key={actionKey(entry)} className={entry.method === "DELETE" ? "admin-delete" : undefined} aria-pressed={entry === action}
                onClick={() => setSelected(actionKey(entry))}>
                {entry.label}
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            ))}
            {!matches.length && <div role="status">
              <p>Không tìm thấy thao tác phù hợp.</p>
              <Button variant="secondary" onClick={() => setSearch("")}>Xóa bộ lọc</Button>
            </div>}
          </div>
        </section>
        {action && <section className="panel workflow-panel stack admin-editor" aria-labelledby="admin-action-title">
          <h2 id="admin-action-title">{action.label}</h2>
          {action.path === "admin/dishes" && action.method === "GET" ? <CatalogReview /> :
          action.path === "admin/dishes/{id}" && action.method === "PUT" ? <CatalogReview recipesOnly /> :
          (action.path === "admin/ingredients" && action.method === "GET") || action.path === "admin/ingredients/{id}"
            ? <IngredientLookup key={actionKey(action)} method={action.method} /> :
          action.path === "admin/optimizer/meal-templates/{id}" && action.method === "PUT" ? <MealTemplateEditor action={action} /> :
          <ActionForm key={actionKey(action)} action={action}
            advanced={action.method === "GET" ? ["?page", "?size"] : []}
            description={action.path.endsWith("/recalculate-affected-dishes")
              ? <p className="fineprint">Chỉ tính lại công thức có thể chỉnh sửa. Món nguồn luôn giữ nguyên dinh dưỡng.</p>
              : action.path.endsWith("/bulk-import")
              ? <p className="fineprint">Các dòng trùng mã nguyên liệu nguồn sẽ bị bỏ qua và được báo trong kết quả.</p>
              : undefined}
            renderResult={action.path.endsWith("/bulk-import") ? (value) =>
              asObject(value) && Array.isArray(value.errors) ? <>
                <p>Đã thêm {String(value.insertedCount)} và cập nhật {String(value.updatedCount)} nguyên liệu.</p>
                {!!value.errors.length && <Alert error>
                  <strong>{value.errors.length} dòng không được lưu</strong>
                  <ResultValue value={value.errors} />
                </Alert>}
              </> : <ResultValue value={value} /> : undefined}
            submitLabel={action.label} />}
        </section>}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { CatalogReview } from "../components/CatalogReview";
import { Carrot, ChevronRight, ListChecks, Search, SlidersHorizontal, UtensilsCrossed } from "lucide-react";
import { Navigate } from "react-router-dom";
import { ActionForm, asObject, ResultValue } from "../../../components/common/ServiceAction";
import { Alert, Button, Loading, PageTitle } from "../../../components/common/ui";
import { API_MODE } from "../../../lib/config";
import {
  actionKey,
  isAdminAction,
  serviceAccess,
  serviceActions,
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

function IngredientResults({ value }: { value: unknown }) {
  if (!asObject(value) || !Array.isArray(value.content)) return <ResultValue value={value} />;
  const rows = value.content.filter(asObject);
  if (!rows.length) return <p>Không có nguyên liệu phù hợp với bộ lọc.</p>;
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Kết quả tìm nguyên liệu">
      <table>
        <caption>Danh sách nguyên liệu</caption>
        <thead><tr><th>Nguyên liệu</th><th>Mã nguyên liệu</th><th>Năng lượng (kcal/100 g)</th><th>Chi tiết</th></tr></thead>
        <tbody>{rows.map((row) => (
          <tr key={String(row.id)}>
            <th scope="row">{String(row.nameVi ?? "—")}</th>
            <td>{String(row.vfcCode ?? "—")}</td>
            <td>{String(row.caloriesPer100g ?? "—")}</td>
            <td><details><summary>Xem</summary><ResultValue value={row} /></details></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function ServiceAdministration() {
  const { user } = useApp();
  const [role, setRole] = useState("");
  const [error, setError] = useState("");
  const [group, setGroup] =
    useState<(typeof groups)[number]["id"]>("ingredients");
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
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
              setGroup(id);
              setSelected("");
              setSearch("");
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
          <ActionForm key={actionKey(action)} action={action}
            advanced={action.method === "GET" ? ["?page", "?size"] : []}
            renderResult={action.method === "GET" && action.path === "admin/ingredients"
              ? (value) => <IngredientResults value={value} /> : undefined}
            submitLabel={action.label} />}
        </section>}
      </div>
    </div>
  );
}

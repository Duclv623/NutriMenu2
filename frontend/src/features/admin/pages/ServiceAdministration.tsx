import { useEffect, useState } from "react";
import { Carrot, ChevronRight, ListChecks, Search, SlidersHorizontal, UtensilsCrossed } from "lucide-react";
import { Navigate } from "react-router-dom";
import { ActionForm } from "../../../components/common/ServiceAction";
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
  if (path.startsWith("internal/") || path.includes("/diagnostics/"))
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
    ?? actions.find((entry) => entry.method === "GET") ?? actions[0];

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
          <label className="admin-search">
            <Search size={17} aria-hidden="true" />
            <input type="search" aria-label="Tìm thao tác trong nhóm" placeholder="Tìm thao tác…"
              value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <div className="admin-tool-list">
            {matches.map((entry) => (
              <button type="button" key={actionKey(entry)} aria-pressed={entry === action}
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
          <ActionForm key={actionKey(action)} action={action}
            submitLabel={action.method === "GET" ? "Xem dữ liệu" : undefined} />
        </section>}
      </div>
    </div>
  );
}

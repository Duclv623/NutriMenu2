import { useEffect, useState } from "react";
import { Alert, Button, Loading } from "../../../components/common/ui";
import { json, request } from "../../../lib/api";
import { useApp } from "../../../store/UserDataProvider";

const endpoint = "/admin/catalog/admin/dishes";
const labels = {
  reserve: "Ẩn khỏi danh mục",
  lookup: "Chỉ tra cứu",
  estimate: "Gợi ý theo số liệu ước tính",
  type2: "Đã duyệt cho típ 2",
};
type Usage = keyof typeof labels;
type Row = {
  id: number;
  nameVi: string;
  code: string;
  catalogUse: Usage;
  active: boolean;
  eligibleForType2: boolean;
  supportsEstimates: boolean;
};
type Page = { content: Row[]; total: number };
const size = 12;

export function CatalogReview() {
  const { reload, toast } = useApp();
  const [keyword, setKeyword] = useState("");
  const [usage, setUsage] = useState("all");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<Page>();
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = setTimeout(
      async () => {
        const query = new URLSearchParams({
          keyword: keyword.trim(),
          usage,
          page: String(page),
          size: String(size),
        });
        try {
          const result = await request<Page>(endpoint + "?" + query, {
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;
          setData(result);
          if (!result.content.length && page > 0)
            setPage(Math.max(0, Math.ceil(result.total / size) - 1));
        } catch (failure) {
          if (!controller.signal.aborted) {
            setData(undefined);
            setError((failure as Error).message);
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      keyword ? 250 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [keyword, usage, page, revision]);

  async function save(row: Row, catalogUse?: Usage) {
    setSaving(true);
    setError("");
    try {
      const action = catalogUse ? "classification" : "status";
      await request(endpoint + "/" + row.id + "/" + action, {
        method: "PATCH",
        body: json(catalogUse ? { catalogUse } : { isActive: !row.active }),
      });
      setRevision((value) => value + 1);
      toast("Đã cập nhật " + row.nameVi + ".");
      await reload(true).catch(() =>
        toast("Đã lưu. Hãy tải lại để đồng bộ danh mục."),
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const pages = Math.ceil((data?.total ?? 0) / size);
  return (
    <div className="stack">
      <p className="fineprint">
        Món đang hoạt động sẽ hiện khi được chọn “Chỉ tra cứu” hoặc “Đã duyệt
        cho típ 2”. Chỉ món có đủ dữ liệu mới có thể duyệt cho típ 2.
      </p>
      <label>
        Tên hoặc mã món
        <input
          type="search"
          value={keyword}
          maxLength={200}
          onChange={(event) => {
            setKeyword(event.target.value);
            setPage(0);
          }}
        />
      </label>
      <label>
        Phân loại
        <select
          value={usage}
          onChange={(event) => {
            setUsage(event.target.value);
            setPage(0);
          }}
        >
          <option value="all">Tất cả món chung</option>
          {Object.entries(labels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <Alert error>
          {error}{" "}
          <Button onClick={() => setRevision((n) => n + 1)}>Tải lại</Button>
        </Alert>
      )}
      {loading ? (
        <Loading />
      ) : (
        data && (
          <>
            <p role="status">{data.total} kết quả</p>
            {!!data.content.length && (
              <div
                className="table-wrap"
                role="region"
                aria-label="Duyệt danh mục"
                tabIndex={0}
              >
                <table>
                  <thead>
                    <tr>
                      <th>Món ăn</th>
                      <th>Phân loại</th>
                      <th>Hoạt động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.content.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">
                          {row.nameVi}
                          <br />
                          <small>
                            {row.code} · ID {row.id}
                          </small>
                        </th>
                        <td>
                          <select
                            aria-label={"Phân loại " + row.nameVi}
                            disabled={saving}
                            value={row.catalogUse}
                            onChange={(event) =>
                              void save(row, event.target.value as Usage)
                            }
                          >
                            {Object.entries(labels).map(([key, label]) => (
                              <option
                                key={key}
                                value={key}
                                disabled={
                                  (key === "type2" && !row.eligibleForType2) || (key === "estimate" && !row.supportsEstimates)
                                }
                              >
                                {label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <Button
                            variant="secondary"
                            disabled={saving}
                            onClick={() => void save(row)}
                          >
                            {row.active ? "Tạm tắt" : "Bật lại"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {pages > 1 && (
              <div className="pagination">
                <button
                  disabled={saving || page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  Trang trước
                </button>
                <span>
                  Trang {page + 1} / {pages}
                </span>
                <button
                  disabled={saving || page + 1 >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  Trang sau
                </button>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}

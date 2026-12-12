import { useState } from "react";
import { Copy, Download, Printer, Share2 } from "lucide-react";
import { Button, Modal } from "../../components/common/ui";
import { downloadFile } from "../../utils";
import { useApp } from "../../store/UserDataProvider";

export function ShoppingActions({
  text,
  fileName,
  disabled,
}: {
  text: string;
  fileName: string;
  disabled: boolean;
}) {
  const { toast } = useApp();
  const [fallback, setFallback] = useState<"zalo" | "copy" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast("Đã sao chép danh sách đi chợ.");
    } catch {
      setFallback("copy");
    }
  }
  async function share() {
    const data = { title: "Danh sách đi chợ", text };
    try {
      if (
        navigator.share &&
        (!navigator.canShare || navigator.canShare(data))
      ) {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
    }
    setFallback("zalo");
  }
  return (
    <>
      <div
        className="market-actions panel"
        role="group"
        aria-label="Xuất danh sách"
      >
        <Button variant="secondary" disabled={disabled} onClick={copy}>
          <Copy size={16} />
          Sao chép
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => window.print()}
        >
          <Printer size={16} />
          In
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          onClick={() => downloadFile(fileName, text)}
        >
          <Download size={16} />
          Tải TXT
        </Button>
        <Button
          disabled={disabled}
          onClick={share}
          title="Chọn Zalo trong bảng chia sẻ"
        >
          <Share2 size={16} />
          Zalo
        </Button>
      </div>
      {fallback && (
        <Modal
          title={
            fallback === "zalo" ? "Chia sẻ qua Zalo" : "Sao chép danh sách"
          }
          onClose={() => setFallback(null)}
        >
          <p>
            {fallback === "zalo"
              ? "Sao chép nội dung bên dưới, mở Zalo rồi dán vào cuộc trò chuyện."
              : "Trình duyệt chưa cho phép sao chép tự động. Hãy chọn nội dung bên dưới và sao chép thủ công."}
          </p>
          <textarea
            aria-label="Nội dung danh sách đi chợ"
            readOnly
            rows={10}
            value={text}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
          />
          {fallback === "zalo" && (
            <Button onClick={copy}>
              <Copy size={16} />
              Sao chép
            </Button>
          )}
        </Modal>
      )}
    </>
  );
}

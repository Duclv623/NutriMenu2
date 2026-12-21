import { useState } from "react";
import { Copy } from "lucide-react";
import { Button, Modal } from "../../components/common/ui";
import { useApp } from "../../store/UserDataProvider";

export function ShoppingActions({
  text,
  disabled,
}: {
  text: string;
  disabled: boolean;
}) {
  const { toast } = useApp();
  const [fallback, setFallback] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast("Đã sao chép danh sách đi chợ.");
    } catch {
      setFallback(true);
    }
  }
  return (
    <>
      <Button variant="secondary" disabled={disabled} onClick={copy}>
        <Copy size={16} />
        Sao chép
      </Button>
      {fallback && (
        <Modal title="Sao chép danh sách" onClose={() => setFallback(false)}>
          <p>
            Trình duyệt chưa cho phép sao chép tự động. Hãy chọn nội dung bên dưới và sao chép thủ công.
          </p>
          <textarea
            aria-label="Nội dung danh sách đi chợ"
            readOnly
            rows={10}
            value={text}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
          />
        </Modal>
      )}
    </>
  );
}

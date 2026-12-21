"""Workflow explanations for the connected planner. Never initiate writes here."""
import re


def planner_help(text):
    def has(pattern):
        return re.search(r"\b(?:" + pattern + r")\b", text)

    if has("di ung"):
        if has("khong thich") and has("co phai|nghia la"):
            return "Không thích một món là sở thích. Mình không thể xác định dị ứng từ sở thích hoặc tự cập nhật hồ sơ của bạn."
        if has("chi ghi|khong day du|thieu thanh phan|chac khong"):
            return "Không thể xác nhận món không có dị nguyên khi danh sách thành phần còn thiếu. Cần kiểm tra cả gia vị, nhãn và khả năng tiếp xúc chéo."
        if has("danh sach di ung|mon bi loai"):
            return "Mình không thể bỏ điều kiện dị ứng để đưa món vào lịch. Bạn hãy kiểm tra thành phần và hồ sơ rồi chọn món khác đủ điều kiện."
        return None
    if has("an lai|trung mon|lap mon") and has("duoc khong|co duoc|co the|lam sao|the nao|tai sao|vi sao"):
        return ("Khi tự tạo thực đơn, hệ thống tránh lặp món đạm, món tổng hợp và canh trong hai ngày trước và sau. "
                "Khi tự chọn một món đủ điều kiện, bạn có thể xem các ngày trùng và nhấn “Vẫn chọn món này” cho ngày đang chọn. "
                "Các điều kiện về dị ứng, thực phẩm không ăn và dinh dưỡng vẫn áp dụng.")
    if has("mon") and has("doi|thay|chinh") and has("duoc khong|co duoc|co the|lam sao|the nao|tai sao|vi sao"):
        if has("da bo qua|danh dau bo qua|mon bi bo qua"):
            return "Món đã bỏ qua vẫn được giữ trong lịch sử. Bạn có thể chọn Đổi món / khẩu phần ở món khác chưa ăn. Chỉ phương án đáp ứng điều kiện dinh dưỡng của các món còn lại mới được lưu."
        if has("da an|an roi|ghi nhan an|ghi nhan da an"):
            return "Không thể đổi món đã ghi nhận ăn. Mở Xem thực đơn để kiểm tra. Chỉ khi ghi nhận nhầm, bạn mới cần bấm lại Đã ăn để bỏ ghi nhận rồi xem trước thay đổi."
        if has("da khoa|dang khoa|bi khoa|duoc khoa|dang giu"):
            return "Không thể đổi món đang khóa trong thực đơn cũ. Bạn có thể chọn món khác chưa ăn và chưa khóa để xem trước thay đổi."
    if has("tao lai|lap lai") and has("thuc don|lich") and has("dang co|da co|dang chon|hien tai"):
        return "Ngày đã có thực đơn sẽ không bị ghi đè. Bạn có thể mở Xem thực đơn để đổi từng món hoặc chọn một ngày trống để tạo lịch mới."
    if has("tao theo ho so moi|tao theo ho so vua") and has("doi can nang|cap nhat|sua"):
        return "Bạn lưu cân nặng trong Hồ sơ rồi mở Tạo thực đơn để kiểm tra mục tiêu mới. Bạn muốn tạo cho ngày nào?"
    if has("tao trong [0-9]+ phut") and has("dang voi|kip khong|mat bao lau"):
        return "Mình chưa thể cam kết thời gian tạo. Khi tạo lịch, bạn sẽ thấy trạng thái đang xử lý và kết quả. Bạn muốn tạo thực đơn ngày nào?"
    if has("tao xong") and has("xem.*thuc don vua tao"):
        return "Sau khi lưu thành công, chat sẽ hiển thị ngày và các món vừa tạo. Hãy kiểm tra ngày trên thẻ trước khi hỏi tiếp."
    if has("hai mon|2 mon") and has("ten giong nhau|trung ten|khac ma"):
        return "Bạn mở chi tiết từng món để so mã nguồn, cách chế biến và khẩu phần. Tên giống nhau vẫn có thể là hai bản ghi khác nhau."
    if has("so sanh hai mon|so sanh 2 mon") and has("truoc khi chon"):
        return "Bạn cho mình tên hai món, cách chế biến và lượng muốn so sánh nhé. Cần dùng cùng cơ sở khẩu phần và ghi rõ phần thiếu dữ liệu."
    if has("tao|lap|sinh|tao lai") and has("thuc don|lich|tuan|dang tao|nut tao|trong khi tao"):
        if has("chua hoan thanh|chua dien|thieu ho so"):
            return "Hãy mở Hồ sơ, hoàn thành số đo, mục tiêu, vận động, dị ứng và xác nhận điều kiện lập thực đơn trước khi tạo."
        if has("bam|nhan") and has("hai lan|2 lan|nhieu lan"):
            return "Khi đang tạo, nút gửi bị khóa. Hệ thống kiểm tra ngày đã có lịch trước khi lưu. Nếu mất phản hồi, hãy mở ngày đó để kiểm tra trước khi thử lại."
        if has("dong cua so|tat trang|huy|dung lai|tai lai"):
            return "Đóng cửa sổ hoặc dừng chờ không bảo đảm máy chủ đã hủy yêu cầu. Hãy mở lại Thực đơn và kiểm tra các ngày đã lưu trước khi tạo lại."
        if has("khong thanh cong|that bai|khong co du|khong du mon|vo nghiem"):
            return "Nếu không tìm được phương án hợp lệ, hệ thống không ghi đè lịch cũ hay tự bỏ điều kiện dị ứng. Hãy kiểm tra hồ sơ, món yêu cầu và ngày còn trống rồi thử lại."
        if has("(?<!khong )co mon|kem mon|bat buoc co|bao gom mon"):
            return "Để chọn món bắt buộc, mở Tạo thực đơn và chọn món trong danh sách đủ điều kiện. Hệ thống sẽ kiểm tra hồ sơ và khả năng xếp món trước khi lưu."
        if has("doi muc tieu|sua ho so|doi ho so|doi can nang"):
            return "Lưu thay đổi trong Hồ sơ trước, rồi tải lại và kiểm tra mục tiêu khi tạo. Nếu phiên bản hồ sơ đã đổi trong lúc tạo, cần kiểm tra lại lịch và tạo theo bản mới."
    if has("tuan|trong 7 ngay|bay ngay|ngay chua tao"):
        if has("da co|con lai|thu lai|chi tao|chua tao|that bai"):
            return "Một lần tạo tuần lưu đủ 7 ngày cùng nhau. Nếu có ngày trùng hoặc không tìm được phương án, hãy kiểm tra lịch đã lưu rồi chọn từng ngày còn trống ở chế độ 1 ngày."
        if has("lap lai|trung mon|lap mon"):
            return "Các ngày có thể dùng lại món khi cùng nhóm món và điều kiện hồ sơ giới hạn lựa chọn. Mình không có nhật ký lựa chọn để khẳng định lý do riêng của từng món."
    if has("doi mon|thay mon|ap dung|xem truoc|doi .*mon|phuong an"):
        if has("tab khac|ban cu|phien ban cu"):
            return "Đừng dùng bản xem trước cũ. Hãy tải lại lịch và xem trước lại theo phiên bản mới nhất trước khi áp dụng."
        if has("tai lai|mo lai"):
            return "Chỉ thay đổi đã được máy chủ xác nhận lưu mới có trong lịch khi tải lại. Hãy mở đúng ngày để đối chiếu món và số suất."
        if has("doi|thay") and has("hai mon|2 mon|nhieu mon") and has("cung|mot luc"):
            return "Mỗi lần chỉ thay một món. Hãy xem trước và xác nhận từng lần để hệ thống kiểm tra lại tổng ngày sau mỗi thay đổi."
    if has("khong co (?:mon|phuong an).*phu hop") and has("lam gi|the nao|thu lai"):
        return "Có thể không còn lựa chọn cùng nhóm phù hợp với hồ sơ, khẩu phần và giới hạn cả ngày. Hãy chọn lại món cần đổi hoặc thử số suất khác. Các điều kiện dị ứng vẫn được giữ."
    if has("sao|tai sao|vi sao|ly do") and has("khong (?:duoc|the|cho)|chua (?:duoc|the)") and has("ap dung") and has("mon"):
        return ("Bạn có thể xem các món trong thư viện. Để đổi vào lịch, cần có món cùng nhóm ở bữa được chọn "
                "và một khẩu phần đáp ứng hồ sơ cùng giới hạn cả ngày. Xem lý do dưới thẻ món hoặc chọn ngày khác để kiểm tra.")
    if has("chi tra cuu") and has("them|ap dung|thuc don"):
        return "Món chỉ tra cứu có thể xem chi tiết nhưng chưa đủ điều kiện để thêm vào thực đơn. Hãy chọn món có thể áp dụng rồi xem trước."
    if has("mon tuong duong") and has("thay|doi|ap dung"):
        return "Món tương đương là gợi ý để đối chiếu. Để thay trực tiếp, cần kiểm tra nhóm món, số suất, hồ sơ và tổng ngày ở bước xem trước."
    if has("them mon") and has("thuc don|lich"):
        return "Chat hỗ trợ thay một món đã có. Hãy chọn đúng ngày, bữa và món cần thay, rồi kiểm tra bản xem trước. Nếu ngày đó còn trống, bạn có thể chọn món khi tạo thực đơn."
    if has("hai tab|2 tab|chat cu|cuoc tro chuyen cu|quay lai.*chat"):
        return "Hãy kiểm tra ngày ở ô Thực đơn của từng cuộc trò chuyện. Câu trả lời cũ có thể chứa số liệu lúc trước. Hãy hỏi lại để đọc bản đang lưu của ngày đã chọn."
    if has("thuc don|lich") and has("khong doc duoc|khong truy cap"):
        return "Khi chưa đọc được lịch, mình không tự ước tính món hay báo đã lưu. Hãy kiểm tra kết nối và chọn lại ngày."
    if has("khong muon chon|khong can chon") and has("kien thuc chung|hoi kien thuc"):
        return "Bạn có thể chọn Kiến thức chung trong ô Thực đơn rồi hỏi về món hoặc nguyên liệu."
    if has("anh that|anh minh hoa") and has("mon"):
        return "Mình chưa có thông tin xác minh nguồn ảnh của món. Biểu tượng thay thế chỉ dùng để minh họa khi ảnh chưa có."
    return None

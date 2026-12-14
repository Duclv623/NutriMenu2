# Kiểm thử tạo thực đơn tuần NutriMenu

Ngày đo 14/12/2026. Các phép đo dùng Java 21 trên Windows, OR-Tools 9.14, 12 bộ xử lý logic. Kết quả phụ thuộc tải máy và nhiễu khi tính điểm sở thích. Trung vị là P50. P95 lấy giá trị ở vị trí làm tròn lên của 95% số mẫu sau khi sắp xếp.

## Tốc độ và chất lượng của bộ giải

Mỗi cấu hình chạy khởi động một tuần ở 2.306 kcal, sau đó chạy 5 tuần cho mỗi mức năng lượng. Cùng tập 442 món, 45 món được gắn DISLIKE theo quy tắc lấy mỗi món thứ 10 kể từ phần tử đầu. Trọng số giống cấu hình mặc định. Bộ giải CP-SAT thật chạy trên dữ liệu trong bộ nhớ. Phép đo bao gồm tạo kế hoạch và kiểm tra ở tầng dịch vụ, dùng đối tượng mô phỏng cho kho dữ liệu và Food Catalog.

| Cấu hình | Tuần đạt | Trung vị (s) | P95 (s) | Sai số tuyệt đối trung bình | Lớn nhất | Lượt DISLIKE | Ngày dừng sớm |
|---|---:|---:|---:|---:|---:|---:|---:|
| Tuần tự cũ | 35/35 | 21,324 | 21,530 | 1,334% | 2,994% | 49 | 0/245 |
| Song song | 35/35 | 9,217 | 9,289 | 1,382% | 2,988% | 54 | 0/245 |
| Song song và dừng sớm | 35/35 | 8,730 | 9,568 | 1,196% | 2,990% | 41 | 126/245 |

Cả 735 ngày đều đạt biên năng lượng, có bốn bữa và đạt giới hạn GL, natri, cholesterol. Không ghi nhận vi phạm chống lặp. Không có tuần phải thử lại hay hết hạn trong hai chế độ song song. Nghiệm đầu tiên xuất hiện sau khoảng 1,36 giây ở trung vị khi bật dừng sớm. Đợt sau chỉ bắt đầu khi ngày chậm nhất của đợt hiện tại hoàn thành. Vì vậy 126 ngày dừng sớm trong 245 ngày chưa đủ để đưa trung vị cả tuần xuống 5 giây.

| Mục tiêu (kcal) | Tuần tự cũ (s) | Song song (s) | Song song và dừng sớm (s) | Sai số trung bình khi bật dừng sớm |
|---:|---:|---:|---:|---:|
| 1400 | 21,409 | 9,231 | 6,981 | 1,025% |
| 1800 | 21,362 | 9,206 | 8,076 | 0,864% |
| 2000 | 21,322 | 9,202 | 7,637 | 0,723% |
| 2306 | 21,283 | 9,221 | 7,990 | 1,122% |
| 2600 | 21,293 | 9,235 | 9,168 | 1,363% |
| 2800 | 21,306 | 9,205 | 9,166 | 1,429% |
| 3500 | 21,330 | 9,220 | 9,221 | 1,843% |

| Cấu hình | Nghiệm đầu P50 / P95 (ms) | Trung vị đợt 1 / 2 / 3 (ms) | Hàng đợi P95 (ms) | CPU trung bình (giây CPU/tuần) | Heap lớn nhất khi lấy mẫu (MiB) |
|---|---:|---:|---:|---:|---:|
| Tuần tự cũ | Chưa đo | — | Chưa đo | 40,905 | 44 |
| Song song | 1392 / 1983 | 3083 / 3061 / 3064 | 0 | 40,410 | 135 |
| Song song và dừng sớm | 1356 / 2172 | 3067 / 3047 / 3048 | 0 | 30,384 | 143 |

CPU là thời gian cộng dồn trên các lõi của tiến trình JVM. Heap được lấy mẫu cuối tuần, chưa tính bộ nhớ native của OR-Tools. Có lúc các tiến trình đo chạy đồng thời, do đó các chênh lệch nhỏ về thời gian và chất lượng cần được kiểm chứng thêm. Bản tuần tự cũ dùng mã trước thay đổi với ngân sách 70 giây. Chế độ SEQUENTIAL hiện tại chia ngân sách 15 giây còn lại cho các ngày chưa giải.

### Sai lệch trung bình mỗi ngày ở các tiêu chí mềm

| Cấu hình | Tổng kcal ngoài các khoảng bữa | Carbs (g) | Protein (g) | Chất béo (g) |
|---|---:|---:|---:|---:|
| Tuần tự cũ | 75,43 | 86,67 | 15,11 | 21,50 |
| Song song | 81,11 | 88,62 | 16,31 | 21,50 |
| Song song và dừng sớm | 88,02 | 92,98 | 20,24 | 21,59 |

Sai lệch được lấy theo trị tuyệt đối so với từng mục tiêu. Cột kcal cộng phần thiếu hoặc vượt từng khoảng theo tổng kcal của ngày. Thời gian tối ưu ngắn hơn đi kèm mức lệch trung bình lớn hơn ở phân bổ bữa, Carbs và protein trong mẫu này. Các trọng số và điều kiện dinh dưỡng bắt buộc được giữ nguyên. Sai số năng lượng trung bình giảm và số lần chọn món không thích giảm trong lần đo này.

## Kiểm thử HTTP và PostgreSQL

Đo trên localhost qua `POST /api/meal-plans/generate` với bộ giải PARALLEL_EARLY_STOP, Food Catalog, PostgreSQL 17 và hồ sơ mô phỏng. Đo từ lúc gửi đến lúc nhận đủ nội dung HTTP. Mỗi lượt dùng tài khoản thử nghiệm riêng. Sau mỗi phản hồi, kiểm thử đọc lại dữ liệu đã lưu để kiểm tra số ngày, tài khoản, năng lượng, GL, natri, cholesterol, số bữa và chống lặp. Bỏ tuần khởi động khỏi thống kê. Lượt này dùng danh mục gốc, không gắn thêm 45 sở thích mô phỏng của phép đo trong bộ nhớ.

**35/35 tuần thành công** với 245 ngày đã lưu. Trung vị HTTP 9,170 giây và P95 10,047 giây. Mức chấp nhận trung vị dưới 10 giây đã đạt, mục tiêu 3–5 giây vẫn chưa đạt. Thời gian không bao gồm Gateway, trình duyệt hoặc độ trễ tới User Service thật. Chỉ đo ma trận HTTP cho chế độ mới. Ba chế độ được đối chiếu riêng ở tầng dịch vụ.

| Mục tiêu (kcal) | Lần 1 (ms) | Lần 2 | Lần 3 | Lần 4 | Lần 5 | Trung vị (ms) |
|---:|---:|---:|---:|---:|---:|---:|
| 1.400 | 10047 | 9361 | 6862 | 5380 | 5586 | 6862 |
| 1.800 | 10256 | 6948 | 9364 | 7106 | 5406 | 7106 |
| 2.000 | 9870 | 6474 | 7703 | 9415 | 5240 | 7703 |
| 2.306 | 9379 | 7775 | 6833 | 6186 | 5878 | 6833 |
| 2.600 | 9313 | 8931 | 9367 | 6985 | 9170 | 9170 |
| 2.800 | 8279 | 9382 | 9378 | 9343 | 9355 | 9355 |
| 3.500 | 8894 | 9444 | 9382 | 9382 | 9429 | 9382 |

Các thử nghiệm tải dùng các tài khoản mô phỏng độc lập. Ở lượt đầu bốn tài khoản, executor chỉ kích hoạt thêm luồng sau khi đầy hàng đợi 30 tác vụ. Một yêu cầu trả 503 và không ghi ngày nào. Sau khi cho phép sử dụng đến 8 luồng trước khi xếp hàng, 4/4 yêu cầu thành công trong 9,880–12,047 giây. Lượt hai tài khoản mất 9,097 và 10,168 giây, lượt một tài khoản mất 9,419 giây. Cấu hình vẫn giữ 4 luồng cơ bản, tối đa 8, hàng đợi 30 và tối đa 3 ngày đồng thời trên mỗi tuần.

Ca dị ứng trứng và kiêng thịt bò tạo đủ tuần trong 7,988 giây. Khi có lịch hai phía, món chỉ định bị trùng trả 422. Đổi sang món hợp lệ tạo đủ tuần trong 5,985 giây. Hai yêu cầu cùng tài khoản trên cùng ngày trả về 200 và 409. Các thử nghiệm hủy tác vụ, thiếu nhóm món, vô nghiệm đợt sau, ghép lại tuần tự, giới hạn thời gian và đổi món có kiểm tra chữ ký nằm trong bộ kiểm thử tự động.

## Kiểm tra bản đóng gói mặc định

Sau khi bật PARALLEL_EARLY_STOP trong application.yaml, lệnh đóng gói chạy 74 kiểm thử backend thành công, bỏ qua ba bài đo hiệu năng chỉ chạy khi bật cờ riêng. Cả 205 kiểm thử giao diện đều đạt. Bản dựng giao diện hoàn thành với cảnh báo kích thước gói JavaScript trên 500 kB.

| Lượt xác nhận cuối | HTTP | Thời gian (giây) |
|---|---|---|
| Một tài khoản | 200 | 7,056 |
| Hai tài khoản | 200 cả hai | 9,025 và 9,648 |
| Bốn tài khoản | 200 cả bốn | 9,052 · 10,012 · 11,729 · 11,841 |
| Hai yêu cầu cùng tài khoản, cùng tuần | 200 và 409 | 9,316 và 9,352 |
| Dị ứng trứng, kiêng thịt bò | 200 | 8,473 |
| Chỉ định món trùng lịch | 422 | 0,013 |
| Chỉ định món hợp lệ, có lịch cả hai phía | 200 | 9,456 |

Các số liệu trên là từng lượt xác nhận riêng, không dùng để tính P95 chung. Ngân sách 15 giây dành cho giai đoạn giải tuần, bao gồm thời gian chờ trong hàng đợi và lần thử lại. Việc chờ khóa giao dịch và gọi dịch vụ khác có thể làm thời gian phản hồi HTTP dài hơn.

## Cách chạy lại

- Dùng Java 21, tạo `foodcatalogservice/target/energy-candidates.json` theo [hướng dẫn đo bộ dữ liệu](kiem-thu-nang-luong.md). Từ thư mục `mealoptimizerservice`, chạy `mvnw.cmd "-Dtest=Type2SolverTest#measureWeeklyStrategies" "-Dweekly.benchmark=true" "-Dweekly.testStrategy=PARALLEL_EARLY_STOP" test`. Thay bằng `PARALLEL` hoặc `SEQUENTIAL` để so sánh các cấu hình đang có. Bỏ các dòng chạy khởi động có chỉ số 0.
- Dùng một PostgreSQL thử nghiệm riêng, với tên database `weekly_test` trên 127.0.0.1 và Food Catalog thử nghiệm dùng bản sao danh mục. Đặt `OPTIMIZER_TEST_DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `WORKBOOK_CATALOG_TEST_URL` và `WEEKLY_HTTP_TEST=true`. Food Catalog cần trỏ `USER_SERVICE_URL` về `http://127.0.0.1:58139` để nhận xác thực mô phỏng trong ca kiêng ăn. Các ca HTTP ghi dữ liệu vào database thử nghiệm.
- Chạy `mvnw.cmd "-Dtest=WeeklyHttpTest" "-Dweekly.httpBenchmark=true" test`. Các dòng `HTTP_WEEK` chứa tình huống, số ngày, mã HTTP và mili giây. Các dòng `Weekly day` và `Weekly wave` cho biết thời gian chờ, thời điểm tìm nghiệm đầu, lý do dừng và thời gian từng đợt.

# Kiểm thử năng lượng thực đơn cá nhân

Ngày 14/12/2026 · NutriMenu · Chính sách năng lượng phiên bản 2

Cả 28 yêu cầu đều thành công, gồm 14 thực đơn ngày và 14 thực đơn tuần. Cả 112 ngày đều nằm trong biên ±3%. Hai lượt chạy dùng chung danh mục nên kết quả chỉ mô tả các trường hợp đã thử. Người có dị ứng, kiêng nhiều món hoặc yêu cầu một món cụ thể có thể còn quá ít lựa chọn để ghép đủ tuần.

## Cách đo

- Dùng 442 món đủ điều kiện lấy từ Food Catalog của bộ dữ liệu Excel. Giả lập 45 món không thích bằng cách đánh dấu cách 10 món một lần, bắt đầu từ món đầu tiên. Không thay đổi sở thích của tài khoản thật.
- Mỗi mức năng lượng có một yêu cầu tạo ngày và một yêu cầu tạo tuần trong mỗi lần chạy. Mục tiêu carb, đạm và béo lần lượt chiếm 55%, 17,5% và 27,5% năng lượng hồ sơ. Dùng trọng số mặc định, hai luồng tìm kiếm và tối đa 3 giây CP-SAT cho mỗi ngày.
- Mỗi lựa chọn của bộ giải tương ứng một món, một bữa và một khẩu phần hợp lệ. Năng lượng tính theo đơn vị 0,005 kcal. Kiểm tra cận dưới bằng tổng chính xác và cận trên bằng tổng đã làm tròn từng món. Xác nhận lại trước khi ghi. Mỗi ngày còn được kiểm tra GL ≤ 80, natri < 2.400 mg và cholesterol < 300 mg. Bộ lọc giữ GI ≤ 50.
- Cột lệch ngày giữ dấu. Hai cột lệch tuần dùng trị tuyệt đối của phần trăm sai lệch từng ngày. Lượt món không thích đếm theo lần xuất hiện, độc lập với số suất.
- Thời gian tạo ngày và tuần tính từ lúc gọi dịch vụ đến khi có kết quả, gồm dựng mô hình và đọc nghiệm. Bài đo dùng danh mục đã xuất và giả lập kho lưu trữ nên chưa bao gồm truyền HTTP và ghi PostgreSQL. Một lần tạo tuần giải tuần tự bảy ngày. Có thể nhận nghiệm hợp lệ khi chưa chứng minh được nghiệm tối ưu.

## Bật nhiễu từ −18 đến +18 như khi tạo thực đơn cá nhân

Có 7/7 lượt tạo ngày và 7/7 lượt tạo tuần thành công. Trong 56 ngày, sai lệch tuyệt đối trung bình là 1,43%, cao nhất là 2,92%. Ghi nhận 15 lượt xuất hiện món không thích. Thời gian trung bình tính một ngày là 3,04 giây.

| Mục tiêu (kcal) | Tạo ngày (kcal) | Lệch ngày | Giây/ngày | 7 ngày (kcal thấp nhất–cao nhất) | Lệch TB tuần | Lệch lớn nhất tuần | Giây/tuần | Không thích (ngày / tuần) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1.400 | 1.387,58 | -0,89% | 3,04 | 1.374,96–1.406,80 | 0,61% | 1,79% | 21,32 | 1 / 3 |
| 1.800 | 1.802,70 | +0,15% | 3,04 | 1.774,70–1.827,60 | 0,62% | 1,53% | 21,27 | 0 / 0 |
| 2.000 | 1.944,40 | -2,78% | 3,04 | 1.969,94–2.002,17 | 0,69% | 1,50% | 21,24 | 0 / 1 |
| 2.306 | 2.239,46 | -2,89% | 3,04 | 2.241,50–2.308,80 | 1,52% | 2,80% | 21,32 | 1 / 3 |
| 2.600 | 2.551,35 | -1,87% | 3,02 | 2.524,52–2.620,43 | 2,27% | 2,90% | 21,09 | 0 / 3 |
| 2.800 | 2.760,80 | -1,40% | 3,05 | 2.718,36–2.839,66 | 1,95% | 2,92% | 21,22 | 0 / 1 |
| 3.500 | 3.490,29 | -0,28% | 3,16 | 3.400,52–3.469,96 | 2,28% | 2,84% | 21,44 | 0 / 2 |

## Tắt nhiễu để đối chiếu

Có 7/7 lượt tạo ngày và 7/7 lượt tạo tuần thành công. Trong 56 ngày, sai lệch tuyệt đối trung bình là 1,29%, cao nhất là 2,93%. Ghi nhận 13 lượt xuất hiện món không thích. Thời gian trung bình tính một ngày là 3,04 giây.

| Mục tiêu (kcal) | Tạo ngày (kcal) | Lệch ngày | Giây/ngày | 7 ngày (kcal thấp nhất–cao nhất) | Lệch TB tuần | Lệch lớn nhất tuần | Giây/tuần | Không thích (ngày / tuần) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1.400 | 1.392,52 | -0,53% | 3,03 | 1.363,37–1.440,77 | 1,39% | 2,91% | 21,29 | 0 / 1 |
| 1.800 | 1.798,56 | -0,08% | 3,04 | 1.791,46–1.828,32 | 0,45% | 1,57% | 21,23 | 0 / 0 |
| 2.000 | 1.998,79 | -0,06% | 3,05 | 1.962,31–2.012,37 | 0,63% | 1,88% | 21,23 | 1 / 1 |
| 2.306 | 2.286,81 | -0,83% | 3,06 | 2.253,60–2.296,25 | 1,00% | 2,27% | 21,28 | 1 / 2 |
| 2.600 | 2.528,18 | -2,76% | 3,03 | 2.524,27–2.615,57 | 1,89% | 2,91% | 21,24 | 0 / 2 |
| 2.800 | 2.729,77 | -2,51% | 3,03 | 2.719,67–2.798,37 | 1,89% | 2,87% | 21,30 | 1 / 3 |
| 3.500 | 3.490,29 | -0,28% | 3,17 | 3.397,59–3.490,29 | 2,03% | 2,93% | 21,38 | 0 / 1 |

## Tính tương thích và giới hạn

- Với mục tiêu 2.306 kcal, chấp nhận 2.236,82 và 2.375,18 kcal. Từ chối 2.236,81 và 2.375,19 kcal. Tổng chưa làm tròn 2.236,815 kcal vẫn bị từ chối. Các thử nghiệm còn kiểm tra khẩu phần nửa suất và làm tròn natri.
- Hai phương án 20/35/35/10 và 30/30/30/10 có cùng điểm phân bổ. Bữa sáng 17% vẫn hợp lệ và chỉ bị phạt phần thiếu 1% so với cận 18%.
- Món không thích vẫn được chọn khi cần. Một món tinh bột xuất hiện hai lần làm tăng 7.200 đơn vị phạt ở trọng số 12. Các món bị loại trừ bắt buộc vẫn không được chọn.
- Tổng 2.100 kcal trên mục tiêu 2.306 kcal được chấp nhận khi đổi món ở phiên bản cũ đủ điều kiện và bị từ chối ở phiên bản 2. Khi thay đổi phiên bản giữa xem trước và xác nhận, chữ ký cũ bị từ chối.
- Kiểm thử tích hợp riêng dùng Food Catalog và cơ sở dữ liệu PostgreSQL thử nghiệm. Với mục tiêu 2.306 kcal, kết quả sau khi lưu và đọc lại là 2.309,24 kcal (+0,14%), GL 78,89, đủ bốn bữa. Tổng khớp với các món đã lưu. Giao dịch kiểm thử được hoàn tác.

## Kiểm tra lỗi hết thời gian khi tạo tuần 17–23/12/2026

Hai lần chạy sau khi sửa dùng hồ sơ giả lập với mục tiêu 2.306 kcal/ngày, tăng cân, vận động nhẹ, không có dị ứng hay món kiêng và không chỉ định món đầu tiên. Bài kiểm thử gọi `PersonalMealPlanService.generate`, lấy danh mục qua HTTP từ Food Catalog và ghi vào PostgreSQL thử nghiệm. Sau khi đo thời gian tạo, bài kiểm thử đọc lại từng ngày rồi hoàn tác giao dịch. Thời gian dưới đây chưa bao gồm trình duyệt, Gateway và kết nối đến User Service.

| Lượt | Thời gian tạo tuần | Kcal/ngày thấp nhất | Kcal/ngày cao nhất | Số ngày trong biên 2.236,82–2.375,18 kcal |
|---|---:|---:|---:|---:|
| 1 | 23,34 giây | 2.255,10 | 2.310,09 | 7/7 |
| 2 | 22,13 giây | 2.242,12 | 2.293,01 | 7/7 |

Cả hai lượt đều có đủ bốn bữa mỗi ngày và đạt các giới hạn GL, natri và cholesterol. Các bài kiểm thử riêng trong `MealAssignmentSolverTest` điều khiển thời điểm hết 3 giây để kiểm tra cả hai thứ tự xảy ra của sự kiện hết giờ và tìm thấy phương án. `Type2SolverTest` mô phỏng hết thời gian ở ngày 7 để kiểm tra sáu ngày trước chưa được ghi. Các phép đo trên chưa đánh giá tải đồng thời.

## Chạy lại

Dùng Java 21, Maven và PostgreSQL riêng cho kiểm thử. Từ thư mục `BackendNutriMenu`, đặt `CATALOG_TEST_DB_URL` tới cơ sở dữ liệu thử nghiệm có dữ liệu mẫu và cấu hình thông tin kết nối tương ứng. Bước đầu xuất danh sách món vào `foodcatalogservice/target/energy-candidates.json`. Hai lệnh sau đọc cùng danh sách, giả lập tài khoản và kiểm tra cả bảy mức năng lượng.

```powershell
./Userservice/mvnw.cmd -f foodcatalogservice/pom.xml "-Dtest=CatalogSearchTest#exportBenchmarkCandidates" "-Denergy.benchmark=true" test
./Userservice/mvnw.cmd -f mealoptimizerservice/pom.xml "-Dtest=Type2SolverTest#measureWorkbookDaysAndWeeks" "-Denergy.benchmark=true" "-Denergy.noise=true" test
./Userservice/mvnw.cmd -f mealoptimizerservice/pom.xml "-Dtest=Type2SolverTest#measureWorkbookDaysAndWeeks" "-Denergy.benchmark=true" test
```

Trong lần đo này, Windows chặn bước tự gắn tác nhân của Mockito. Để chạy trong cùng môi trường, sao chép tệp `mockito-core-5.23.0.jar` từ kho Maven cục bộ vào `mealoptimizerservice/target/test-mockito-agent.jar` và thêm `"-DargLine=-javaagent:target/test-mockito-agent.jar"` vào hai lệnh kiểm thử Meal Optimizer.

Để kiểm tra ghi và đọc dữ liệu thật trong môi trường thử nghiệm, khởi động Food Catalog với dữ liệu mẫu, đặt `WORKBOOK_CATALOG_TEST_URL` và `OPTIMIZER_TEST_DB_URL` rồi chạy `WorkbookMealPlanTest`. Thứ tự món, nhiễu và thời gian xử lý có thể làm thay đổi nghiệm giữa các lần chạy.

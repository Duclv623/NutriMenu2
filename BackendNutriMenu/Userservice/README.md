# MenuFood User Service

Java 21, Spring Boot 4.1.1, PostgreSQL. Cấu trúc Controller → Service → Repository; DTO riêng cho request/response.

## Chạy ứng dụng

Configure PostgreSQL in the shared `../.env` file (see `../.env.example`), then run from this module:

```powershell
.\mvnw.cmd spring-boot:run
```

Service chạy tại `http://localhost:8083`. Có thể đổi bằng biến `PORT`. Không lưu mật khẩu thật vào source.

## Cơ sở dữ liệu từ V12

Flyway cập nhật cấu trúc khi khởi động. Hibernate kiểm tra cấu trúc bằng `validate`. Ngoài bảng lịch sử kỹ thuật `flyway_schema_history`, dịch vụ dùng hai bảng nghiệp vụ.

| Bảng | Dữ liệu |
|---|---|
| `accounts` | UUID, email, họ tên, mật khẩu đã băm, vai trò, trạng thái xác minh, thông tin phiên khôi phục mật khẩu, ID số `service_user_id` và dữ liệu hoạt động `state` dạng JSONB |
| `users` | Hồ sơ dinh dưỡng, phiên bản, mục tiêu cân nặng, công thức năng lượng và ba mảng `allergies`, `restricted_ingredients`, `preferences` |

Mỗi tài khoản có tối đa một hồ sơ. Khóa chính `users.account_id` tham chiếu `accounts.id`. Java giữ tên lớp `User` cho tài khoản và `UserProfile` cho hồ sơ.

### Nâng cấp

Sao lưu PostgreSQL và dừng các bản User Service cũ trước khi nâng cấp. Chạy `./mvnw.cmd clean package` để xóa các tệp migration cũ khỏi thư mục build. Khi khởi động, `ProfileMigrationConfig` chọn các tệp V8 và V9 theo lịch sử đã cài đặt. Flyway tiếp tục kiểm tra checksum của từng tệp.

- Database mới và các bản Nutri-ver3 dùng `db/profile-first`. V12 chuyển tài khoản, hồ sơ, các danh sách ăn uống và trạng thái hoạt động sang hai bảng trong một giao dịch. Nếu còn OTP khôi phục mật khẩu kiểu cũ trong PostgreSQL chưa hết hạn, quá trình gộp sẽ dừng. Chạy lại sau khi mã hết hạn.
- Database NutriMenu3 đã chạy `V9__merge_accounts_and_user_profiles.sql` dùng `db/merged-first`. V12 chỉ bổ sung các trường hồ sơ còn thiếu. Hồ sơ cũ dùng `FIXED_V1`, hồ sơ mới mặc định dùng `PERCENT_V2`.

Hai đường nâng cấp cùng giữ ID số cho các dịch vụ khác, trạng thái email, yêu cầu OTP Redis và token đặt lại mật khẩu còn hiệu lực. Các migration chung từ V13 trở đi đặt trong `db/migration`.

## API hiện có

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | `/api/auth/csrf` | Lấy token CSRF và cookie phiên |
| POST | `/api/auth/register` | Đăng ký tài khoản, trả HTTP 201 |
| POST | `/api/auth/register/verify` | Xác thực email bằng `{ "email": "...", "otp": "123456" }` |
| POST | `/api/auth/register/resend` | Gửi lại OTP đăng ký bằng `{ "email": "..." }` |
| GET | `/api/users/me` | Xem tài khoản đang xác thực |
| GET | `/api/users/me/profile` | Xem hồ sơ; trả 404 nếu chưa tạo |
| PUT | `/api/users/me/profile` | Tạo hoặc thay thế toàn bộ hồ sơ |

Gateway xác thực JWT trước khi chuyển request đến User Service. HTTP Basic vẫn được hỗ trợ khi gọi trực tiếp User Service. `POST /api/auth/login` nhận `email`, `password`, trả `accessToken`, `tokenType`, `expiresAt`, `user`. Gửi `Authorization: Bearer <accessToken>` cho API tài khoản/hồ sơ. Gateway đọc khóa công khai từ `GET /api/auth/jwks` để kiểm tra chữ ký RS256. Đặt `JWT_ISSUER` và `JWT_AUDIENCE` giống nhau ở hai service. User Service tự tạo khóa khi khởi động ở development. Ở các môi trường khác, cấu hình `JWT_PRIVATE_KEY_PATH` và `JWT_PUBLIC_KEY_PATH`. `JWT_TTL_SECONDS` mặc định là 900 giây.

### Gia hạn phiên

- Gateway và User Service dùng cùng Redis (`REDIS_DB=1` theo mặc định). Từ thư mục BackendNutriMenu, chạy `docker compose -f compose.redis.yml up -d redis`.
- Khi đăng nhập, trình duyệt nhận cookie `nutriguide_refresh` với HttpOnly, SameSite=Strict và đường dẫn `/api/auth/refresh`. Bật `AUTH_SECURE_COOKIE=true` khi triển khai qua HTTPS.
- Sau lỗi 401, frontend lấy CSRF qua `GET /api/auth/csrf`, gửi `POST /api/auth/refresh` kèm cookie, header CSRF và `X-Session-Id` lấy từ claim `sid` của JWT. Yêu cầu gia hạn không gửi Bearer token. Frontend thử lại yêu cầu ban đầu một lần.
- Mỗi lần gia hạn thay cả hai token. Hạn phiên cố định từ lúc đăng nhập (`JWT_REFRESH_TTL_SECONDS=604800`, tương ứng 7 ngày). Frontend lưu Access Token và thông tin tài khoản trong `sessionStorage` theo tab. Chỉ mã phiên `nutriguide.sid` được lưu vào `localStorage`. Khi mở lại trình duyệt, ứng dụng dùng mã này cùng cookie HttpOnly và CSRF để khôi phục tài khoản trước khi chuyển trang. Khi phiên hết hạn hoặc bị thu hồi, người dùng cần đăng nhập lại.
- Đăng xuất thu hồi phiên hiện tại. Đăng xuất mọi thiết bị, đổi mật khẩu và đặt lại mật khẩu thu hồi toàn bộ phiên. Sau khi nâng cấp từ JWT chưa có sid, đăng nhập lại để nhận cookie.
- Với các phiên tạo trước khi cập nhật frontend, hãy đăng nhập lại một lần để lưu mã phiên.

### Cache hồ sơ dinh dưỡng

Hai API `GET /api/users/me/profile` và `GET /api/me/profile` dùng chung khóa Redis `nutrimenu:profile:<userId>` với thời hạn 10 phút. User Service đối chiếu phiên bản với PostgreSQL trước khi dùng bản lưu. Nếu thiếu cache hoặc phiên bản đã thay đổi, dịch vụ đọc hồ sơ và các danh sách thực phẩm từ PostgreSQL. Sau khi giao dịch lưu hồ sơ thành công, dịch vụ xóa cache của tài khoản đó.

### Kiểm thử với Redis cục bộ

Chạy các lệnh sau trong thư mục `BackendNutriMenu`. Dùng cổng của Redis thử nghiệm riêng trên localhost, không yêu cầu mật khẩu. Ví dụ dưới đây dùng cổng mặc định của `compose.redis.yml`.

```powershell
$env:TEST_REDIS_PORT = '6379'
.\Userservice\mvnw.cmd -f .\Userservice\pom.xml test
.\gateway\mvnw.cmd -f .\gateway\pom.xml test
Remove-Item Env:TEST_REDIS_PORT
```

Các bài tích hợp sử dụng Redis DB 0 với mã tài khoản ngẫu nhiên và dọn các khóa thử nghiệm sau khi chạy. Nếu thiếu `TEST_REDIS_PORT`, Maven bỏ qua các bài cần Redis thật. Bộ kiểm thử bao gồm OTP, cache hồ sơ, xoay token, thu hồi phiên và việc Gateway từ chối JWT đã thu hồi.

### CSRF

CSRF được bật cho đăng ký, đăng nhập và HTTP Basic. Trước POST/PUT, gọi `GET /api/auth/csrf`, giữ cookie `JSESSIONID`, rồi gửi token trong header được chỉ ra bởi `headerName` (mặc định `X-CSRF-TOKEN`). Request có Bearer token được miễn CSRF.

Cấu trúc: `controller` nhận request, `service` định nghĩa nghiệp vụ, `service/impl` triển khai, `dao/repository` truy cập dữ liệu, `mapper` chuyển đổi hồ sơ, `dto/request` và `dto/response` định nghĩa API, `config` cấu hình bảo mật, `exception` xử lý lỗi.

Mặc định giữ database của nhánh tích hợp. Có thể bật `SPRING_PROFILES_ACTIVE=postgres` để dùng cấu hình triển khai cũ (cổng 5433, schema `user_service`, mật khẩu từ `DB_PASSWORD`). Profile này không chuyển đổi dữ liệu cũ: database đã chạy `V2__meal_profile_contract.sql` cần kế hoạch migration riêng vì khác V2 hiện tại. Không chạy repair hoặc sửa lịch sử Flyway để bỏ qua khác biệt này.

Ví dụ đăng ký:

```json
{
  "email": "user@example.com",
  "password": "ExamplePassword123!",
  "fullName": "Nguyễn Văn An"
}
```

Email được chuẩn hóa thành chữ thường. Mật khẩu dài 8–64 ký tự và tối đa 72 byte UTF-8 do giới hạn BCrypt. API không trả mật khẩu hoặc giá trị băm. Người đăng ký luôn có vai trò `USER`.

Tài khoản mới phải xác thực email trước khi đăng nhập. Sau đăng ký, nhập OTP 6 số gửi qua email, sau đó đăng nhập bằng email và mật khẩu. Có thể gửi lại mã cách nhau ít nhất 60 giây. OTP hết hạn sau 2 phút, tối đa 5 lần thử cho mỗi mã và chỉ dùng một lần. Redis lưu bản băm BCrypt và số lần thử tại `nutrimenu:registration:<userId>`, tách riêng khỏi OTP quên mật khẩu. Khi xác thực thành công hoặc gửi email thất bại, dịch vụ xóa mã tương ứng. OTP quên mật khẩu cũng có hạn 2 phút; token đặt mật khẩu sau khi xác minh vẫn có hạn 10 phút.

Redis lưu mã băm OTP khôi phục và số lần thử tại `nutrimenu:recovery:<digest>`. Yêu cầu gửi lại trong 60 giây đầu dùng chung mã, thời hạn và giới hạn 5 lần thử qua khóa `nutrimenu:recovery:alias:<digest>`. PostgreSQL giữ mã băm của token, thời điểm hết hạn và cờ `redis_otp_pending`. Sau xác minh, dịch vụ thay mã băm của yêu cầu bằng mã băm token đặt lại mật khẩu. Đặt lại mật khẩu thành công sẽ thu hồi mọi phiên đăng nhập của tài khoản.

Điền cấu hình `spring.mail.*` và `app.mail.from` trong `../.env` theo mẫu `../.env.example`, hoặc dùng biến môi trường chuẩn `SPRING_MAIL_*`. Không có SMTP thì đăng ký sẽ báo dịch vụ email chưa sẵn sàng. Tài khoản đang chờ xác thực bằng OTP đăng ký từ PostgreSQL cần yêu cầu gửi lại mã sau khi nâng cấp.

Ví dụ PUT hồ sơ:

```json
{
  "dateOfBirth": "1995-04-12",
  "gender": "MALE",
  "height": 170,
  "weight": 75,
  "activityLevel": "MODERATE",
  "goal": "LOSE_WEIGHT",
  "targetWeight": 68,
  "confirmed": true,
  "pregnant": false,
  "specialDiet": false,
  "expectedVersion": 0,
  "allergies": ["tôm", "đậu phộng"],
  "restrictedIngredients": ["đường"],
  "preferences": ["cá", "rau xanh"]
}
```

- `dateOfBirth`: bắt buộc, người từ đủ 18 tuổi. `age` được tính khi trả hồ sơ, không lưu riêng.
- `height`: cm; `weight`, `targetWeight`: kg. Số dương, tối đa 3 chữ số nguyên và 2 chữ số thập phân.
- `gender`: `MALE`, `FEMALE`, `OTHER`.
- `activityLevel`: `SEDENTARY`, `LIGHT`, `MODERATE`, `HIGH`, `VERY_HIGH`.
- `goal`: `LOSE_WEIGHT`, `MAINTAIN_WEIGHT`, `GAIN_WEIGHT`.
- `targetWeight`: tùy chọn, chưa kiểm tra tương quan với `goal`.
- `confirmed`, `pregnant`, `specialDiet`: giữ theo hợp đồng hồ sơ của nhánh tích hợp. Không thêm lại các trường bệnh lý và `mealActivityLevel` của bản cũ.
- `expectedVersion`: có thể bỏ khi tạo hồ sơ lần đầu; khi cập nhật phải gửi `version` từ lần đọc gần nhất. Thiếu hoặc sai phiên bản trả HTTP 409, cần tải lại hồ sơ trước khi lưu.
- Ba danh sách: tối đa 100 mục/danh sách, mỗi mục tối đa 100 ký tự và không được rỗng. Tạm lưu tên tự do; loại trùng sau khi bỏ khoảng trắng đầu/cuối, phân biệt hoa/thường. Chưa liên kết ID danh mục của Food Service.
- PUT thay thế hồ sơ, không phải cập nhật từng trường. Bỏ qua danh sách sẽ thay bằng danh sách rỗng; truyền `null` bị từ chối. Các trường cốt lõi phải đầy đủ, chưa hỗ trợ lưu hồ sơ nháp.
- API lấy chủ hồ sơ từ thông tin xác thực. Không nhận `userId` từ client hoặc tin cậy header `X-User-ID`.

Phản hồi thành công có `success`, `data`, `message`. Các lỗi nghiệp vụ có `timestamp`, `status`, `message`, `path`, `errors`: 400 cho dữ liệu không hợp lệ, 401 cho xác thực, 403 cho quyền/CSRF, 404 khi chưa có hồ sơ, 409 cho dữ liệu trùng.

## Kiểm thử và build

```powershell
.\mvnw.cmd test
.\mvnw.cmd package -DskipTests
```

Đặt `USER_TEST_DB_URL` thành JDBC URL của PostgreSQL thử nghiệm, kèm `DB_USERNAME` và `DB_PASSWORD` để chạy các ca nâng cấp. Mỗi ca tạo và dọn một schema riêng. Tài khoản thử nghiệm cần quyền tạo schema. Maven bỏ qua các ca này khi thiếu `USER_TEST_DB_URL`.

## Phần chưa triển khai

Quản trị tài khoản, sửa họ tên và lưu hồ sơ nháp.

## Ước tính năng lượng cho thực đơn V1

Các hồ sơ đã chọn tốc độ điều chỉnh cân nặng giữ nguyên giá trị khi nâng cấp. Hồ sơ chưa có tốc độ dùng `MODERATE`.

Để kiểm thử cả hai hướng nâng cấp và khởi tạo mới, đặt USER_TEST_DB_URL thành URL JDBC PostgreSQL thử nghiệm, cùng DB_USERNAME và DB_PASSWORD. Chạy ./mvnw.cmd test trong Userservice. ProfileMigrationTest tạo và dọn schema riêng cho từng trường hợp.

Trường `users.stable_type2_only` mặc định là `false`. Người dùng xác nhận qua `PUT /api/me/profile` bằng `stableType2Only: true` khi mắc đái tháo đường típ 2 ổn định và không có bệnh kèm. Để nhận ước tính, hồ sơ cần `confirmed: true`, đủ 18 tuổi, không mang thai và không cần chế độ ăn đặc biệt.

`GET /api/me/profile` và `GET /api/internal/meal-account` dùng chung `weightEnergy`. Các trường năng lượng do máy chủ tính theo kcal/ngày. User Service bỏ qua ước tính do client gửi lên.

| Trường | Cách tính |
|---|---|
| `bmrKcal` | Harris–Benedict nguyên bản với W là cân nặng thực tế (kg), H là chiều cao (cm), A là tuổi. Nam dùng 66,47 + 13,75W + 5,003H − 6,755A. Nữ dùng 655,1 + 9,563W + 1,85H − 4,676A. |
| `maintenanceKcal` | Nhân BMR chưa làm tròn với 1,2 / 1,375 / 1,55 / 1,725 / 1,9 tương ứng với sedentary / light / moderate / active / very_active, sau đó làm tròn. |
| `targetKcal` | Duy trì, đã đạt hoặc đã vượt mốc theo hướng mục tiêu dùng TDEE. Trường hợp còn lại dùng TDEE cộng mức điều chỉnh có dấu theo phiên bản công thức của hồ sơ. |

`weightEnergy` trả về `null` nếu chưa đủ điều kiện, thiếu dữ liệu, giới tính OTHER, BMI dưới 16, mục tiêu giảm cân có BMI dưới 18,5 hoặc năng lượng mục tiêu ≤ 1.200 hay > 3.500 kcal/ngày. Người dùng cần kiểm tra hồ sơ và trao đổi với chuyên gia khi nằm ngoài phạm vi hỗ trợ.

### Công thức và phiên bản hồ sơ

Flyway V11 gắn `FIXED_V1` cho các hồ sơ đã tồn tại. Chúng giữ mức cộng hoặc trừ cố định 300, 400 hoặc 500 kcal theo tốc độ cũ. Bản ghi mới dùng `PERCENT_V2`. Cả hai phiên bản mặc định dùng `MODERATE` khi tạo hồ sơ chưa chọn tốc độ. Bỏ qua trường tốc độ khi cập nhật sẽ giữ lựa chọn đã lưu.

Với `PERCENT_V2`, lấy `min(round(maintenanceKcal × nominalPercent / 100), limitKcal)`. Trừ khi giảm cân, cộng khi tăng cân. Chỉ giới hạn **mức điều chỉnh**. Nếu kết quả ngoài phạm vi, lựa chọn bị vô hiệu hóa và không ép về biên. Bảng minh họa dùng TDEE 2.206 kcal/ngày.

| Tốc độ | Giảm | Tăng | Giới hạn (kcal) | Mục tiêu giảm | Mục tiêu tăng |
|---|---:|---:|---:|---:|---:|
| Dần dần (`GRADUAL`) | 10% | 5% | 300 | 1.985 | 2.316 |
| Vừa phải (`MODERATE`) | 15% | 10% | 400 | 1.875 | 2.427 |
| Nhanh hơn (`STRONG`) | 20% | 15% | 500 | 1.765 | 2.537 |

Các tỷ lệ là tham số thử nghiệm của sản phẩm, cần thẩm định chuyên môn trước khi sử dụng lâm sàng. Thời gian ước tính ban đầu bằng số kg còn lại nhân 7.700 rồi chia cho trị tuyệt đối của mức điều chỉnh thực tế. Đây là phép tính tuyến tính, không dự báo thay đổi chuyển hóa.

### Xem trước và lưu

`POST /api/me/profile/preview` nhận số đo, ngày sinh, giới tính, hoạt động, mục tiêu và thông tin sàng lọc. Yêu cầu không lưu dữ liệu. Có thể xem trước ở bước nhập số đo trước khi xác nhận hồ sơ. Ví dụ dưới đây dùng tuổi 40 vào tháng 12/2026.

```json
{
  "dateOfBirth": "1986-05-10", "gender": "male", "height": 169,
  "weight": 70, "targetWeight": 62, "activityLevel": "light",
  "goal": "lose", "pregnant": false, "specialDiet": false
}
```

Kết quả có `bmi`, `options` theo công thức mới, và `legacyOptions` theo công thức cũ nếu gửi `compareLegacy: true`. Phần tử `MODERATE` trong `options` có dạng sau.

```json
{
  "pace": "MODERATE", "nominalPercent": 15, "adjustmentKcal": -331,
  "limitKcal": 400, "capped": false, "unavailableReason": null,
  "energy": {"bmrKcal": 1604, "maintenanceKcal": 2206, "targetKcal": 1875},
  "days": 186.10271903323263
}
```

Khi `capped` là true, tỷ lệ thực tế bằng `100 × abs(adjustmentKcal) / maintenanceKcal`. Khi không đủ điều kiện, `energy` và `days` là null và `unavailableReason` giải thích lý do. Duy trì trả `days: null`, đã đạt đích trả `days: 0`.

- `PUT /api/me/profile` nhận thông tin hồ sơ, `version` gần nhất, `weightPace`, các xác nhận sức khỏe và lựa chọn ăn uống. Chỉ khi người dùng đồng ý chuyển đổi mới gửi `acceptPercentageFormula: true`. Không thể đổi ngược bằng cách gửi `energyFormula`. Máy chủ tự tính lại, bỏ qua `targetKcal`, `weightEnergy` và ngày đánh giá do client cung cấp.
- Khi cần tăng cân, `unintentionalWeightLoss` cho biết có sụt cân ngoài ý muốn hay không. Bản mới chưa trả lời thì chưa có mục tiêu tăng cân. Với BMI từ 16 đến dưới 18,5 hoặc trả lời có, chỉ cấp mục tiêu sau khi gửi `gainReviewConfirmed: true` để xác nhận đã trao đổi với chuyên gia. Vẫn lưu được hồ sơ khi chưa xác nhận. BMI dưới 16 luôn bị chặn.
- `GET /api/me/profile` trả thêm `energyFormula`, `unintentionalWeightLoss`, `gainReviewConfirmed`, `energyReviewStartedOn` và lý do chặn trong `mealProfileIssue`. Cache Redis bỏ qua bản thiếu phiên bản công thức. Meal Optimizer dùng nguyên `weightEnergy.targetKcal` cho từng ngày, kiểm tra phiên bản trước và sau khi tạo. Chatbot đọc mục tiêu đã lưu từ User Service. Thực đơn cũ giữ nguyên mục tiêu tại thời điểm tạo.

### Đánh giá sau 2–4 tuần

Với `PERCENT_V2`, máy chủ đặt `energyReviewStartedOn` theo ngày Việt Nam khi tạo hồ sơ, chuyển đổi hoặc thay đổi dữ liệu ảnh hưởng năng lượng. Thay đổi sở thích ăn uống giữ nguyên chu kỳ. Sau 14 ngày giao diện nhắc đánh giá, từ ngày thứ 28 làm nổi bật yêu cầu xem lại.

Trang Theo dõi đọc `GET /api/me/check-ins`, lấy trung bình từng ngày trước khi tính trung bình của hai khoảng gồm ngày bắt đầu đến ngày +6 và hôm nay −6 đến hôm nay. Mỗi khoảng cần ít nhất hai ngày có số đo. Khi thiếu dữ liệu, giao diện hướng dẫn bổ sung và chưa kết luận xu hướng. Nút xem trước dùng lần cân gần nhất trong chu kỳ, kèm ngày ghi nhận. Sau khi người dùng xác nhận lưu, gửi `restartEnergyReview: true` để bắt đầu chu kỳ mới kể cả khi cân nặng không đổi. Ghi nhận cân nặng riêng lẻ không tự đổi khẩu phần.

## API hồ sơ và nhật ký

- `GET/PUT /api/me/profile` đọc và cập nhật hồ sơ dinh dưỡng.
- `GET/POST /api/me/check-ins` và `DELETE /api/me/check-ins/{id}` quản lý nhật ký.
- `GET/PUT /api/me/shopping-list` đọc và lưu các mục đã đánh dấu.
- `GET /api/internal/identity` xác thực Bearer JWT và trả mã tài khoản ổn định.
- `GET /api/internal/meal-account` cung cấp cho Optimizer hồ sơ và phiên bản của các thực đơn cũ thuộc tài khoản hiện tại.

`accounts.service_user_id` giữ ID số của tài khoản. `accounts.state` chứa nhật ký, nguyên liệu trong bếp và danh sách mua sắm đã đánh dấu.
Catalog quản lý món ăn và yêu thích. Optimizer quản lý thực đơn và cung cấp dữ liệu cho chatbot.
Đăng nhập đặt cookie HttpOnly cho tài liệu chatbot. Đăng xuất xóa cookie và thu hồi phiên tương ứng trong Redis.

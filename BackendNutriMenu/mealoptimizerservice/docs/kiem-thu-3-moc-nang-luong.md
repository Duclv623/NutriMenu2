# Kiểm thử ba mốc năng lượng trên kho 508 món

Ngày 18/12/2026 · NutriMenu · Thực đơn cá nhân

**64/64 ngày** tạo, lưu rồi đọc lại đúng số bữa và đạt các giới hạn bắt buộc được kiểm tra. Có **60/64 ngày** đạt đồng thời tỷ lệ C/P/L và **285/322 bữa** nằm trong khoảng ưu tiên về năng lượng. Mức lệch kcal lớn nhất là **2,62%** so với mục tiêu ngày.

Đây là kết quả hai lượt chạy cùng phiên bản bộ giải. Mỗi lượt gồm 11 yêu cầu tạo một ngày và 3 yêu cầu tạo một tuần. Các ca đổi món và kiểm tra lỗi được chạy riêng. Mẫu hồ sơ thử nghiệm không có dị ứng, món kiêng, sở thích riêng hoặc món chỉ định. Bộ giải có giới hạn thời gian và có thể chọn món khác giữa các lần chạy.

## Kết quả theo mốc

| Kcal mục tiêu | Bữa/ngày | Ngày lẻ tạo được | Tuần đủ 7 ngày | Ngày đạt giới hạn bắt buộc | Ngày đạt C/P/L | Bữa đạt phân bổ | Lệch kcal lớn nhất |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1.200–1.800 | 4 | 6/6 | 2/2 | 20/20 | 19/20 | 71/80 | 1,86% |
| 1.801–2.500 | 5 | 8/8 | 2/2 | 22/22 | 19/22 | 105/110 | 2,62% |
| 2.501–3.500 | 6 | 8/8 | 2/2 | 22/22 | 22/22 | 109/132 | 2,45% |

- **Giới hạn bắt buộc** gồm năng lượng ±3%, GI từng món ≤ 55, GL ngày ≤ 80, natri < 2.000 mg và cholesterol < 300 mg. Giá trị lớn nhất quan sát được lần lượt là GL 80,00, natri 1993,65 mg và cholesterol 297,65 mg.
- **Mục tiêu mềm** gồm tỷ lệ carbohydrate (C), đạm (P), chất béo (L) và phân bổ kcal của từng bữa. Bộ giải có thể trả về một ngày hợp lệ khi các tỷ lệ này nằm ngoài khoảng. Có 41/64 ngày đạt phân bổ ở tất cả các bữa.
- **Thời gian xử lý** một yêu cầu tạo ngày là 3,13–3,23 giây. Tạo cả tuần mất 8,38–9,37 giây. Đo từ lúc gọi dịch vụ tạo thực đơn đến khi có kết quả, chưa gồm bước đọc lại và thời gian khởi động.
- **Đổi món** đã kiểm tra tại 2.800 kcal. Với từng bữa phụ sáng, chiều và tối, bài test lấy phương án, xem trước, xác nhận rồi đọc lại. Chỉ món ở bữa được chọn thay đổi.

**Bốn ngày lệch C/P/L** đều thuộc nhóm tạo ngày lẻ. Lượt 1 tại 1.800 kcal có L = 19,73% so với cận 20%. Lượt 2 tại 2.000, 2.306 và 2.500 kcal có L lần lượt là 29,94%, 29,94% và 29,46% so với cận 30%. Cả 42 ngày tạo theo tuần đều đạt C/P/L.

**Mốc 3 có số bữa lệch phân bổ nhiều nhất** với 23/132 bữa. Dù tất cả 22 ngày đạt C/P/L, chỉ 8/22 ngày có cả sáu bữa cùng nằm trong khoảng năng lượng ưu tiên.

## Cách chọn bữa

| Mục tiêu kcal | Bữa phụ | C | P | L | Bữa sáng | Bữa trưa và tối, mỗi bữa |
|---|---|---|---|---|---|---|
| 1.200–1.800 | Chiều | 50–60% | 15–20% | 20–30% | 18–30% | 28–38% |
| 1.801–2.500 | Sáng, chiều | 40–50% | 20–25% | 30–40% | 18–25% | 25–35% |
| 2.501–3.500 | Sáng, chiều, tối | 30–40% | 20–25% | 35–45% | 15–25% | 20–30% |

Mỗi bữa phụ ưu tiên 7–14% năng lượng ngày. Hệ thống chọn mốc theo **kcal mục tiêu của hồ sơ**. Ví dụ, mục tiêu 2.501 kcal vẫn có sáu bữa khi năng lượng thực tế của ngày thấp hơn 2.501 kcal. Tỷ lệ C/P/L lấy số gam đã lưu nhân với 4, 4 và 9 kcal/g rồi chia cho tổng kcal thực tế. Mỗi tỷ lệ được tính riêng nên tổng có thể khác 100%. Ba mốc dùng chung bộ trọng số A với wE = 30, wC = 180, wP = 45, wX = 30 và wS = 50.

## Từ 508 món đến thực đơn

Trong 690 công thức, [kiểm thử danh mục](../../foodcatalogservice/src/test/java/com/example/foodcatalogservice/service/CatalogSearchTest.java) xác nhận **508 mã món khác nhau** qua bộ lọc GI và dữ liệu khẩu phần, gồm ba món trứng luộc có GI 0. Theo vai trò, kho có 64 món tổng hợp, 33 món tinh bột, 101 món đạm, 109 món rau, 99 món canh và 102 món phụ. Cả ba mốc đều nhận được **507 món** hợp với ít nhất một vị trí và dùng chung **102 món phụ** trong kho `SNACK`. Món **Yến mạch nấu chín** (`NM_ST_079`) chỉ được gắn bữa sáng nhưng có vai trò `MAIN_STARCH` dành cho bữa trưa hoặc tối. Bộ kiểm thử giữ nguyên dữ liệu và quy tắc này.

Đây là số ứng viên sau lọc. Từng khẩu phần vẫn phải đáp ứng các giới hạn của cả ngày. Ví dụ, trứng vịt luộc và trứng cút luộc có GI 0 nhưng lần lượt có 375,70 và 358,70 mg cholesterol ngay ở khẩu phần nhỏ nhất. Bài kiểm tra chỉ định riêng từng món xác nhận hai món này không thể được xếp vào thực đơn.

## Kết quả từng lượt

| Lượt | Ngày đạt C/P/L khi tạo ngày | Ngày đạt C/P/L khi tạo tuần | Bữa đạt phân bổ | Lệch kcal lớn nhất |
|---|---:|---:|---:|---:|
| 1 | 10/11 | 21/21 | 140/161 | 2,62% |
| 2 | 8/11 | 21/21 | 145/161 | 2,20% |

Các bảng ghi tỷ lệ theo %, natri và cholesterol theo mg. Dấu ↓ và ↑ chỉ giá trị thấp hơn hoặc cao hơn khoảng C/P/L. Cột cuối liệt kê bữa nằm ngoài khoảng kèm tỷ lệ năng lượng thực tế. Dấu gạch ngang nghĩa là tất cả bữa trong ngày đều đạt khoảng ưu tiên. Các giá trị hiển thị được làm tròn sau khi đối chiếu.

### Tạo từng ngày

**Mốc 1 · 1.200–1.800 kcal · 4 bữa**

| Lượt | Kcal mục tiêu | Ngày | Kcal thực tế | C | P | L | C/P/L | GL | Natri | Cholesterol | Bữa lệch khoảng |
|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---|
| 1 | 1200 | 1 | 1209,87 | 54,54 | 16,84 | 27,11 | Đạt | 71,01 | 1012,47 | 296,50 | Trưa 26,95%, Phụ chiều 6,94%, Tối 38,10% |
| 1 | 1500 | 1 | 1514,02 | 54,42 | 18,76 | 25,89 | Đạt | 79,90 | 1257,02 | 17,55 | — |
| 1 | 1800 | 1 | 1811,05 | 53,04 | 18,87 | 19,73 | L↓ | 78,51 | 1434,86 | 257,50 | Tối 38,89% |
| 2 | 1200 | 1 | 1197,67 | 55,06 | 17,40 | 24,50 | Đạt | 78,29 | 1148,30 | 197,03 | — |
| 2 | 1500 | 1 | 1509,43 | 53,83 | 17,86 | 27,22 | Đạt | 79,53 | 1961,03 | 279,68 | — |
| 2 | 1800 | 1 | 1818,59 | 53,11 | 16,99 | 21,92 | Đạt | 79,19 | 1116,83 | 95,00 | — |

**Mốc 2 · 1.801–2.500 kcal · 5 bữa**

| Lượt | Kcal mục tiêu | Ngày | Kcal thực tế | C | P | L | C/P/L | GL | Natri | Cholesterol | Bữa lệch khoảng |
|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---|
| 1 | 1801 | 1 | 1783,98 | 45,37 | 22,55 | 31,45 | Đạt | 79,59 | 1505,34 | 234,38 | — |
| 1 | 2000 | 1 | 1983,04 | 42,83 | 22,91 | 32,18 | Đạt | 74,42 | 1759,93 | 107,53 | Tối 24,65% |
| 1 | 2306 | 1 | 2312,71 | 43,27 | 20,24 | 30,67 | Đạt | 79,26 | 1984,74 | 258,52 | — |
| 1 | 2500 | 1 | 2491,89 | 41,85 | 20,46 | 30,50 | Đạt | 78,62 | 1964,45 | 161,98 | — |
| 2 | 1801 | 1 | 1796,78 | 44,87 | 22,28 | 31,98 | Đạt | 78,21 | 1992,37 | 246,28 | — |
| 2 | 2000 | 1 | 2009,42 | 44,37 | 22,58 | 29,94 | L↓ | 76,68 | 1775,71 | 199,10 | Sáng 25,37% |
| 2 | 2306 | 1 | 2305,54 | 43,53 | 20,45 | 29,94 | L↓ | 79,97 | 1974,54 | 156,95 | — |
| 2 | 2500 | 1 | 2494,35 | 41,62 | 21,53 | 29,46 | L↓ | 79,35 | 1951,38 | 273,83 | — |

**Mốc 3 · 2.501–3.500 kcal · 6 bữa**

| Lượt | Kcal mục tiêu | Ngày | Kcal thực tế | C | P | L | C/P/L | GL | Natri | Cholesterol | Bữa lệch khoảng |
|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---|
| 1 | 2501 | 1 | 2439,79 | 34,37 | 22,66 | 42,57 | Đạt | 76,80 | 1993,04 | 294,03 | — |
| 1 | 2800 | 1 | 2808,44 | 34,37 | 22,18 | 39,72 | Đạt | 78,99 | 1945,65 | 184,66 | Trưa 30,58%, Phụ chiều 6,85% |
| 1 | 3000 | 1 | 2968,35 | 34,47 | 21,78 | 38,05 | Đạt | 79,79 | 1959,81 | 231,61 | Phụ sáng 6,98% |
| 1 | 3500 | 1 | 3415,60 | 30,87 | 22,39 | 40,66 | Đạt | 79,88 | 1967,00 | 179,83 | Phụ sáng 6,94%, Trưa 30,86% |
| 2 | 2501 | 1 | 2476,31 | 33,51 | 23,04 | 42,83 | Đạt | 77,84 | 1992,59 | 119,50 | Trưa 31,64% |
| 2 | 2800 | 1 | 2759,00 | 35,15 | 22,60 | 38,80 | Đạt | 79,31 | 1819,18 | 220,33 | Phụ chiều 6,97% |
| 2 | 3000 | 1 | 2975,37 | 35,12 | 21,61 | 37,92 | Đạt | 79,58 | 1948,89 | 195,45 | Phụ sáng 6,74% |
| 2 | 3500 | 1 | 3479,50 | 30,65 | 21,05 | 42,33 | Đạt | 80,00 | 1957,81 | 187,85 | Sáng 14,13%, Trưa 36,68%, Phụ chiều 6,92% |


### Tạo theo tuần

**Mốc 1 · 1.200–1.800 kcal · 4 bữa**

| Lượt | Kcal mục tiêu | Ngày | Kcal thực tế | C | P | L | C/P/L | GL | Natri | Cholesterol | Bữa lệch khoảng |
|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---|
| 1 | 1600 | 1 | 1582,42 | 55,06 | 16,49 | 22,86 | Đạt | 79,77 | 1607,84 | 12,75 | — |
| 1 | 1600 | 2 | 1596,49 | 54,25 | 17,49 | 22,97 | Đạt | 77,71 | 1334,92 | 286,75 | — |
| 1 | 1600 | 3 | 1592,66 | 54,60 | 17,92 | 23,14 | Đạt | 78,91 | 1191,62 | 98,48 | Tối 27,68% |
| 1 | 1600 | 4 | 1570,18 | 55,57 | 18,19 | 21,81 | Đạt | 76,67 | 1329,87 | 274,50 | — |
| 1 | 1600 | 5 | 1588,70 | 53,80 | 18,57 | 24,47 | Đạt | 79,78 | 1044,17 | 247,80 | — |
| 1 | 1600 | 6 | 1579,37 | 55,39 | 16,88 | 22,91 | Đạt | 79,96 | 1764,13 | 142,88 | — |
| 1 | 1600 | 7 | 1587,51 | 55,42 | 18,77 | 21,94 | Đạt | 78,41 | 1506,32 | 290,15 | Trưa 27,92%, Phụ chiều 6,92%, Tối 39,43% |
| 2 | 1600 | 1 | 1607,59 | 53,64 | 18,19 | 25,64 | Đạt | 79,76 | 1764,53 | 109,30 | — |
| 2 | 1600 | 2 | 1595,13 | 54,93 | 17,25 | 22,88 | Đạt | 78,90 | 1278,28 | 273,00 | — |
| 2 | 1600 | 3 | 1598,09 | 54,01 | 17,26 | 24,16 | Đạt | 79,55 | 1572,89 | 121,51 | — |
| 2 | 1600 | 4 | 1595,85 | 54,72 | 17,41 | 24,98 | Đạt | 79,91 | 1251,75 | 81,55 | — |
| 2 | 1600 | 5 | 1597,54 | 53,40 | 16,81 | 25,21 | Đạt | 77,57 | 1776,56 | 97,65 | — |
| 2 | 1600 | 6 | 1599,81 | 53,42 | 17,46 | 24,36 | Đạt | 76,81 | 1180,49 | 285,83 | Sáng 30,74% |
| 2 | 1600 | 7 | 1602,91 | 53,49 | 17,58 | 26,75 | Đạt | 79,96 | 1738,35 | 171,30 | — |

**Mốc 2 · 1.801–2.500 kcal · 5 bữa**

| Lượt | Kcal mục tiêu | Ngày | Kcal thực tế | C | P | L | C/P/L | GL | Natri | Cholesterol | Bữa lệch khoảng |
|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---|
| 1 | 2306 | 1 | 2366,49 | 42,16 | 21,99 | 30,73 | Đạt | 79,15 | 1892,15 | 279,25 | Tối 35,26% |
| 1 | 2306 | 2 | 2365,39 | 42,39 | 20,96 | 30,42 | Đạt | 79,07 | 1558,80 | 183,10 | — |
| 1 | 2306 | 3 | 2305,80 | 42,68 | 20,46 | 30,21 | Đạt | 79,85 | 1730,83 | 205,65 | — |
| 1 | 2306 | 4 | 2352,72 | 42,09 | 22,60 | 30,03 | Đạt | 78,30 | 1938,15 | 281,38 | — |
| 1 | 2306 | 5 | 2323,01 | 42,40 | 21,24 | 30,51 | Đạt | 78,35 | 1401,32 | 218,48 | — |
| 1 | 2306 | 6 | 2311,25 | 43,13 | 20,17 | 30,24 | Đạt | 79,66 | 1969,15 | 201,90 | — |
| 1 | 2306 | 7 | 2283,63 | 42,20 | 20,46 | 31,77 | Đạt | 76,76 | 1798,23 | 118,50 | — |
| 2 | 2306 | 1 | 2326,53 | 41,05 | 22,02 | 33,19 | Đạt | 79,79 | 1687,63 | 271,11 | — |
| 2 | 2306 | 2 | 2313,29 | 42,93 | 20,65 | 30,29 | Đạt | 79,07 | 1562,04 | 170,15 | — |
| 2 | 2306 | 3 | 2297,81 | 42,87 | 20,42 | 30,61 | Đạt | 78,75 | 1408,05 | 244,30 | — |
| 2 | 2306 | 4 | 2303,59 | 41,75 | 22,38 | 30,81 | Đạt | 78,41 | 1925,13 | 177,50 | — |
| 2 | 2306 | 5 | 2324,08 | 43,16 | 20,60 | 30,05 | Đạt | 79,28 | 1611,80 | 292,13 | Sáng 17,72%, Tối 35,26% |
| 2 | 2306 | 6 | 2300,94 | 42,41 | 21,81 | 30,49 | Đạt | 78,66 | 1229,46 | 261,25 | — |
| 2 | 2306 | 7 | 2284,42 | 42,36 | 21,81 | 31,30 | Đạt | 79,17 | 1692,18 | 232,25 | — |

**Mốc 3 · 2.501–3.500 kcal · 6 bữa**

| Lượt | Kcal mục tiêu | Ngày | Kcal thực tế | C | P | L | C/P/L | GL | Natri | Cholesterol | Bữa lệch khoảng |
|---:|---:|---:|---:|---:|---:|---:|---|---:|---:|---:|---|
| 1 | 2800 | 1 | 2824,08 | 34,28 | 22,31 | 39,87 | Đạt | 79,67 | 1947,54 | 288,86 | — |
| 1 | 2800 | 2 | 2797,98 | 34,24 | 22,65 | 39,34 | Đạt | 79,41 | 1937,67 | 264,05 | — |
| 1 | 2800 | 3 | 2795,33 | 34,72 | 23,45 | 36,22 | Đạt | 79,40 | 1726,20 | 217,20 | — |
| 1 | 2800 | 4 | 2793,55 | 34,63 | 22,55 | 39,43 | Đạt | 79,40 | 1975,61 | 229,03 | Tối 31,26% |
| 1 | 2800 | 5 | 2798,16 | 33,20 | 23,27 | 39,08 | Đạt | 73,80 | 1956,63 | 256,48 | Tối 30,89%, Phụ tối 6,88% |
| 1 | 2800 | 6 | 2796,66 | 34,16 | 22,38 | 38,73 | Đạt | 79,82 | 1968,86 | 219,75 | Phụ sáng 6,88%, Trưa 30,45%, Tối 30,94% |
| 1 | 2800 | 7 | 2797,53 | 33,66 | 21,96 | 41,18 | Đạt | 78,38 | 1961,64 | 243,58 | — |
| 2 | 2800 | 1 | 2754,40 | 35,41 | 22,81 | 38,74 | Đạt | 79,67 | 1842,85 | 282,11 | — |
| 2 | 2800 | 2 | 2797,17 | 33,52 | 22,41 | 40,46 | Đạt | 79,38 | 1881,74 | 297,65 | — |
| 2 | 2800 | 3 | 2770,13 | 33,32 | 22,14 | 40,27 | Đạt | 75,78 | 1730,34 | 176,05 | — |
| 2 | 2800 | 4 | 2799,39 | 34,28 | 23,05 | 38,27 | Đạt | 78,87 | 1723,52 | 289,91 | Phụ tối 6,87% |
| 2 | 2800 | 5 | 2738,53 | 34,92 | 22,54 | 38,68 | Đạt | 77,85 | 1957,87 | 238,75 | Trưa 30,09% |
| 2 | 2800 | 6 | 2818,43 | 34,37 | 23,04 | 37,87 | Đạt | 79,87 | 1993,65 | 180,05 | Phụ sáng 6,96%, Trưa 31,43%, Phụ chiều 6,83% |
| 2 | 2800 | 7 | 2822,27 | 35,48 | 22,00 | 38,46 | Đạt | 79,84 | 1803,68 | 213,68 | Tối 30,51% |

## Kết quả các bộ kiểm thử

| Thành phần | Đã qua | Bỏ qua |
|---|---:|---:|
| Bộ tối ưu, gồm 19 ca tích hợp kho món | 121 | 0 |
| Kho món | 46 | 0 |
| Hồ sơ và tài khoản | 22 | 3 |
| Giao diện | 214 | 0 |
| Chatbot, bốn nhóm kiểm thử liên quan thực đơn và năng lượng | 183 | 0 |

Ở lượt đầu, hai bài kiểm tra điểm phạt còn dùng trọng số mặc định cũ. Sau khi cập nhật cách tính kỳ vọng theo cấu hình và thêm năm ca kiểm tra biên, lượt chạy lại bộ tối ưu qua 121/121 bài. Ba ca của dịch vụ tài khoản cần Redis riêng nên được bỏ qua khi môi trường chưa có `TEST_REDIS_PORT`. Bản dựng giao diện hoàn tất với cảnh báo của Vite về kích thước tệp JavaScript.

## Cách kiểm tra lại

[WorkbookMealPlanTest](../src/test/java/com/example/mealoptimizerservice/service/WorkbookMealPlanTest.java) gọi dịch vụ tạo thực đơn và bộ giải CP-SAT với danh mục món thật. Chỉ phía tài khoản được giả lập để đặt chính xác kcal đầu vào. Dữ liệu được lưu trong giao dịch thử nghiệm trên PostgreSQL riêng, xóa bộ nhớ đệm của JPA, đọc lại rồi hoàn tác khi kết thúc ca thử.

Để lặp lại, khởi động Food Catalog với bộ dữ liệu 690 món trong môi trường thử nghiệm. Trong thư mục `BackendNutriMenu`, đặt `WORKBOOK_CATALOG_TEST_URL` trỏ tới dịch vụ này và `OPTIMIZER_TEST_DB_URL` trỏ tới PostgreSQL dành riêng cho kiểm thử. Đặt tài khoản kết nối bằng `SPRING_DATASOURCE_USERNAME` và `SPRING_DATASOURCE_PASSWORD`. Sau đó chạy lệnh sau trong PowerShell với JDK 21 và Maven.

```powershell
mvn -f mealoptimizerservice/pom.xml "-Dtest=WorkbookMealPlanTest" test
```

Dòng `POOL` ghi số ứng viên của mỗi mốc. Dòng `BAND_TEST` ghi kcal mục tiêu, số ngày, thứ tự ngày, số bữa, kcal thực tế, C/P/L, GL, natri, cholesterol, số mili giây giải, số mili giây cho cả yêu cầu và tỷ lệ năng lượng từng bữa.

Kết quả phản ánh hành vi của phần mềm trên dữ liệu dinh dưỡng ước tính. Đợt thử này không so sánh hiệu quả điều trị hoặc hiệu quả lâm sàng.

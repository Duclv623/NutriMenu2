"""Quantified additions. Ingredient weights describe the state specified in the name."""
from type2_evidence import study_reference

INGREDIENTS = {
    '168898': ('Bột gạo lứt', 'RICE_GRAIN', []),
    '169961': ('Đậu cô ve xanh, quả tươi', 'ROOT_FRUIT_VEG', []),
    '172231': ('Bột nghệ nguyên chất', 'CONDIMENT', []),
    '169742': ('Bún gạo khô sợi nhỏ', 'NOODLE_TUBER', []),
    '169714': ('Bột gạo trắng', 'RICE_GRAIN', []),
    '174273': ('Bột đậu nành nguyên béo, sống', 'SOY_TOFU', ['ALLERGEN_SOY']),
    '169757': ('Cơm trắng hạt dài đã nấu, không muối', 'RICE_GRAIN', []),
    '171478': ('Ức gà bỏ da đã luộc chín', 'POULTRY', []),
    '168463': ('Cải bó xôi đã luộc để ráo', 'LEAFY_VEG', []),
    '171410': ('Dầu lạc', 'OIL_FAT', ['ALLERGEN_PEANUT']),
    '170172': ('Nước cốt dừa tươi, không đường', 'OIL_FAT', ['ALLERGEN_NUT']),
    '172420': ('Đậu lăng khô', 'NUT_SEED', []),
    '173756': ('Đậu gà khô', 'NUT_SEED', []),
    '173727': ('Đậu đỏ azuki khô', 'NUT_SEED', []),
    '173744': ('Đậu thận đỏ khô', 'NUT_SEED', []),
    '174284': ('Đậu lăng đỏ tách đôi, khô', 'NUT_SEED', []),
    '173758': ('Đậu mắt đen khô', 'NUT_SEED', []),
    '174258': ('Miến đậu xanh Long Khẩu khô', 'NOODLE_TUBER', []),
}

# GI is from a comparable preparation. No measured-GI claim for the app's recipe.
HOPPERS = [
    'Chế dần nước nóng vào bột gạo, trộn thành khối dẻo rồi để nguội bớt.',
    'Ép bột thành sợi nhỏ xếp thành từng bánh tròn mỏng trên vỉ. Hấp đến khi sợi chín kỹ.',
]
BREAKFAST = [
    ('HOPPERS_LENTILS', 'Bánh sợi gạo lứt hấp với cà ri đậu lăng Sri Lanka', 'STEAMED', 'H794',
     [('168898', 65), ('174284', 35), ('172231', 1), ('13003', 4)],
     'Mẫu nghiên cứu dùng bánh sợi gạo lứt và cà ri đậu lăng. Tỷ lệ bột và đậu, loại gia vị và độ chín là lựa chọn của công thức, chưa đo GI riêng.',
     HOPPERS + ['Rửa đậu lăng, nấu với nước, nghệ và gừng băm đến khi mềm sánh. Ăn cả phần cà ri với bánh.']),
    ('HOPPERS_BEANS', 'Bánh sợi gạo trắng hấp với cà ri đậu cô ve Sri Lanka', 'STEAMED', 'H793',
     [('169714', 80), ('169961', 130), ('172231', 1), ('13003', 4)],
     'Mẫu là bánh sợi gạo trắng kèm cà ri đậu. Bảng không ghi giống đậu hay tỷ lệ. Công thức dùng đậu cô ve tươi, nghệ và gừng, chưa đo GI riêng.',
     HOPPERS + ['Tước xơ, rửa và cắt đậu. Nấu với gừng băm, nghệ và ít nước đến khi chín mềm. Dùng cả phần cà ri với bánh.']),
    ('ROTI_SOY', 'Bánh roti gạo đậu nành Sri Lanka', 'PAN_FRIED', '3915',
     [('169714', 60), ('174273', 20)],
     'Bột gạo và bột đậu nành theo tỷ lệ 75:25. Độ dày, độ béo của bột và thời gian nấu có thể khác mẫu.',
     ['Trộn hai loại bột với nước ấm thành khối dẻo.', 'Chia bột, cán mỏng thành bánh tròn.',
      'Áp chảo chống dính không thêm dầu, trở đều, nấu chín kỹ cả hai mặt và phần giữa.']),
    ('CHICKEN_RICE', 'Cơm ức gà rau xanh kiểu Singapore', 'BOILED', 'H13',
     [('169757', 194), ('171478', 100), ('168463', 120), ('171410', 30)],
     'Khối lượng cơm, gà, rau và dầu theo mẫu Singapore. Dùng cải bó xôi làm đại diện rau lá, tính toàn bộ dầu. Cân cơm, gà và rau đã nấu.',
     ['Nấu gạo với dầu lạc. Lượng cơm trong danh sách là khối lượng cơm chín chưa tính dầu.',
      'Luộc chín kỹ ức gà bỏ da, thái lát và cân phần chín.',
      'Luộc cải bó xôi, để ráo, cân phần chín rồi ăn cùng cơm và gà.']),
    ('MAJADRA', 'Cơm đậu lăng kiểu Syria', 'BOILED', '3753',
     [('1004', 40), ('172420', 55)],
     'Mẫu Majadra gồm gạo và đậu lăng. Tỷ lệ 40 g gạo và 55 g đậu khô là công thức đề xuất, chưa đo GI riêng.',
     ['Vo gạo và rửa sạch đậu lăng.', 'Nấu đậu với nước đến khi gần mềm.',
      'Thêm gạo, châm nước vừa đủ, đậy nắp nấu tới khi cả gạo và đậu chín mềm.']),
    ('COCONUT_RICE', 'Cháo gạo cốt dừa Sri Lanka', 'SOUP_SIMMERED', 'H776',
     [('1004', 25), ('170172', 90)],
     'Theo tỷ lệ gạo và nước cốt dừa 25:90 của mẫu Sri Lanka. Độ đặc và lượng chất béo bão hòa trong cốt dừa có thể khác.',
     ['Vo gạo, đun với nước sạch cho đến khi hạt gạo nở.',
      'Khuấy nước cốt dừa tươi vào cháo, không thêm đường.',
      'Đun nhỏ lửa, khuấy đều cho cháo chín nhừ, dùng cả phần nước.']),
]

COOL = ('Để ráo, chia hộp nông và làm lạnh trong vòng 2 giờ ở 4 °C hoặc thấp hơn. '
        'Hôm sau hâm trong lò vi sóng, đảo đều và làm nóng kỹ tới 74 °C.')
BEANS = [
    ('MUNG', 'Đậu xanh nguyên hạt luộc kiểu Philippines', '3010', 60, '3149',
     ['Nhặt và rửa đậu xanh còn vỏ, ngâm trong tủ lạnh qua đêm.',
      'Bỏ nước ngâm rồi luộc đậu với nước mới đến chín mềm.', COOL]),
    ('SOY', 'Đậu nành luộc', '3007', 60, '3168',
     ['Ngâm đậu trong tủ lạnh qua đêm.', 'Đổ nước ngâm, rửa rồi cho vào nồi với nước mới.',
      'Đun sôi và nấu đến khi đậu chín mềm hoàn toàn, để ráo.']),
    ('CHICKPEA', 'Đậu gà luộc kiểu Sri Lanka', '173756', 60, '4127',
     ['Ngâm đậu qua đêm trong tủ lạnh.', 'Rửa và luộc trong nước mới khoảng 40 phút.',
      'Kiểm tra lõi đậu, nấu tiếp nếu cần đến khi mềm hẳn rồi để ráo.']),
    ('AZUKI', 'Đậu đỏ azuki hấp', '173727', 55, '3073',
     ['Ngâm đậu 12 giờ trong tủ lạnh ở 4 °C.', 'Thay nước và rửa sạch đậu.',
      'Hấp khoảng 70 phút, kiểm tra đậu chín mềm trước khi dùng.']),
    ('RAJMA', 'Đậu thận đỏ luộc kiểu Ấn Độ', '173744', 55, '3891',
     ['Ngâm đậu trong tủ lạnh qua đêm, đổ bỏ toàn bộ nước ngâm.',
      'Thêm nước mới và đun sôi mạnh ít nhất 30 phút. Không dùng nồi nấu chậm cho đậu sống.',
      'Tiếp tục nấu đến khi đậu chín mềm hoàn toàn rồi để ráo.']),
    ('MASOOR', 'Đậu lăng đỏ luộc', '174284', 55, '3143',
     ['Nhặt sạn và rửa sạch đậu lăng đỏ.', 'Nấu với nước khoảng 25 phút đến khi chín mềm.',
      'Vớt ra và để ráo, không thêm dầu hoặc đường.']),
    ('COWPEA', 'Đậu mắt đen luộc kiểu Philippines', '173758', 60, '3091',
     ['Ngâm đậu trong tủ lạnh qua đêm.', 'Đổ nước ngâm, rửa rồi luộc trong nước mới đến chín mềm.', COOL]),
    ('PEANUT', 'Lạc luộc kiểu Philippines', '3017', 40, '3243',
     ['Loại hạt hỏng, ngâm lạc nhân trong tủ lạnh qua đêm.', 'Bỏ nước ngâm, luộc với nước mới đến chín mềm.', COOL]),
]


def recipes():
    for code, name, method, row, lines, limitation, steps in BREAKFAST:
        yield code, name, 'COMPOSITE_DISH', method, lines, steps, study_reference(row, limitation)
    for code, name, food, grams, row, steps in BEANS:
        limitation = ('GI tham chiếu của mẫu nghiên cứu. Giống, thời gian nấu và lượng chất tan mất khi để ráo có thể khác. '
                      'Dinh dưỡng ước tính từ hạt khô trước khi ngâm.')
        yield code, name, 'PROTEIN_DISH', 'STEAMED' if code == 'AZUKI' else 'BOILED', [
            (food, grams)], steps, study_reference(row, limitation)
    yield ('BEEHOON', 'Bún gạo sợi nhỏ kiểu Singapore', 'MAIN_STARCH', 'BOILED', [('169742', 50)],
           ['Chọn bún gạo khô sợi mảnh, không pha tinh bột khác.', 'Luộc trong nước sôi khoảng 90 giây.',
            'Kiểm tra và nấu tiếp nếu cần cho sợi chín, để ráo.'],
           study_reference('1987', 'Mẫu beehoon NTUC FairPrice tại Singapore nấu 90 giây. Thành phần bún và thời gian nấu khác có thể làm đổi GI.'))
    yield ('LONGKOU', 'Miến đậu xanh Long Khẩu luộc', 'MAIN_STARCH', 'BOILED', [('174258', 45)],
           ['Chọn miến chỉ làm từ tinh bột đậu xanh.', 'Luộc theo hướng dẫn của nhà sản xuất đến khi chín.',
            'Vớt và để ráo, không thêm đường hoặc dầu.'],
           study_reference('1493', 'Chỉ áp dụng cho miến đậu xanh Long Khẩu. Miến dong và miến pha tinh bột khác có GI khác.'))

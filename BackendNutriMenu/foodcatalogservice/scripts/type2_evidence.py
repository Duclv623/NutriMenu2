"""Reviewed lookups shared by the two catalog builders. Values are per edible portion."""
import json
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

HERE = Path(__file__).resolve().parent
CATALOG = HERE.parent / 'src/test/resources/catalog'
DATA = HERE.parents[2] / 'ai-service/data/structured'
FCT = {r['code']: r for r in json.loads((DATA / 'fct2007/foods.json').read_text('utf8'))}
FCT_URL = '/api/chatbot/documents/vtn-fct-2007/pdf'
NIN_URL = 'https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-thuc-pham'
EXTRACT = json.loads((HERE / 'type2-source-extract.json').read_text('utf8'))
REVIEWS = json.loads((CATALOG / 'glycemic-reviews.json').read_text('utf8'))
HENRY = 'https://www.nature.com/articles/s41387-020-00145-w/tables/1'
THAI = 'https://doi.org/10.47836/ifrj.28.4.15'
INTL = 'https://doi.org/10.2337/dc08-1239'
FDC = 'https://fdc.nal.usda.gov/food-details/{}/nutrients'


def fct(code, name, unit='g'):
    values = [n['value'] for n in FCT[code]['nutrients']
              if name in n['name'].lower() and n['unit'].lower() == unit]
    return values[0] if len(values) == 1 else None


def rounded(value):
    return float(Decimal(str(value)).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))


# The source-specific reviews retain preparation and population limitations.
# These are single foods with a matching published sample, not weighted GI
# extrapolations from one or more ingredients of a mixed dish.
MATCHES = {
    'NHOM_4003_BOILED': ('Bí đỏ luộc', 'https://doi.org/10.1079/BJN20061792', 'Bahado-Singh 2006, pumpkin'),
    'NHOM_4007_BOILED': ('Cà rốt luộc', INTL, 'Atkinson 2008, bảng 1'),
    'NHOM_4030_BOILED': ('Sitaw', HENRY, 'Henry 2021, bảng 1, dòng 291'),
    'NHOM_4036_BOILED': ('Togue', HENRY, 'Henry 2021, bảng 1, dòng 308'),
    'NHOM_4098_BOILED': ('Sayote', HENRY, 'Henry 2021, bảng 1, dòng 307'),
    'NIN_BULK_VPF_000070': ('Sitaw', HENRY, 'Henry 2021, bảng 1, dòng 291'),
    'NIN_BULK_VPF_000077': ('Togue', HENRY, 'Henry 2021, bảng 1, dòng 308'),
    'NIN_BULK_VPF_000398': ('Cam tươi', INTL, 'Atkinson 2008, bảng 1'),
    'NIN_BULK_VPF_000411': ('Măng cụt', THAI, 'Kamchansuppasin 2021, bảng 3'),
    'NIN_BULK_VPF_000415': ('Nhãn tươi', THAI, 'Kamchansuppasin 2021, bảng 3, dòng 9'),
    'NIN_BULK_VPF_000418': ('Bơ tươi', HENRY, 'Henry 2021, bảng 1, dòng 309'),
    'NIN_BULK_VPF_000420': ('Quýt tươi', THAI, 'Kamchansuppasin 2021, bảng 3, dòng 8'),
    'NIN_BULK_VPF_000423': ('Táo tây', INTL, 'Atkinson 2008, bảng 1'),
}


def reference(code):
    if code not in MATCHES:
        return None
    food, source, locator = MATCHES[code]
    review = REVIEWS[code]
    if review['status'] != 'ESTIMATE' or rounded(
            Decimal(str(review['gi'])) * Decimal(str(review['availableCarbG'])) / 100
    ) != review['gl']:
        raise ValueError(f'Inconsistent GI/GL evidence for {code}')
    return dict(food=food, gi=review['gi'], source=source, locator=locator,
                limitation=review['basis'], availableCarbG=review['availableCarbG'])


# Exact food codes for plain single foods. Only transfer a zero when the
# corresponding table explicitly reports zero, which is independent of mass.
ZERO_CHOL = {
    '000064': '4002', '000070': '4030', '000071': '4029', '000072': '3025',
    '000077': '4036', '000087': '4080', '000088': '4086',
    '000397': '5001', '000398': '5002', '000401': '5007', '000402': '5011',
    '000403': '5013', '000406': '5016', '000407': '5017', '000410': '5023',
    '000415': '5035', '000416': '5037', '000418': '5042', '000419': '5056',
    '000420': '5047', '000421': '5048', '000426': '5054', '000427': '5055',
}
ZERO_FIBER = {
    '000074': '7041', '000090': '7054', '000091': '7002', '000093': '7032',
    '000094': '7013', '000096': '7017', '000098': '7028', '000100': '8051',
    '000375': '9001', '000377': '9001', '000379': '9010', '000380': '9004',
    '000387': '10004', '000394': '10001',
}
STARCHES = {'Khoai lang luộc': '2008', 'Sắn luộc': '2004', 'Ngô luộc': '1023'}


def nin_supplement(row):
    code = row['code']
    vpf = code.removeprefix('NIN_BULK_VPF_')
    if vpf in ZERO_FIBER:
        food = ZERO_FIBER[vpf]
        if row['fiberG'] is not None or fct(food, 'fiber') != 0:
            raise ValueError(code)
        values = {'fiberG': 0}
    else:
        food = ZERO_CHOL.get(vpf) or STARCHES.get(row['nameVi'])
        if not food:
            return None
        if row['cholesterolMg'] is not None or fct(food, 'cholesterol', 'mg') != 0:
            raise ValueError(code)
        values = {'cholesterolMg': 0}
    note = f"Bảng thành phần thực phẩm Việt Nam 2007, mã {food}, tr. {FCT[food]['page']}."
    if row['fiberG'] is None and (row['nameVi'] in STARCHES or vpf == '000427'):
        # As in the original NIN portion reviews, this is a nutrient ratio,
        # not an assumption that a pictured serving weighs 100 g.
        values['fiberG'] = rounded(Decimal(str(row['carbohydrateG'])) *
                                   Decimal(str(fct(food, 'fiber'))) / Decimal(str(fct(food, 'glucid'))))
        note += (' Ước tính chất xơ bằng cách nhân tỷ lệ chất xơ/Carbs với lượng Carbs của khẩu phần theo nguồn. '
                 'Giống, độ chín và chế biến có thể làm thay đổi tỷ lệ.')
    return dict(values=values, note=note, source=FCT_URL)


def supplement_ingredient(item, nin_row):
    code = item['code']
    for field, nutrient, unit in [('fiber', 'fiber', 'g'), ('cholesterol', 'cholesterol', 'mg')]:
        if item.get(field) is None and code in FCT and item['page'] is not None:
            item[field] = fct(code, nutrient, unit)
    if code == '8029' and item['sodium'] is None and nin_row.get('sodium_mg'):
        item['sodium'] = float(nin_row['sodium_mg'])
        item['additionalSource'] = 'NIN 8029, natri'
    for field, fdc in {'8024': [('sodium', '175176'), ('cholesterol', '175176')],
                       '2010': [('sodium', '169308')]}.get(code, []):
        if item[field] is None:
            item[field] = EXTRACT['per100g'][fdc][field]
            item['additionalSource'] = FDC.format(fdc)


def add_usda_ingredients(foods, definitions):
    for code, (name, group, tags) in definitions.items():
        data = EXTRACT['per100g'][code]
        foods[code] = dict(code=code, name=name, group=group, tags=tags,
                           source='USDA', page=None, basis='USDA_TOTAL_MINUS_FIBER',
                           total=data['carb'], available=rounded(data['carb'] - data['fiber']),
                           **{k: data[k] for k in ('energy', 'protein', 'fat', 'carb',
                                                    'fiber', 'sodium', 'cholesterol')})


def study_reference(row, limitation):
    if row.startswith('H'):
        food, gi = {'H13': ('White rice cooked with oil, served with chicken breast and leafy vegetables', 50),
                    'H776': ('Coconut milk porridge', 31),
                    'H793': ('White rice flour string hoppers + beans curry', 41.96),
                    'H794': ('Brown rice flour string hoppers + lentil curry', 44.30)}[row]
        return dict(food=food, gi=gi, source=HENRY, locator='Henry 2021, bảng 1, dòng ' + row[1:],
                    limitation=limitation, scale='GLUCOSE_100')
    data = EXTRACT['sydney'][row]
    if 'unpublished' in data['studyCitation'].lower():
        raise ValueError(row)
    return dict(**data, source=EXTRACT['sydneySource'], locator=f'GI Search {row}, {data["studyCitation"]}',
                limitation=limitation, scale='GLUCOSE_100')

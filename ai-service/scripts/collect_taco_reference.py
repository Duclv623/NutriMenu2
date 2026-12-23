"""Extract the verified cooked chicken record, including the preparation protocol."""
import hashlib
import io
import json
import re

import httpx
from pypdf import PdfReader

from rag_app.config import ROOT

URL = ('https://nepa.unicamp.br/wp-content/uploads/sites/27/2023/10/'
       'taco_4_edicao_ampliada_e_revisada.pdf')
PDF_SHA256 = '2002aec5615b5b1395aaa8fa675635bbb7f712c33f278af5e332f1cac8f108c8'
LABEL = 'Frango, peito, sem pele, cozido'


def extract(data):
    if hashlib.sha256(data).hexdigest() != PDF_SHA256:
        raise ValueError('TACO edition changed. Review the table and preparation before importing.')
    doc = PdfReader(io.BytesIO(data))
    first, second, prep_start, prep_end = [doc.pages[n - 1].extract_text() for n in (55, 56, 135, 136)]
    protocol = ' '.join((prep_start + '\n' + prep_end).split())
    method = protocol.split(LABEL, 1)[1].split('6. Deixar esfriar.', 1)[0]
    if not all(term in method for term in ('retirar a pele', 'Não adicionar nenhum ingrediente',
                                           'em 3 litros de água', '45 minutos', 'Desprezar a água')):
        raise ValueError('TACO 408 cooking protocol mismatch')
    rows = []
    for text in (first, second):
        if '100 gramas de parte comestível' not in ' '.join(text.split()):
            raise ValueError('TACO basis changed')
        row, = [line.strip() for line in text.splitlines() if line.strip().startswith('408 ')]
        rows.append(row)
    if not rows[0].startswith('408 ' + LABEL + ' '):
        raise ValueError('Unexpected TACO food identity')
    # Keep original decimal strings and column order. NA (fiber) is not zero.
    main = rows[0].split(LABEL, 1)[1].split()
    minerals = rows[1].split()[1:]
    return dict(source_url=URL, pdf_sha256=PDF_SHA256, table=1, code='408', label=LABEL,
                pdf_pages=[55, 56], printed_pages=[52, 53], preparation_pdf_pages=[135, 136],
                basis_g=100, preparation='Bỏ da, luộc trong nước không thêm gia vị, bỏ nước luộc.',
                energy_kcal=main[1], protein_g=main[3], fat_g=main[4],
                carbohydrate_g=main[6], sodium_mg=minerals[3])


if __name__ == '__main__':
    response = httpx.get(URL, timeout=45, follow_redirects=True)
    response.raise_for_status()
    snapshot = extract(response.content)
    target = ROOT / 'data/structured/common_food_references/taco-408.json'
    payload = json.dumps(snapshot, ensure_ascii=False, indent=2) + '\n'
    target.write_bytes(payload.encode())
    print(target.name, hashlib.sha256(payload.encode()).hexdigest())

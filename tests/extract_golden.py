"""Re-extract tests/excel-golden.json from the source workbook (cached values).

usage: python3 tests/extract_golden.py path/to/THE-MONEY-GAME.xlsx   (needs openpyxl)
"""
import json, sys
import openpyxl

wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
v = lambda sheet, cell: wb[sheet][cell].value
race = wb['แข่ง 30 ปี']
assert race['B2'].value == 1, 'save the workbook with case 1 (base case) selected'
golden = {
    'source': 'THE MONEY GAME V7 workbook, default assumptions',
    'pay': v('ค่างวด', 'C4'),
    'payAfterRefi': v('ค่างวด', 'F4'),
    'interestAllPromoRate': v('ค่างวด', 'D4'),
    'parts': [v('เงินที่เสียจริง', f'B{r}') for r in range(4, 9)],
    'exact': v('เงินที่เสียจริง', 'B9'),
    'exactPct': v('กฎ 5%', 'B8'),
    'rule5': v('กฎ 5%', 'B14'),
    'noRefiBreakEven': v('กฎ 5%', 'C25'),
    'race': {str(int(race[f'A{r}'].value)): [race[f'B{r}'].value, race[f'C{r}'].value] for r in range(13, 43)},
    'stepUp': {'months': v('ผ่อนไว vs ลงทุน', 'B23'), 'interest': v('ผ่อนไว vs ลงทุน', 'B26')},
}
json.dump(golden, open('tests/excel-golden.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('wrote tests/excel-golden.json')

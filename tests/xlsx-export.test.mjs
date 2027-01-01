import test from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'

// Stub Nuxt auto-import createError for standalone unit tests
globalThis.createError = ({ statusCode, message }) => Object.assign(new Error(message), { statusCode })
globalThis.setResponseHeader = () => {}

const {
    MAX_EXPORT_ROWS,
    buildExportFilename,
    createStyledSheet,
    parseExportScope,
    sanitizeExcelCell,
} = await import('../server/utils/xlsxExport.ts')

const { auditMutationLabels } = await import('../shared/adminAudit.ts')

test('sanitizeExcelCell neutralizes formula injection prefixes', () => {
    assert.equal(sanitizeExcelCell('=SUM(A1:A10)'), "'=SUM(A1:A10)")
    assert.equal(sanitizeExcelCell('+1+1'), "'+1+1")
    assert.equal(sanitizeExcelCell('-2*3'), "'-2*3")
    assert.equal(sanitizeExcelCell('@cmd'), "'@cmd")
    assert.equal(sanitizeExcelCell('\tformula'), "'\tformula")
    assert.equal(sanitizeExcelCell('\rformula'), "'\rformula")
    assert.equal(sanitizeExcelCell('Yi Peng Festival'), 'Yi Peng Festival')
    assert.equal(sanitizeExcelCell(5999.5), 5999.5)
    assert.equal(sanitizeExcelCell(true), true)
    assert.equal(sanitizeExcelCell(null), '')
})

test('parseExportScope handles days, range, limit, and all modes in Bangkok time', () => {
    const fixedNow = new Date('2027-01-01T15:00:00Z') // 2027-01-01 22:00 Asia/Bangkok

    const days30 = parseExportScope({ scope: 'days', days: '30' }, 'days', fixedNow)
    assert.equal(days30.scope, 'days')
    assert.equal(days30.days, 30)
    assert.equal(days30.suffix, 'last30d')
    assert.equal(days30.limit, MAX_EXPORT_ROWS)
    assert.equal(days30.fromUtcSql, '2026-12-02 17:00:00')
    assert.equal(days30.toUtcExclusiveSql, '2027-01-01 17:00:00')

    const range = parseExportScope({ scope: 'range', from: '2026-12-01', to: '2026-12-31' }, 'days', fixedNow)
    assert.equal(range.scope, 'range')
    assert.equal(range.suffix, '2026-12-01_2026-12-31')
    assert.equal(range.fromUtcSql, '2026-11-30 17:00:00')
    assert.equal(range.toUtcExclusiveSql, '2026-12-31 17:00:00')

    const limit100 = parseExportScope({ scope: 'limit', limit: '100' }, 'all', fixedNow)
    assert.equal(limit100.scope, 'limit')
    assert.equal(limit100.limit, 100)
    assert.equal(limit100.suffix, 'top100')

    const all = parseExportScope({ scope: 'all' }, 'days', fixedNow)
    assert.equal(all.scope, 'all')
    assert.equal(all.limit, MAX_EXPORT_ROWS)
    assert.equal(all.suffix, 'all')

    assert.throws(() => parseExportScope({ scope: 'days', days: '15' }), { statusCode: 400 })
    assert.throws(() => parseExportScope({ scope: 'range', from: '2027-01-02', to: '2027-01-01' }), { statusCode: 400 })
    assert.throws(() => parseExportScope({ scope: 'limit', limit: '0' }), { statusCode: 400 })
    assert.throws(() => parseExportScope({ scope: 'limit', limit: '99999' }), { statusCode: 400 })
    assert.throws(() => parseExportScope({ scope: 'unknown' }), { statusCode: 400 })
})

test('createStyledSheet produces readable multi-sheet XLSX buffer', async () => {
    const workbook = new ExcelJS.Workbook()
    createStyledSheet(workbook, 'สรุปคำสั่งซื้อ', [
        { header: 'ลูกค้า', key: 'name' },
        { header: 'ยอดชำระ', key: 'amount', numFmt: '#,##0.00', align: 'right' },
    ], [
        { name: '=HYPERLINK("http://evil")', amount: 5999 },
        { name: 'สมชาย ใจดี', amount: 11998 },
    ])
    createStyledSheet(workbook, 'รายใบตั๋ว', [
        { header: 'รหัสตั๋ว', key: 'code' },
    ], [
        { code: 'YP-001' },
        { code: 'YP-002' },
    ])

    const buffer = await workbook.xlsx.writeBuffer()
    const loaded = new ExcelJS.Workbook()
    await loaded.xlsx.load(buffer)

    assert.equal(loaded.worksheets.length, 2)
    const summarySheet = loaded.getWorksheet('สรุปคำสั่งซื้อ')
    assert.equal(summarySheet.getCell('A1').value, 'ลูกค้า')
    assert.equal(summarySheet.getCell('A2').value, "'=HYPERLINK(\"http://evil\")")
    assert.equal(summarySheet.getCell('B2').value, 5999)
    assert.equal(summarySheet.getCell('A3').value, 'สมชาย ใจดี')

    const ticketSheet = loaded.getWorksheet('รายใบตั๋ว')
    assert.equal(ticketSheet.rowCount, 3)
    assert.equal(ticketSheet.getCell('A2').value, 'YP-001')
})

test('audit labels include all three export actions', () => {
    assert.ok(auditMutationLabels.orders_exported)
    assert.ok(auditMutationLabels.audit_logs_exported)
    assert.ok(auditMutationLabels.users_exported)
    const filename = buildExportFilename('orders', 'last30d', new Date('2027-01-01T15:00:00Z'))
    assert.equal(filename, 'orders_last30d_20270101_2200.xlsx')
})

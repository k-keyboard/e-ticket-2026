import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { orderPaymentMethodLabel } from '../app/utils/orderPaymentMethod.ts'
import { orderPaymentAmountLabel } from '../app/utils/orderPaymentAmount.ts'

test('orders display paid totals and actual Stripe fee/net in their correct units', () => {
    const order = { payment_status: 'paid', currency: 'thb', total_amount: '5999.00', fee_minor: '10591', net_minor: '589309' }
    assert.equal(orderPaymentAmountLabel(order, 'total_amount'), '฿5,999.00')
    assert.equal(orderPaymentAmountLabel(order, 'fee_minor'), '฿105.91')
    assert.equal(orderPaymentAmountLabel(order, 'net_minor'), '฿5,893.09')
    assert.equal(orderPaymentAmountLabel({ ...order, fee_minor: 0 }, 'fee_minor'), '฿0.00')
    assert.equal(orderPaymentAmountLabel({ ...order, net_minor: null }, 'net_minor'), '—')
    assert.equal(orderPaymentAmountLabel({ ...order, payment_status: 'pending' }, 'total_amount'), '—')
    assert.equal(orderPaymentAmountLabel({ ...order, currency: 'usd' }, 'fee_minor'), '—')
})

test('payment labels distinguish actual Stripe methods from missing data', () => {
    assert.equal(orderPaymentMethodLabel({ payment_method_type: 'promptpay' }), 'QR พร้อมเพย์')
    assert.equal(orderPaymentMethodLabel({ payment_method_type: 'card' }), 'บัตร')
    assert.equal(orderPaymentMethodLabel({ payment_method_type: 'link' }), 'link')
    assert.equal(orderPaymentMethodLabel({ payment_status: 'paid', stripe_syncable: '1' }), 'รอข้อมูลจาก Stripe')
    assert.equal(orderPaymentMethodLabel({ payment_status: 'paid', stripe_syncable: 0 }), 'ไม่มีข้อมูลช่องทาง')
    assert.equal(orderPaymentMethodLabel({ payment_status: 'pending', stripe_syncable: 1 }), '—')
})

const source = stripTypeScriptTypes(readFileSync(new URL('../server/api/orders/index.get.ts', import.meta.url), 'utf8'))
const loadHandler = (...deps) => new Function('defineEventHandler', 'requireAccountAdmin', 'setResponseHeader', 'db',
    source.replace('export default ', 'return '))(fn => fn, ...deps)

test('orders API restricts access and preserves ticket rows without Stripe details', async () => {
    let allowed = false
    const rows = [
        { id: 11, ticket_code: 'ticket-a', payment_method_type: 'promptpay', stripe_syncable: 1 },
        { id: 10, ticket_code: 'ticket-b', payment_method_type: null, stripe_syncable: 1 },
    ]
    const event = {}
    const handler = loadHandler(async request => {
        assert.equal(request, event)
        if (!allowed) throw Object.assign(new Error('Forbidden'), { statusCode: 403 })
    }, (_, name, value) => assert.deepEqual([name, value], ['Cache-Control', 'no-store']), {
        query: async sql => {
            assert.ok(allowed)
            assert.match(sql, /LEFT JOIN order_stripe_payment_details p ON p.order_id = o.id/)
            assert.match(sql, /p.payment_method_type,/)
            assert.match(sql, /o.currency,/)
            assert.match(sql, /p.fee_minor,\s+p.net_minor,/)
            assert.match(sql, /AS stripe_syncable/)
            return [rows]
        },
    })
    await assert.rejects(handler(event), { statusCode: 403 })
    allowed = true
    assert.deepEqual(await handler(event), { success: true, data: rows })
})
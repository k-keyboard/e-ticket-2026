type OrderPaymentAmounts = {
    payment_status?: string | null
    currency?: string | null
    total_amount?: number | string | null
    fee_minor?: number | string | null
    net_minor?: number | string | null
}

export function orderPaymentAmountLabel(order: OrderPaymentAmounts, field: 'total_amount' | 'fee_minor' | 'net_minor') {
    const currency = order.currency?.toUpperCase()
    const value = order[field]
    if (order.payment_status !== 'paid' || !currency || !/^[A-Z]{3}$/.test(currency) || value == null || value === '') return '—'

    const amount = Number(value)
    if (!Number.isFinite(amount)) return '—'
    if (field !== 'total_amount' && currency !== 'THB') return '—'

    return new Intl.NumberFormat('th-TH', { style: 'currency', currency })
        .format(field === 'total_amount' ? amount : amount / 100)
}
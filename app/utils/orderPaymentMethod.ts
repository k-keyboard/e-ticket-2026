export function orderPaymentMethodLabel(order: {
    payment_method_type?: string | null
    payment_status?: string | null
    stripe_syncable?: number | string | boolean | null
}) {
    if (order.payment_method_type === 'promptpay') return 'QR พร้อมเพย์'
    if (order.payment_method_type === 'card') return 'บัตร'
    if (order.payment_method_type) return order.payment_method_type
    if (order.payment_status !== 'paid') return '—'
    return Number(order.stripe_syncable) === 1 ? 'รอข้อมูลจาก Stripe' : 'ไม่มีข้อมูลช่องทาง'
}
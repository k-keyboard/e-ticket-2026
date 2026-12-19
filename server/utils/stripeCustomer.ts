type CheckoutCustomerSession = {
    customer_details?: {
        individual_name?: string | null
        name?: string | null
    } | null
    collected_information?: {
        individual_name?: string | null
    } | null
}

export const getCheckoutCustomerName = (session: CheckoutCustomerSession): string => {
    const names = [
        session.customer_details?.individual_name,
        session.collected_information?.individual_name,
        session.customer_details?.name,
    ]
    return names.find(name => typeof name === 'string' && name.trim())?.trim() || 'Guest'
}
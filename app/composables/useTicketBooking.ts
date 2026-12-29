type BookingOffer = {
    id: number
    event_edition_id: number
    priceId?: string | null
    price: number | string
    currency: string
    stock_quantity: number
}

const offerKey = (offer: BookingOffer | null | undefined) => offer && JSON.stringify([
    offer.id, offer.event_edition_id, offer.priceId, Number(offer.price), offer.currency,
])

export const useTicketBooking = (
    getOffer: () => BookingOffer | null | undefined,
    isBlocked: () => boolean,
    reloadOffer: (displayed: BookingOffer) => Promise<BookingOffer | null | undefined>,
) => {
    const auth = useAuthStore()
    const { user } = storeToRefs(auth)
    const sessionFetch = useSessionFetch()
    const bookingTermsOpen = ref(false)
    const acceptedBookingTerms = ref(false)
    const isProcessing = ref(false)
    const canOpenBooking = computed(() => {
        const offer = getOffer()
        return !isBlocked() && !!offer?.priceId && offer.stock_quantity > 0
    })
    let displayed: BookingOffer | undefined
    let disposed = false
    onScopeDispose(() => { disposed = true })

    watch(() => offerKey(getOffer()), () => { acceptedBookingTerms.value = false }, { flush: 'sync' })

    const showLoginWarning = () => Modal.warning({
        title: 'Please Login First',
        content: 'You must be logged in to purchase a ticket. Please sign in to your account to continue.',
        okText: 'Go to Login',
        centered: true,
        maskClosable: true,
        onOk: () => navigateTo('/login'),
    })

    const openBookingTerms = () => {
        const offer = getOffer()
        if (!offer || !canOpenBooking.value || isProcessing.value || bookingTermsOpen.value) return
        if (!user.value?.email) {
            showLoginWarning()
            return
        }
        displayed = { ...offer }
        acceptedBookingTerms.value = false
        bookingTermsOpen.value = true
    }

    const rejectChangedOffer = () => {
        bookingTermsOpen.value = false
        message.warning('The ticket on sale has changed or is unavailable. Please review the ticket before purchasing.')
    }

    const validateAndCheckout = async () => {
        if (!bookingTermsOpen.value || acceptedBookingTerms.value !== true || isProcessing.value || isBlocked() || !displayed) return
        const expected = offerKey(displayed)
        if (offerKey(getOffer()) !== expected) {
            rejectChangedOffer()
            return
        }
        isProcessing.value = true
        try {
            const offer = await reloadOffer(displayed)
            if (disposed || !bookingTermsOpen.value) return
            if (!offer?.priceId || offerKey(offer) !== expected || offerKey(getOffer()) !== expected || isBlocked()) {
                rejectChangedOffer()
                return
            }
            if (offer.stock_quantity <= 0 || !(Number(getOffer()?.stock_quantity) > 0)) {
                bookingTermsOpen.value = false
                Modal.info({
                    title: 'Ticket Unavailable',
                    content: 'This ticket is currently sold out. Please check back later or contact support.',
                    okText: 'Understood',
                    centered: true,
                    maskClosable: true,
                    wrapClassName: 'lanna-soldout-modal',
                })
                return
            }
            const email = user.value?.email
            if (!email) {
                bookingTermsOpen.value = false
                showLoginWarning()
                return
            }
            if (acceptedBookingTerms.value !== true) return
            const response = await sessionFetch<{ url?: string }>('/api/stripe/checkout', {
                method: 'POST',
                headers: { Authorization: `Bearer ${auth.token}` },
                body: { priceId: offer.priceId, email, eventEditionId: offer.event_edition_id, acceptedBookingTerms: true },
            })
            if (response.url && !disposed) window.location.href = response.url
        } catch (error) {
            if (disposed) return
            const status = (error as { statusCode?: number } | null)?.statusCode
            if (status === 404 || status === 409) {
                rejectChangedOffer()
            } else {
                message.error('System error, cannot proceed to checkout.')
                console.error(error)
            }
        } finally {
            isProcessing.value = false
        }
    }

    return { bookingTermsOpen, acceptedBookingTerms, isProcessing, canOpenBooking, openBookingTerms, validateAndCheckout }
}
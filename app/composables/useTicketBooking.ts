import { normalizeAccountEmail } from '#shared/accountPolicy'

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
    const guestModalOpen = ref(false)
    const guestForm = reactive({ email: '', confirmEmail: '' })
    const guestError = ref('')
    const canOpenBooking = computed(() => {
        const offer = getOffer()
        return !isBlocked() && !!offer?.priceId && offer.stock_quantity > 0
    })
    let displayed: BookingOffer | undefined
    let disposed = false
    onScopeDispose(() => { disposed = true })

    watch(() => offerKey(getOffer()), () => {
        acceptedBookingTerms.value = false
        guestModalOpen.value = false
        guestError.value = ''
    }, { flush: 'sync' })

    const openBookingTerms = () => {
        const offer = getOffer()
        if (!offer || !canOpenBooking.value || isProcessing.value || bookingTermsOpen.value) return
        displayed = { ...offer }
        acceptedBookingTerms.value = false
        guestError.value = ''
        bookingTermsOpen.value = true
    }

    const rejectChangedOffer = () => {
        bookingTermsOpen.value = false
        guestModalOpen.value = false
        message.warning('The ticket on sale has changed or is unavailable. Please review the ticket before purchasing.')
    }

    const startCheckout = async (offer: BookingOffer, email: string, confirmEmail?: string) => {
        const isGuest = !auth.token
        const response = isGuest
            ? await $fetch<{ url?: string }>('/api/stripe/checkout', {
                method: 'POST',
                body: {
                    priceId: offer.priceId,
                    email,
                    confirmEmail,
                    eventEditionId: offer.event_edition_id,
                    acceptedBookingTerms: true,
                },
            })
            : await sessionFetch<{ url?: string }>('/api/stripe/checkout', {
                method: 'POST',
                headers: { Authorization: `Bearer ${auth.token}` },
                body: {
                    priceId: offer.priceId,
                    email,
                    eventEditionId: offer.event_edition_id,
                    acceptedBookingTerms: true,
                },
            })
        if (response.url && !disposed) {
            guestModalOpen.value = false
            window.location.href = response.url
        }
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
            if (acceptedBookingTerms.value !== true) return
            const email = user.value?.email
            if (!email) {
                displayed = { ...offer }
                bookingTermsOpen.value = false
                guestError.value = ''
                guestModalOpen.value = true
                return
            }
            await startCheckout(offer, email)
        } catch (error) {
            if (disposed) return
            const status = (error as { statusCode?: number } | null)?.statusCode
            if (status === 404 || status === 409) {
                rejectChangedOffer()
            } else if (status === 429) {
                message.warning('Too many checkout attempts. Please wait a few minutes and try again.')
            } else {
                message.error('System error, cannot proceed to checkout.')
                console.error(error)
            }
        } finally {
            isProcessing.value = false
        }
    }

    const submitGuestCheckout = async () => {
        if (!guestModalOpen.value || acceptedBookingTerms.value !== true || isProcessing.value || isBlocked() || !displayed) return
        guestError.value = ''
        let email: string
        let confirmEmail: string
        try { email = normalizeAccountEmail(guestForm.email) } catch {
            guestError.value = 'Please enter a valid email address.'
            return
        }
        try { confirmEmail = normalizeAccountEmail(guestForm.confirmEmail) } catch {
            guestError.value = 'Please confirm your email address.'
            return
        }
        if (email !== confirmEmail) {
            guestError.value = 'Email addresses do not match.'
            return
        }
        const expected = offerKey(displayed)
        if (offerKey(getOffer()) !== expected) {
            rejectChangedOffer()
            return
        }
        isProcessing.value = true
        try {
            const offer = await reloadOffer(displayed)
            if (disposed || !guestModalOpen.value) return
            if (!offer?.priceId || offerKey(offer) !== expected || offerKey(getOffer()) !== expected || isBlocked()) {
                rejectChangedOffer()
                return
            }
            if (offer.stock_quantity <= 0 || !(Number(getOffer()?.stock_quantity) > 0)) {
                guestModalOpen.value = false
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
            await startCheckout(offer, email, confirmEmail)
        } catch (error) {
            if (disposed) return
            const status = (error as { statusCode?: number; data?: { message?: string } } | null)?.statusCode
            if (status === 404 || status === 409) {
                rejectChangedOffer()
            } else if (status === 429) {
                guestError.value = 'Too many checkout attempts. Please wait a few minutes and try again.'
            } else if (status === 400 && (error as { data?: { message?: string } })?.data?.message) {
                guestError.value = (error as { data?: { message?: string } }).data!.message!
            } else {
                message.error('System error, cannot proceed to checkout.')
                console.error(error)
            }
        } finally {
            isProcessing.value = false
        }
    }

    return {
        bookingTermsOpen,
        acceptedBookingTerms,
        isProcessing,
        canOpenBooking,
        openBookingTerms,
        validateAndCheckout,
        guestModalOpen,
        guestForm,
        guestError,
        submitGuestCheckout,
    }
}
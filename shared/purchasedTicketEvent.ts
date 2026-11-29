import { isEventDate } from './eventEdition.ts'

type EventFields = {
    event_edition_id?: number | null
    event_name_snapshot?: string | null
    event_year?: number | null
    event_code?: string | null
    event_starts_on?: string | null
    event_ends_on?: string | null
}

const complete = (value: EventFields) => Boolean(
    value.event_name_snapshot?.trim() && Number.isInteger(value.event_year) &&
    value.event_year! >= 1900 && value.event_year! <= 9999 &&
    isEventDate(value.event_starts_on) && isEventDate(value.event_ends_on) &&
    value.event_ends_on! >= value.event_starts_on! &&
    Number(value.event_starts_on!.slice(0, 4)) === value.event_year
)

// Read-only resolution: never replace a complete purchase snapshot or combine
// fields from two events. An explicit purchased edition takes priority over the
// product binding, even if that purchased edition no longer exists.
export const resolvePurchasedTicketEvent = (snapshot: EventFields, linked: EventFields | null) => {
    if (complete(snapshot)) return { ...snapshot, event_details_source: 'snapshot' }
    const fields = ['event_edition_id', 'event_name_snapshot', 'event_year', 'event_code',
        'event_starts_on', 'event_ends_on'] as const
    const compatible = linked && fields.every(key =>
        snapshot[key] === null || snapshot[key] === undefined || snapshot[key] === '' || snapshot[key] === linked[key])
    if (linked && complete(linked) && compatible) {
        return { ...linked, event_details_source: snapshot.event_edition_id ? 'purchased_edition' : 'ticket_binding' }
    }
    return { ...snapshot, event_details_source: 'unavailable' }
}
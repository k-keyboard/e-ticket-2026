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

// Display the current details of the linked edition, not its old snapshot.
// An explicit purchased edition takes priority over the package binding.
export const resolvePurchasedTicketEvent = (snapshot: EventFields, linked: EventFields | null) => {
    const matches = linked && (snapshot.event_edition_id != null
        ? snapshot.event_edition_id === linked.event_edition_id
        : snapshot.event_year == null || snapshot.event_year === linked.event_year)
    if (linked && complete(linked) && matches) {
        return { ...linked, event_details_source: snapshot.event_edition_id ? 'purchased_edition' : 'ticket_binding' }
    }
    if (complete(snapshot)) return { ...snapshot, event_details_source: 'snapshot' }
    return { ...snapshot, event_details_source: 'unavailable' }
}
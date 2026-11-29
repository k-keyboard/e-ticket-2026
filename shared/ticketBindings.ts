type Edition = { id: number, name: string, event_year: number, starts_on: string | null, ends_on: string | null }
type Ticket = { id: number, name: string, event_edition_id: number | null, ticket_type: string | null }

export const describeTicketBindings = (tickets: Ticket[], editions: Edition[]) => {
    const byId = new Map(editions.map(edition => [edition.id, edition]))
    return tickets.map(ticket => ({ ...ticket, edition: byId.get(ticket.event_edition_id!) || null }))
}
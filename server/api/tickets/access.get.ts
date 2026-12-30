import { createHash } from 'node:crypto'
import type { RowDataPacket } from 'mysql2/promise'
import { mapPackageInclusions } from '../../../shared/ticketInclusions'
import { resolvePurchasedTicketEvent } from '../../../shared/purchasedTicketEvent'

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    const rawToken = getQuery(event).token
    if (typeof rawToken !== 'string' || !/^[a-f0-9]{64}$/.test(rawToken)) {
        throw createError({ statusCode: 404, message: 'Ticket not found' })
    }
    const tokenHash = createHash('sha256').update(rawToken).digest('hex')

    const [rows] = await db.query<(RowDataPacket & Parameters<typeof mapPackageInclusions>[0][number])[]>(`
        SELECT ot.id AS issued_ticket_id, o.id AS order_id, o.created_at, o.customer_name AS attendee_name, ot.is_used,
               t.id AS package_id, COALESCE(t.name, ot.ticket_name_snapshot, 'Ticket') AS ticket_name,
               t.description AS ticket_description, t.image AS image,
               i.title AS inclusion_title, i.description AS inclusion_description,
               ot.event_edition_id, ot.event_code, ot.event_year, ot.event_name_snapshot,
               DATE_FORMAT(ot.event_starts_on, '%Y-%m-%d') AS event_starts_on,
               DATE_FORMAT(ot.event_ends_on, '%Y-%m-%d') AS event_ends_on,
               e.id AS linked_edition_id, e.name AS linked_name, e.event_code AS linked_code, e.event_year AS linked_year,
               DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS linked_start,
               DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS linked_end
        FROM ticket_access_tokens tat
        JOIN order_tickets ot ON ot.id = tat.issued_ticket_id AND ot.order_id = tat.order_id
        JOIN orders o ON o.id = ot.order_id
        LEFT JOIN tickets t ON t.id = ot.ticket_id AND (
            ot.event_edition_id IS NULL OR t.event_edition_id IS NULL OR t.event_edition_id = ot.event_edition_id
        )
        LEFT JOIN event_editions e ON e.id = COALESCE(ot.event_edition_id, t.event_edition_id)
        LEFT JOIN ticket_inclusions i ON i.ticket_id = t.id
        WHERE tat.token_hash = ? AND (o.status = 'paid' OR o.payment_status = 'paid')
        ORDER BY i.sort_order ASC
    `, [tokenHash])
    if (!rows.length) throw createError({ statusCode: 404, message: 'Ticket not found' })

    const { issued_ticket_id, order_id, created_at, attendee_name, is_used, ticket_name, ticket_description, image,
        package_id, inclusion_title, inclusion_description,
        linked_edition_id, linked_name, linked_code, linked_year, linked_start, linked_end, ...snapshot } = rows[0]!
    const eventDetails = resolvePurchasedTicketEvent(snapshot, linked_edition_id ? {
        event_edition_id: linked_edition_id, event_name_snapshot: linked_name, event_code: linked_code,
        event_year: linked_year, event_starts_on: linked_start, event_ends_on: linked_end,
    } : null)
    return {
        ticket: { issued_ticket_id, attendee_name, ticket_name, ticket_description, image, is_used: Number(is_used), ...eventDetails },
        inclusions: package_id == null ? null : mapPackageInclusions(rows),
        order: { id: order_id, created_at },
    }
})

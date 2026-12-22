import type { RowDataPacket } from 'mysql2'
import { requireActiveTicketEvent } from '../../../shared/activeTicket'
import { mapPackageInclusions, parseTicketDetailId } from '../../../shared/ticketInclusions'

export default defineEventHandler(async (event) => {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    const { id: rawId, edition: rawEdition } = getQuery(event)
    let id: number | undefined
    let edition: number | undefined
    try {
        if (rawId !== undefined) id = parseTicketDetailId(rawId)
        if (rawEdition !== undefined) edition = parseTicketDetailId(rawEdition)
        if (edition !== undefined && id === undefined) throw new Error('Ticket ID required')
    } catch {
        throw createError({ statusCode: 400, message: 'Invalid ticket or edition ID' })
    }

    const [rows] = await db.query<(RowDataPacket & Parameters<typeof mapPackageInclusions>[0][number])[]>(`
        SELECT sale.*, i.title AS inclusion_title, i.description AS inclusion_description
        FROM (
            SELECT t.id, t.name, t.description, t.image, t.stripe_price_id AS priceId, t.price, t.currency, t.stock_quantity,
                   e.id AS event_edition_id, e.name AS event_name, e.event_code, e.event_year,
                   DATE_FORMAT(e.starts_on, '%Y-%m-%d') AS event_starts_on,
                   DATE_FORMAT(e.ends_on, '%Y-%m-%d') AS event_ends_on
            FROM tickets t
            JOIN event_editions e ON e.id = t.event_edition_id
            JOIN event_sales_settings s ON s.id = 1 AND s.event_edition_id = e.id
            WHERE t.is_active = 'active' AND t.deleted_at IS NULL AND t.stripe_missing_at IS NULL
              AND e.status = 'published' AND e.starts_on IS NOT NULL AND e.ends_on IS NOT NULL
              ${id === undefined ? '' : 'AND t.id = ?'}
              ${edition === undefined ? '' : 'AND e.id = ?'}
            ORDER BY t.stock_quantity DESC, t.id DESC LIMIT 1
        ) sale
        LEFT JOIN ticket_inclusions i ON i.ticket_id = sale.id
        ORDER BY i.sort_order ASC
    `, [id, edition].filter(value => value !== undefined))

    if (!rows.length) {
        if (id !== undefined) throw createError({ statusCode: 404, message: 'Ticket is not available' })
        return null
    }
    const { inclusion_title, inclusion_description, ...ticket } = rows[0]
    return {
        ...requireActiveTicketEvent(ticket),
        inclusions: mapPackageInclusions(rows),
    }
})
import type { RowDataPacket } from 'mysql2/promise'
import { writeAdminAudit } from '../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = Number(getRouterParam(event, 'id'))
    const body = await readBody(event)
    if (!Number.isSafeInteger(id) || id < 1 || !body || (body.is_active === undefined && body.stock_quantity === undefined) ||
        (body.is_active !== undefined && !['active', 'suspended'].includes(body.is_active)) ||
        (body.stock_quantity !== undefined && (!Number.isSafeInteger(body.stock_quantity) || body.stock_quantity < 0))) {
        throw createError({ statusCode: 400, message: 'Invalid ticket status or stock' })
    }

    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [tickets] = await connection.query<RowDataPacket[]>(
            'SELECT deleted_at, stripe_missing_at, stock_quantity, is_active FROM tickets WHERE id = ? FOR UPDATE', [id],
        )
        if (!tickets.length) throw createError({ statusCode: 404, message: 'Ticket not found' })
        if (tickets[0].deleted_at || tickets[0].stripe_missing_at) {
            throw createError({ statusCode: 409, message: 'Archived tickets cannot be updated or reopened' })
        }
        if (body.is_active === 'active') {
            const [closed] = await connection.query<RowDataPacket[]>(
                "SELECT id, stock_quantity FROM tickets WHERE id != ? AND is_active = 'active' FOR UPDATE", [id])
            await connection.query("UPDATE tickets SET is_active = 'suspended' WHERE id != ? AND is_active = 'active'", [id])
            for (const ticket of closed) await writeAdminAudit(connection, actor, {
                action: 'ticket_updated', targetId: ticket.id, details: {
                    before: { stock: ticket.stock_quantity, status: 'active' },
                    after: { stock: ticket.stock_quantity, status: 'suspended' },
                },
            })
        }
        const stock = body.stock_quantity ?? tickets[0].stock_quantity
        const status = body.is_active ?? tickets[0].is_active
        await connection.query('UPDATE tickets SET stock_quantity = ?, is_active = ? WHERE id = ?',
            [stock, status, id])
        if (tickets[0].stock_quantity !== stock || tickets[0].is_active !== status) {
            await writeAdminAudit(connection, actor, { action: 'ticket_updated', targetId: id, details: {
                before: { stock: tickets[0].stock_quantity, status: tickets[0].is_active },
                after: { stock, status },
            } })
        }
        await connection.commit()
        return { message: 'Updated successfully and enforced single-active rule' }
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
})
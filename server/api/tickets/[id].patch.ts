import type { RowDataPacket } from 'mysql2/promise'

export default defineEventHandler(async (event) => {
    await requireAccountAdmin(event)
    const id = Number(getRouterParam(event, 'id'))
    const body = await readBody(event)
    if (!Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(body?.stock_quantity) ||
        body.stock_quantity < 0 || !['active', 'suspended'].includes(body.is_active)) {
        throw createError({ statusCode: 400, message: 'Invalid ticket status or stock' })
    }

    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [tickets] = await connection.query<RowDataPacket[]>(
            'SELECT deleted_at, stripe_missing_at FROM tickets WHERE id = ? FOR UPDATE', [id],
        )
        if (!tickets.length) throw createError({ statusCode: 404, message: 'Ticket not found' })
        if (tickets[0].deleted_at || tickets[0].stripe_missing_at) {
            throw createError({ statusCode: 409, message: 'Archived tickets cannot be updated or reopened' })
        }
        if (body.is_active === 'active') {
            await connection.query("UPDATE tickets SET is_active = 'suspended' WHERE id != ? AND is_active = 'active'", [id])
        }
        await connection.query('UPDATE tickets SET stock_quantity = ?, is_active = ? WHERE id = ?',
            [body.stock_quantity, body.is_active, id])
        await connection.commit()
        return { message: 'Updated successfully and enforced single-active rule' }
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
})
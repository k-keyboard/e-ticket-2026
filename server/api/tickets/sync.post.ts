import { useServerStripe } from '#stripe/server'
import { writeAdminAudit } from '../../utils/adminAudit'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const stripe = await useServerStripe(event)

    try {
        // Do not reconcile missing products until every page has been read and validated.
        const catalog = []
        for await (const product of stripe.products.list({ expand: ['data.default_price'], active: true, limit: 100 })) {
            const price = product.default_price
            if (!price || typeof price === 'string' || price.currency !== 'thb' || price.type !== 'one_time' ||
                !Number.isSafeInteger(price.unit_amount) || price.unit_amount! <= 0) {
                throw createError({ statusCode: 409, message: 'Only positive one-time THB ticket prices are supported' })
            }
            if (price.active) catalog.push({ product, price })
        }

        const stripeIds = catalog.map(({ product }) => product.id)
        const connection = await db.getConnection()
        try {
            await connection.beginTransaction()
            for (const { product, price } of catalog) {
                await connection.query(`
                    INSERT INTO tickets (
                        stripe_product_id, stripe_price_id, name, description,
                        image, price, currency, is_active, deleted_at, stripe_missing_at
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'suspended', NULL, NULL)
                    ON DUPLICATE KEY UPDATE
                        is_active = IF(stripe_missing_at IS NOT NULL OR deleted_at IS NOT NULL, 'suspended', is_active),
                        name = VALUES(name), description = VALUES(description), image = VALUES(image),
                        price = VALUES(price), stripe_price_id = VALUES(stripe_price_id),
                        deleted_at = NULL, stripe_missing_at = NULL
                `, [product.id, price.id, product.name, product.description,
                    product.images[0] ?? null, price.unit_amount! / 100, price.currency])
            }

            // Archive rather than remove. An empty successful listing still reconciles all Stripe packages.
            await connection.query(`
                UPDATE tickets
                SET is_active = 'suspended', stripe_missing_at = COALESCE(stripe_missing_at, NOW())
                WHERE stripe_product_id IS NOT NULL AND stripe_product_id <> ''
                ${stripeIds.length ? 'AND stripe_product_id NOT IN (?)' : ''}
            `, stripeIds.length ? [stripeIds] : [])
            await writeAdminAudit(connection, actor, { action: 'ticket_synced', details: { changes: [{ label: 'จำนวนแพ็กเกจใน Stripe', after: stripeIds.length }] } })
            await connection.commit()
        } catch (error) {
            await connection.rollback()
            throw error
        } finally {
            connection.release()
        }

        return { success: true, count: stripeIds.length }
    } catch (error: any) {
        if (error.statusCode === 409) throw error
        throw createError({ statusCode: 500, message: 'Unable to sync the Stripe ticket catalog' })
    }
})
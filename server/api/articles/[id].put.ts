import { saveAdminArticle } from '../../utils/saveAdminArticle'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    const id = Number(getRouterParam(event, 'id'))
    if (!Number.isSafeInteger(id) || id < 1) throw createError({ statusCode: 400, message: 'Invalid article ID' })
    return saveAdminArticle(event, actor, id)
})
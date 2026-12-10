import { saveAdminArticle } from '../../utils/saveAdminArticle'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    return saveAdminArticle(event, actor)
})
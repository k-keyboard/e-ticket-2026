import { listArticles } from '../../../utils/readArticle'

export default defineEventHandler(async event => {
    await requireAccountAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    return listArticles(20, true)
})
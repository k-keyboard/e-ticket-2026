import { articleIdParam, readArticle } from '../../../utils/readArticle'

export default defineEventHandler(async event => {
    await requireAccountAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    return readArticle(articleIdParam(event), true)
})
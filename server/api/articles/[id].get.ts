import { articleIdParam, readArticle } from '../../utils/readArticle'

export default defineEventHandler(event => {
    setResponseHeader(event, 'Cache-Control', 'no-store')
    return readArticle(articleIdParam(event))
})
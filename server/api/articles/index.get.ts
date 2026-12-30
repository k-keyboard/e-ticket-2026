import { listArticles } from '../../utils/readArticle'

export default defineEventHandler(event => {
    const requested = Number(getQuery(event).limit)
    const limit = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 100) : 20
    return listArticles(limit)
})
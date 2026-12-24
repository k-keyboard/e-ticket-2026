import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'

const source = path => stripTypeScriptTypes(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))
    .replace(/^import .*$/gm, '')
const load = (path, dependencies, exports) => new Function(...Object.keys(dependencies),
    exports ? source(path).replace(/^export /gm, '') + `\nreturn ${exports}` : source(path).replace('export default ', 'return '),
)(...Object.values(dependencies))
const createError = options => Object.assign(new Error(options.message), options)

test('unpublished article is excluded from public detail and lists but readable by admin', async () => {
    const article = { id: 12, title: 'Draft article', status: 'draft' }
    const db = { query: async (sql, params) => {
        if (/^SELECT id, image_url/.test(sql)) return [[{ id: 3, url: '/uploads/articles/image.jpg' }]]
        if (params[0] === 12) return [sql.includes("AND status = 'published'") && article.status !== 'published' ? [] : [article]]
        return [sql.includes("WHERE a.status = 'published'") && article.status !== 'published' ? [] : [article]]
    } }
    const defineEventHandler = handler => handler
    const helpers = load('server/utils/readArticle.ts', { db, createError, getRouterParam: () => '12' }, '({ articleIdParam, readArticle, listArticles })')
    const common = { ...helpers, defineEventHandler, setResponseHeader() {}, getQuery: () => ({ status: 'draft' }) }
    const publicDetail = load('server/api/articles/[id].get.ts', common)
    const publicList = load('server/api/articles/index.get.ts', common)
    let authorized = false
    const requireAccountAdmin = async () => { if (!authorized) throw createError({ statusCode: 403 }) }
    const adminDetail = load('server/api/admin/articles/[id].get.ts', { ...common, requireAccountAdmin })
    await assert.rejects(publicDetail({}), error => error.statusCode === 404)
    assert.deepEqual(await publicList({}), [])
    await assert.rejects(adminDetail({}), error => error.statusCode === 403)
    authorized = true
    assert.equal((await adminDetail({})).data.images[0].id, 3)
    article.status = 'published'
    assert.equal((await publicDetail({})).data.id, 12)
    assert.equal((await publicList({}))[0].id, 12)
})
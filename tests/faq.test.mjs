import assert from "node:assert/strict"
import { test } from "node:test"
import { readFileSync } from "node:fs"
import { stripTypeScriptTypes } from "node:module"
import { compileScript, parse } from "@vue/compiler-sfc"
import { createSSRApp, h } from "vue"
import { renderToString } from "vue/server-renderer"
import jwt from "jsonwebtoken"
import { validateFaq, validateFaqId } from "../server/utils/faqValidation.ts"
import { verifyFaqToken } from "../server/utils/faqToken.ts"
import { faqAnswerText, nextFaqOrder } from "../shared/faqAnswer.ts"

const url = path => new URL(`../${path}`, import.meta.url)
const moduleUrl = source => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`
const sharedMarkdown = url("shared/websiteMarkdown.ts").href
const source = path => stripTypeScriptTypes(readFileSync(url(path), "utf8"))
const { plainTextDragonDocument, websiteDragonDocument, websiteDragonValue } = await import(moduleUrl(
 source("app/utils/websiteDragonContent.ts").replace("'#shared/websiteMarkdown'", JSON.stringify(sharedMarkdown)),
))

const valid = { question: "  Question?  ", answer: "  Answer\nSecond line  ", sort_order: 0, is_published: false }
test("FAQ assigns the next order only for new items without a manual order", () => {
 const { sort_order, ...withoutOrder } = valid
 assert.equal(validateFaq(withoutOrder, nextFaqOrder(null)).sort_order, 1)
 assert.equal(validateFaq(withoutOrder, nextFaqOrder(19)).sort_order, 20)
 assert.equal(validateFaq(valid, nextFaqOrder(19)).sort_order, 0)
 assert.throws(() => validateFaq(withoutOrder), e => e.statusCode === 400)
 assert.throws(() => validateFaq(withoutOrder, nextFaqOrder(1000000)), e => e.statusCode === 400)
})
test("FAQ links round-trip through Dragon and previews use the label, not the URL", () => {
 const answer = "Visit [Support](/support) or [Info](https://example.test/info)."
 const doc = websiteDragonDocument(answer, true)
 assert.deepEqual(websiteDragonValue(doc, true, true), { kind: "ok", value: answer })
 assert.equal(validateFaq({ ...valid, answer, answer_format: "markdown" }).answer, answer)
 assert.equal(faqAnswerText(answer, "markdown"), "Visit Support or Info.")
 for (const href of ["javascript:example", "data:text/plain,no", "//example.test"]) {
  assert.throws(() => validateFaq({ ...valid, answer_format: "markdown", answer: `Visit [Info](${href})` }), e => e.statusCode === 400)
 }
})
test("FAQ defaults to text and preserves line breaks and draft state", () => { assert.deepEqual(validateFaq(valid), { question: "Question?", answer: "Answer\nSecond line", answer_format: "text", sort_order: 0, is_published: false }) })
test("legacy text loads literally in Dragon and remains text when saved", () => {
 const answer = "* Literal bullet\n\n**Not bold** & <example>\nLast line"
 const doc = plainTextDragonDocument(answer)
 assert.equal(doc[0].textContent, "* Literal bullet<br><br>**Not bold** &amp; &lt;example&gt;<br>Last line")
 const result = websiteDragonValue(doc, true)
 assert.deepEqual(result, { kind: "plain", value: answer })
 assert.equal(validateFaq({ ...valid, answer: result.value }).answer, answer)
 assert.equal(faqAnswerText(answer, "text"), answer)
})
test("formatted Dragon documents round-trip and use visible text for snippets and search", () => {
 const answer = "**Important:** *Read this*\n* Bring `ID`\n  * Copy accepted"
 const doc = websiteDragonDocument(answer)
 const encoded = websiteDragonValue(doc, true)
 assert.deepEqual(encoded, { kind: "ok", value: answer })
 const stored = validateFaq({ ...valid, answer: encoded.value, answer_format: "markdown" })
 assert.equal(stored.answer_format, "markdown")
 assert.equal(faqAnswerText(stored.answer, stored.answer_format), "Important: Read this\nBring ID\nCopy accepted")
 assert.deepEqual(websiteDragonDocument(stored.answer), doc)
})
test("FAQ rejects empty formatted answers and unsupported editor markup", () => {
 for (const answer of [[], {}, "\u200B", "* \n  * ", "** **", "` `", "* \t"]) {
  assert.throws(() => validateFaq({ ...valid, answer, answer_format: "markdown" }), e => e.statusCode === 400)
 }
 assert.throws(() => validateFaq({ ...valid, answer_format: "html" }), e => e.statusCode === 400)
 assert.deepEqual(websiteDragonValue(plainTextDragonDocument(" \n"), true), { kind: "plain", value: "" })
 const doc = plainTextDragonDocument("text")
 doc[0].textContent = "<b>unsupported</b>"
 assert.deepEqual(websiteDragonValue(doc, true), { kind: "unsupported" })
})

test("the public FAQ page renders rich answers and escapes legacy text and literal tags", async () => {
 const filename = url("app/pages/faq.vue").pathname
 const { descriptor } = parse(readFileSync(filename, "utf8"), { filename })
 const markdownUrl = moduleUrl(source("app/components/WebsiteMarkdown.ts")
  .replace("'vue'", JSON.stringify(import.meta.resolve("vue")))
  .replace("'#shared/websiteMarkdown'", JSON.stringify(sharedMarkdown)))
 const compiled = compileScript(descriptor, { id: "faq", inlineTemplate: true, templateOptions: { ssr: true } }).content
  .replaceAll(/(['"])(vue(?:\/server-renderer)?|@ant-design\/icons-vue)\1/g, (_, quote, name) => JSON.stringify(import.meta.resolve(name)))
  .replace('"../components/WebsiteMarkdown"', JSON.stringify(markdownUrl))
  .replace('"#shared/faqAnswer"', JSON.stringify(url("shared/faqAnswer.ts").href))
 const module = moduleUrl(`import { ref, computed } from ${JSON.stringify(import.meta.resolve("vue"))};
  const useHead = () => {}; const useFetch = () => ({ data: { value: [
   { id: 1, question: "Legacy?", answer: "**Literal**\\n<example>" },
   { id: 2, question: "Formatted?", answer_format: "markdown", answer: "**Important**\\n* Bring ID\\n  * Copy accepted\\n<example>\\n[Support](/support) [Unsafe](javascript:example)" },
  ] } });\n${compiled}`)
 const { default: Page } = await import(module)
 const app = createSSRApp(Page)
 for (const name of ["a-button", "a-spin"]) app.component(name, (_, { slots }) => h("button", slots.default?.()))
 const html = await renderToString(app)
 assert.match(html, /\*\*Literal\*\*\n&lt;example&gt;/)
 assert.match(html, /<strong>Important<\/strong>/)
 assert.match(html, /<ul><li>Bring ID<ul><li>Copy accepted<\/li>/)
 assert.doesNotMatch(html, /<example>/)
 assert.match(html, /<a href="\/support">Support<\/a>/)
 assert.doesNotMatch(html, /href="javascript:/)
})
test("FAQ rejects invalid data and limits", () => {
 for (const body of [null, [], {}, { ...valid, question: " " }, { ...valid, question: "x".repeat(501) }, { ...valid, answer: "" }, { ...valid, answer: "x".repeat(10001) }, { ...valid, sort_order: -1 }, { ...valid, sort_order: 0.5 }, { ...valid, sort_order: "0" }, { ...valid, is_published: 1 }]) assert.throws(() => validateFaq(body), e => e.statusCode === 400)
})
test("FAQ accepts only valid positive integer IDs", () => { assert.equal(validateFaqId("12"), 12); for (const id of [undefined, "0", "-1", "1 OR 1=1", "1.5", "4294967296"]) assert.throws(() => validateFaqId(id), e => e.statusCode === 400) })
test("FAQ token verification rejects missing, invalid, expired and incorrectly signed tokens", () => {
 const secret = "faq-unit-test-only"
 const token = jwt.sign({ id: 12 }, secret, { expiresIn: "1h" })
 assert.equal(verifyFaqToken("Bearer " + token, secret), 12)
 assert.throws(() => verifyFaqToken(undefined, undefined), e => e.statusCode === 503)
 for (const auth of [undefined, "Bearer invalid", "Bearer " + jwt.sign({ id: 12 }, "wrong", { expiresIn: "1h" }), "Bearer " + jwt.sign({ id: 12 }, secret, { expiresIn: -1 }), "Bearer " + jwt.sign({ id: 12 }, secret), "Bearer " + jwt.sign({ id: "12" }, secret, { expiresIn: "1h" })]) assert.throws(() => verifyFaqToken(auth, secret), e => e.statusCode === 401)
})

import assert from "node:assert/strict"
import { test } from "node:test"
import jwt from "jsonwebtoken"
import { validateFaq, validateFaqId } from "../server/utils/faqValidation.ts"
import { verifyFaqToken } from "../server/utils/faqToken.ts"
const valid = { question: "  Question?  ", answer: "  Answer\nSecond line  ", sort_order: 0, is_published: false }
test("FAQ trims text and preserves line breaks and draft state", () => { assert.deepEqual(validateFaq(valid), { question: "Question?", answer: "Answer\nSecond line", sort_order: 0, is_published: false }) })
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

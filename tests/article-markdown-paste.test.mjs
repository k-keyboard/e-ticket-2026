import assert from 'node:assert/strict'
import { test } from 'node:test'
import { articleMarkdownPaste } from '../app/utils/articleDragonContent.ts'

test('pasted article Markdown produces native Dragon headings, paragraphs, lists and links', () => {
    const source = '## What Is Included?\r\n\r\nStandard **tickets** are *available*.\r\n* **First:** Visit [Support](/support).\r\n  * Bring your `E-Ticket`.\r\n\r\n3. First step\r\n4. Next step'
    const result = articleMarkdownPaste(source)
    assert.equal(result.inline, false)
    const [heading, paragraph, unordered, ordered] = result.blocks
    assert.equal(heading.type, 'heading')
    assert.equal(heading.level, 2)
    assert.equal(heading.textContent, 'What Is Included?')
    assert.equal(paragraph.textContent, 'Standard <span class="de-bold">tickets</span> are <span class="de-italic">available</span>.')
    assert.equal(unordered.element, 'ul')
    assert.deepEqual(unordered.child.map(item => item.depth), [0, 1])
    assert.equal(unordered.child[0].textContent, '<span class="de-bold">First:</span> Visit <a class="de-link" href="/support">Support</a>.')
    assert.match(unordered.child[1].textContent, /<span class="de-code">E-Ticket<\/span>/)
    assert.equal(ordered.element, 'ol')
    assert.equal(ordered.start, 3)
    assert.equal(ordered.child.length, 2)
})

test('ordinary text stays on the plain paste path and inline Markdown does not create a block', () => {
    assert.equal(articleMarkdownPaste('First line\n\nSecond line'), null)
    assert.equal(articleMarkdownPaste('<b>literal HTML</b>'), null)
    assert.equal(articleMarkdownPaste('[Unsupported destination](//outside.test)'), null)
    const result = articleMarkdownPaste('Visit **us**')
    assert.equal(result.inline, true)
    assert.equal(result.blocks[0].textContent, 'Visit <span class="de-bold">us</span>')
})

test('rich paste keeps HTML literal and escapes link attributes and code', () => {
    const result = articleMarkdownPaste('## <b>Heading</b>\n[Guide](https://help.test/?a=1&b=2) [Unsafe](data:text/plain,hello)\n\n```html\n<b>example</b>\n```')
    assert.equal(result.blocks[0].textContent, '&lt;b&gt;Heading&lt;/b&gt;')
    assert.equal(result.blocks[1].textContent, '<a class="de-link" href="https://help.test/?a=1&amp;b=2">Guide</a> [Unsafe](data:text/plain,hello)')
    assert.equal(result.blocks[2].textContent, '&lt;b&gt;example&lt;/b&gt;')
})
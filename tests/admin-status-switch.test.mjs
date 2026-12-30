import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compileScript, parse } from '@vue/compiler-sfc'
import { stripTypeScriptTypes } from 'node:module'
import { createRenderer, defineComponent, h, nextTick, ref } from 'vue'

const filename = new URL('../app/components/AdminStatusSwitch.vue', import.meta.url).pathname
const { descriptor } = parse(readFileSync(filename, 'utf8'), { filename })
const compiled = stripTypeScriptTypes(compileScript(descriptor, { id: 'switch-test', inlineTemplate: true }).content)
    .replaceAll(/(['"])vue\1/g, JSON.stringify(import.meta.resolve('vue')))
    .replace("import { message } from 'ant-design-vue'", 'const message = { success() {}, error() {} }')
const source = `import { ref, computed } from ${JSON.stringify(import.meta.resolve('vue'))};\n${compiled}`
const { default: Switch } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

const node = (tag) => ({ tag, children: [], parent: null, props: {} })
const renderer = createRenderer({
    createElement: node, createText: () => node('text'), createComment: () => node('comment'),
    insert(child, parent, anchor) {
        child.parent = parent
        const index = anchor ? parent.children.indexOf(anchor) : -1
        if (index >= 0) parent.children.splice(index, 0, child)
        else parent.children.push(child)
    },
    remove(child) { if (child.parent) child.parent.children = child.parent.children.filter(item => item !== child) },
    setText() {}, setElementText() {}, parentNode: node => node.parent,
    nextSibling: node => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
    patchProp(node, key, _, value) { node.props[key] = value },
})

test('switch preserves its original state on cancel and failure; only confirmation writes', async () => {
    const checked = ref(false)
    let finish
    let writes = 0
    const save = async (value) => {
        writes++
        await new Promise((resolve, reject) => { finish = { resolve, reject } })
        checked.value = value
    }
    const app = renderer.createApp({ setup: () => () => h(Switch, { checked: checked.value, name: 'Example', save }) })
    for (const name of ['switch', 'modal']) app.component(`a-${name}`, defineComponent({
        setup(_, { attrs }) { return () => h(`test-${name}`, { ...attrs }) },
    }))
    const root = node('root')
    app.mount(root)
    const [control, dialog] = root.children[0].children
    control.props.onChange(true)
    await nextTick()
    assert.equal(dialog.props.open, true)
    assert.equal(control.props.checked, false)
    assert.equal(writes, 0)
    dialog.props.onCancel()
    await nextTick()
    assert.equal(dialog.props.open, false)
    assert.equal(writes, 0)

    control.props.onChange(true)
    await nextTick()
    const failed = dialog.props.onOk()
    await dialog.props.onOk()
    assert.equal(writes, 1)
    finish.reject(new Error('save failed'))
    await failed
    await nextTick()
    assert.equal(dialog.props.open, true)
    assert.equal(control.props.checked, false)
    const success = dialog.props.onOk()
    finish.resolve()
    await success
    await nextTick()
    assert.equal(writes, 2)
    assert.equal(dialog.props.open, false)
    assert.equal(control.props.checked, true)
    app.unmount()
})
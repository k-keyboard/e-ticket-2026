// server/api/users/index.ts
import bcrypt from 'bcryptjs'
import { writeAdminAudit } from '../../utils/adminAudit'
import { normalizeAccountEmail, validateAccountPassword, accountRoles } from '../../../shared/accountPolicy'

export default defineEventHandler(async (event) => {
    const actor = await requireAccountAdmin(event)
    setResponseHeader(event, 'Cache-Control', 'no-store')
    const method = event.method

    if (method === 'GET') {
        // ใช้ชื่อคอลัมน์ตามจริง: status, role, created_at
        const [rows] = await db.query('SELECT id, email, role, status, created_at FROM users ORDER BY created_at DESC')
        return rows
    }

    if (method === 'POST') {
        const body = await readBody(event)
        let email, password
        try { email = normalizeAccountEmail(body.email); password = validateAccountPassword(body.password) }
        catch (error: any) { throw createError({ statusCode: 400, message: error.message }) }
        const role = body.role
        if (!accountRoles.includes(role)) throw createError({ statusCode: 400, message: 'บทบาทไม่ถูกต้อง' })
        const hashedPassword = await bcrypt.hash(password, 12)
        return manageAccount(event, actor.id, async (connection, _target, currentActor) => {
          if (currentActor.role !== 'owner' && role === 'owner') throw createError({ statusCode: 403, message: 'เฉพาะ Owner เท่านั้นที่สร้าง Owner ได้' })
          try {
            // ใช้คอลัมน์ password_hash และ status
            const [result]: any = await connection.query(
                'INSERT INTO users (email, password_hash, role, status) VALUES (?, ?, ?, ?)',
                [email, hashedPassword, role || 'traveler', 'active']
            )
            await writeAdminAudit(connection, currentActor, { action: 'user_created', targetId: result.insertId, details: { changes: [{ label: 'บทบาท', after: role }] } })
            return { id: result.insertId, message: 'User created' }
        } catch (error: any) {
            if (error.code === 'ER_DUP_ENTRY') throw createError({ statusCode: 409, message: 'Email already exists' })
            throw error
          }
        })
    }
    throw createError({ statusCode: 405 })
})
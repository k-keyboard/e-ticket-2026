export const accountRoles = ['owner', 'staff', 'traveler'] as const
export const normalizeAccountEmail = (value: unknown) => {
    if (typeof value !== 'string') throw new Error('กรุณาระบุอีเมล')
    const email = value.trim().toLowerCase()
    if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('อีเมลไม่ถูกต้อง')
    return email
}
export const validateAccountPassword = (value: unknown) => {
    if (typeof value !== 'string' || value.length < 12 || new TextEncoder().encode(value).length > 72) {
        throw new Error('รหัสผ่านต้องมีอย่างน้อย 12 ตัวอักษร และไม่เกิน 72 ไบต์')
    }
    return value
}
export const canManageAccount = (actor: { id: number, role: string }, target: { id: number, role: string }, nextRole = target.role) => {
    if (!accountRoles.includes(nextRole as typeof accountRoles[number])) return false
    if (actor.role === 'owner') return true
    return actor.role === 'staff' && target.role !== 'owner' && nextRole !== 'owner' &&
        (actor.id !== target.id || nextRole === target.role)
}
export const canRemoveOwner = (target: { role: string, status: string }, nextRole: string, nextStatus: string, activeOwners: number) =>
    !(target.role === 'owner' && target.status === 'active' && (nextRole !== 'owner' || nextStatus !== 'active') && activeOwners <= 1)
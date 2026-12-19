// Navigation visibility only. Admin routes/APIs retain their own authorization.
export const canShowAdminShortcut = (loggedIn: boolean, role: unknown) => {
    return loggedIn && (role === 'owner' || role === 'staff')
}
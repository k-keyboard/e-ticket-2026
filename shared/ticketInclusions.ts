export type TicketInclusion = { title: string, description: string }

export const mapPackageInclusions = (rows: { inclusion_title: string | null, inclusion_description: string }[]): TicketInclusion[] =>
    rows.flatMap(row => row.inclusion_title == null ? [] : [{ title: row.inclusion_title, description: row.inclusion_description }])

export const maxTicketInclusions = 20
export const maxInclusionTitle = 160
export const maxInclusionDescription = 1000

export const parseTicketDetailId = (value: unknown): number => {
    if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
        throw new Error('Invalid ticket ID')
    }
    return Number(value)
}

export const validateTicketInclusions = (value: unknown): TicketInclusion[] => {
    if (!Array.isArray(value) || value.length > maxTicketInclusions) throw new Error('Invalid number of inclusions')
    return value.map((item, index) => {
        if (!item || typeof item.title !== 'string' || typeof item.description !== 'string' ||
            !item.title.trim() || item.title.length > maxInclusionTitle || item.description.length > maxInclusionDescription) {
            throw new Error(`Invalid inclusion at position ${index + 1}`)
        }
        return { title: item.title.trim(), description: item.description.trim() }
    })
}

export const readTicketInclusionsSnapshot = (value: unknown): TicketInclusion[] =>
    validateTicketInclusions(typeof value === 'string' ? JSON.parse(value) : value)
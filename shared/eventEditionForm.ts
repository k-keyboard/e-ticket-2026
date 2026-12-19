export const defaultEventName = (year: number) => `Yi Peng Festival ${year}`

// A convenience for NEW forms only, never a rule for choosing the event on sale.
export const newEventEditionForm = (now = new Date()) => {
    const year = Number(new Intl.DateTimeFormat('en-US', {
        year: 'numeric', timeZone: 'Asia/Bangkok',
    }).format(now)) + 1
    return { name: defaultEventName(year), event_code: 'yi_peng_chiang_mai', event_year: year,
        starts_on: null, ends_on: null, status: 'draft' }
}

export const suggestedEventName = (name: string, year: unknown, automatic: boolean) => {
    return automatic && typeof year === 'number' && Number.isInteger(year) && year >= 1900 && year <= 9999
        ? defaultEventName(year) : name
}
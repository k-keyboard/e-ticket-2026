export interface DownloadXlsxOptions {
    token?: string | null
    query?: Record<string, string | number | undefined | null>
    fallbackFilename: string
}

export interface DownloadXlsxResult {
    filename: string
    truncated: boolean
}

const parseFilenameFromDisposition = (header: string | null, fallback: string) => {
    if (!header) return fallback
    const match = header.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)"?/i)
    if (!match?.[1]) return fallback
    try {
        return decodeURIComponent(match[1].trim())
    } catch {
        return match[1].trim()
    }
}

export async function downloadXlsx(url: string, options: DownloadXlsxOptions): Promise<DownloadXlsxResult> {
    const params = new URLSearchParams()
    if (options.query) {
        for (const [key, value] of Object.entries(options.query)) {
            if (value !== undefined && value !== null && String(value).trim() !== '') {
                params.set(key, String(value).trim())
            }
        }
    }

    const requestUrl = params.toString() ? `${url}?${params.toString()}` : url
    const headers: Record<string, string> = {}
    if (options.token) {
        headers.Authorization = `Bearer ${options.token}`
    }

    const response = await fetch(requestUrl, {
        method: 'GET',
        headers,
    })

    if (!response.ok) {
        let message = 'ไม่สามารถส่งออกไฟล์ได้'
        try {
            const data = await response.json()
            if (data?.message || data?.statusMessage) {
                message = data.message || data.statusMessage
            }
        } catch {
            // ignore non-JSON error body
        }
        const err = new Error(message) as Error & { statusCode?: number }
        err.statusCode = response.status
        throw err
    }

    const blob = await response.blob()
    const filename = parseFilenameFromDisposition(
        response.headers.get('content-disposition'),
        options.fallbackFilename,
    )
    const truncated = response.headers.get('x-export-truncated') === 'true'

    const objectUrl = URL.createObjectURL(blob)
    try {
        const link = document.createElement('a')
        link.href = objectUrl
        link.download = filename
        document.body.appendChild(link)
        link.click()
        link.remove()
    } finally {
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    }

    return { filename, truncated }
}

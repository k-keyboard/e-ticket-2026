// composables/useApi.ts
import type { FetchResponse } from 'ofetch'

export const useApi = () => {
  const config = useRuntimeConfig()
  const auth = useAuthStore()
  
  return {
      fetch: (url: string, options: any = {}) => {
          return $fetch(url, {
              baseURL: config.public.apiBase || '',
              ...options,
              headers: {
                  ...options.headers,
                  Authorization: auth.token ? `Bearer ${auth.token}` : '',
              },
              async onResponseError({ response }: { response: FetchResponse<any> }) {
                  if (response.status === 401) {
                      console.error('Session expired')
                  }
              }
          })
      }
  }
}
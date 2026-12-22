// Public auth requests must keep their own error handling (for example, wrong credentials).
export const useApi = () => {
  const config = useRuntimeConfig()
  
  return {
      fetch: (url: string, options: any = {}) => {
          return $fetch(url, {
              baseURL: config.public.apiBase || '',
              ...options,
          })
      }
  }
}
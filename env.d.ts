declare module '*.css' {
  const css: string
  export default css
}
declare module 'inspector-transport' {
  export function createHttp(url: string, options: { fetch: typeof fetch }, environment: null): import('@vercel/board').Backend
}
declare module '*.woff2' {
  const binary: Uint8Array<ArrayBuffer>
  export default binary
}

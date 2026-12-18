/** Адрес MCP-сервера того же сайта, откуда открыта страница. */
export function mcpUrl(origin: string = window.location.origin): string {
  return `${origin}/mcp`;
}

/** EdgeOne 优先提供实际存在的静态文件；未命中的脚本和样式返回不可缓存的 404。 */
export function onRequest() {
  return new Response(null, {
    status: 404,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

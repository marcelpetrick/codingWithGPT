import env from '#start/env'

const origin = `http://${env.get('HOST')}:${env.get('PORT')}`

export async function readDiscoveryPage(path: string) {
  const response = await fetch(origin + path, {
    headers: { 'cf-ipcountry': 'BR' },
    redirect: 'error',
  })
  if (!response.ok) throw new Error(`${path} returned ${response.status}`)
  const html = await response.text()
  const main = html.match(/<main[^>]*>(.*?)<\/main>/s)![1]
  const app = JSON.parse(html.match(/id="fanzines-jsonld"[^>]*>(.*?)<\/script>/s)![1])
  const graph = JSON.parse(html.match(/id="fanzines-graph-jsonld"[^>]*>(.*?)<\/script>/s)![1])
  const node = (type: string) =>
    graph['@graph'].find((item: { '@type': string }) => item['@type'] === type)
  return { html, main, app, node }
}

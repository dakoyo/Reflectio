import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const files = readdirSync('build', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && f.name !== 'sw.js')
  .map((f) => f.parentPath + '/' + f.name)
  .sort()
const hash = createHash('sha256')
for (const path of files) {
  hash.update(path)
  hash.update(readFileSync(path))
}
const cache = 'reflectio-shell-' + hash.digest('hex').slice(0, 16)
const paths = files.map((p) =>
  p.slice('build/'.length).replaceAll('\\', '/'),
)
writeFileSync(
  'build/sw.js',
  `const cacheName=${JSON.stringify(cache)},base=new URL('./',self.location.href),urls=${JSON.stringify(paths)}.map(p=>new URL(p,base).href),indexUrl=new URL('index.html',base).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(urls.map(u=>new Request(u,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('reflectio-shell-')&&key!==cacheName)await caches.delete(key);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;const target=e.request.mode==='navigate'?indexUrl:u.origin+u.pathname;if(urls.includes(target))e.respondWith(caches.open(cacheName).then(async c=>await c.match(target)||Response.error()))});`,
)
console.log(paths.length, 'offline resources', cache)

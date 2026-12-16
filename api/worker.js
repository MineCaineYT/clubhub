const origin = 'https://minecaineyt.github.io'
const headers = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Cache-Control': 'no-store'
}
const reply = (data, status = 200) => Response.json(data, {status, headers})

function valid(data) {
  return data && ['contacts','accounts','queue','students'].every(k => Array.isArray(data[k]))
    && data.students.length === 3
    && data.students.every((s,i) => s?.id === 'abc'[i] && Array.isArray(s.clubs)
      && s.clubs.every(c => typeof c === 'string'))
    && data.schedule && typeof data.schedule === 'object' && !Array.isArray(data.schedule)
    && Object.values(data.schedule).every(s => s && Number.isInteger(s.days)
      && Number.isInteger(s.capacity) && s.capacity >= 0 &&
      [s.start,s.end].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) && s.start < s.end)
}

// Only the fixed fictional students' club selections are public.
function catalog(data) {
  return {
    clubs: data.students.map(s => s.clubs),
    schedule: Object.fromEntries(Object.entries(data.schedule).map(
      ([id,{days,capacity,start,end}]) => [id,{days,capacity,start,end}]))
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (request.method === 'OPTIONS') return new Response(null, {headers})
    const guest = path === '/catalog' && request.method === 'GET'
    if (!guest) {
      if (path !== '/state') return reply(null,404)
      if (!env.ADMIN_KEY || request.headers.get('Authorization') !== 'Bearer '+env.ADMIN_KEY)
        return reply(null,401)
    }
    if (request.method === 'GET') {
      const row = await env.DB.prepare('SELECT revision,data FROM demo WHERE id=1').first()
      if (!row) return reply({revision:0,data:null})
      const data = JSON.parse(row.data)
      return reply({revision:row.revision,data:guest ? catalog(data) : data})
    }
    if (request.method !== 'PUT') return reply(null,405)
    if (Number(request.headers.get('content-length')) > 250000) return reply(null,413)
    const body = await request.json().catch(() => null)
    if (!Number.isSafeInteger(body?.revision) || !valid(body.data)) return reply(null,400)
    const json = JSON.stringify(body.data)
    if (json.length > 250000) return reply(null,413)
    const query = body.revision === 0
      ? env.DB.prepare('INSERT OR IGNORE INTO demo(id,data) VALUES(1,?)').bind(json)
      : env.DB.prepare('UPDATE demo SET data=?,revision=revision+1 WHERE id=1 AND revision=?').bind(json,body.revision)
    const result = await query.run()
    return result.meta.changes ? reply({revision:body.revision+1}) : reply(null,409)
  }
}

// Public browser key. The database checks the additional administrator key on every private RPC.
const clubDB = (() => {
  const api = 'https://xnuoowlmsqsqhamgsvul.supabase.co/rest/v1/rpc/clubhub_'
  const apikey = 'sb_publishable_V4bUXmFZjn7EZIdmZNI73A_Ph2kgLnV'
  let key = '', revision = 0, initial, pending = false
  let status = 'loading'

  async function rpc(name, params = {}) {
    const res = await fetch(api + name, {
      method: 'POST', headers: {apikey, 'Content-Type':'application/json'},
      body: JSON.stringify(params), cache: 'no-store', signal: AbortSignal.timeout(10000)
    })
    if (!res.ok) throw Error(String(res.status))
    return res.json()
  }

  function askKey() {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog')
      dialog.style.cssText = 'margin:auto;padding:24px;border:0;border-radius:16px;max-width:min(92vw,390px);background:white;color:#171a27'
      dialog.innerHTML = `<form method="dialog" style="display:grid;gap:16px">
        <strong>ClubHub · Supabase</strong>
        <label>Ключ администратора / Администратордун ачкычы
        <input style="display:block;border:1px solid #999;border-radius:8px;padding:10px;width:100%;margin-top:8px" type="password" required autocomplete="off" autofocus></label>
        <button value="ok" style="background:#3444cc;color:white;padding:10px;border-radius:8px">Войти / Кирүү</button>
        <button formnovalidate value="cancel">Отмена / Жокко чыгаруу</button>
      </form>`
      document.body.append(dialog)
      dialog.onclose = () => {
        resolve(dialog.returnValue === 'ok' ? dialog.querySelector('input').value.trim() : '')
        dialog.remove()
      }
      dialog.showModal()
    })
  }
  return {
    enabled: true,
    get online() { return status === 'online' },
    async start() {
      try {
        initial = (await rpc('catalog')).data
        if (!Array.isArray(initial?.clubs) || initial.clubs.length !== 3 || !initial.schedule) throw Error()
        status = 'online'
      } catch {
        initial = null
        status = 'offline'
      }
    },
    catalog(seed) {
      if (initial) {
        seed.schedule = initial.schedule
        seed.students.forEach((s,i) => s.clubs = initial.clubs[i])
      }
      return seed
    },
    async login() {
      const token = await askKey()
      if (!token) return null
      const row = await rpc('admin', {access_key:token})
      key = token
      revision = row.revision
      status = 'online'
      return row.data
    },
    logout() { key = '' },
    async save(data) {
      if (!key || pending) throw Error('busy')
      pending = true
      try {
        const row = await rpc('admin', {access_key:key, expected:revision, payload:data})
        revision = row.revision
      } catch (err) {
        alert(err.message === '409' ? 'Данные изменились в другой вкладке. Обновите страницу.' :
          'Не удалось подтвердить сохранение в Supabase. Обновите страницу.')
        throw err
      } finally { pending = false }
    }
  }
})()

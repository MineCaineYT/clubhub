// Loaded before demo.js on GitHub Pages. Empty until the Worker is deployed.
const clubDB = (() => {
  const url = ''
  let key = '', revision = 0, initial, pending = false
  async function read(token) {
    const res = await fetch(url + (token ? '/state' : '/catalog'), {
      headers: token ? {Authorization:'Bearer '+token} : {},
      cache:'no-store', signal:AbortSignal.timeout(10000)
    })
    if (!res.ok) throw Error('D1')
    return res.json()
  }
  function askKey() {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog')
      dialog.innerHTML = '<form method="dialog"><label>Cloudflare D1 · Ключ администратора <input type="password" required autocomplete="off"></label> <button>OK</button></form>'
      document.body.append(dialog)
      dialog.onclose = () => {
        resolve(dialog.returnValue === 'ok' ? dialog.querySelector('input').value.trim() : '')
        dialog.remove()
      }
      dialog.querySelector('button').value = 'ok'
      dialog.showModal()
    })
  }
  return {
    enabled: Boolean(url),
    async start() {
      if (url) initial = (await read()).data
    },
    catalog(seed) {
      if (initial) {
        seed.schedule = initial.schedule
        seed.students.forEach((s,i) => s.clubs = initial.clubs[i])
      }
      return seed
    },
    async login(seed) {
      const token = await askKey()
      if (!token) throw Error('D1')
      const row = await read(token)
      key = token
      revision = row.revision
      return row.data || seed
    },
    logout() { key = '' },
    async save(data) {
      if (!key || pending) throw Error('busy')
      pending = true
      try {
        const res = await fetch(url+'/state', {
          method:'PUT', signal:AbortSignal.timeout(12000),
          headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
          body:JSON.stringify({revision,data})
        })
        if (!res.ok) throw Error(String(res.status))
        revision = (await res.json()).revision
      } catch (err) {
        alert(err.message === '409' ? 'Данные изменились в другой вкладке. Обновите страницу.' :
          'Не удалось подтвердить сохранение в D1. Обновите страницу.')
        throw err
      } finally { pending = false }
    }
  }
})()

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
    if (!res.ok) {
      if (name === 'submit' && res.status === 409) {
        const body = await res.json().catch(() => null)
        if (body?.message === 'group_grade_mismatch') return {error:body.message}
        if (body?.message === 'duplicate_application') return {error:'duplicate'}
        if (body?.message === 'schedule_conflict') {
          let conflict = {}
          try { conflict = JSON.parse(body.details) } catch {}
          return {error:'schedule_conflict',conflict}
        }
      }
      if(['course','subject','teaching'].includes(name) && [400,409].includes(res.status)){
        const body=await res.json().catch(()=>null)
        if(['teacher_conflict','invalid_teacher','room_conflict'].includes(body?.message))throw Error(body.message)
      }
      const error = Error(String(res.status))
      if (name === 'teacher_contact') {
        const body = await res.json().catch(() => null)
        if (/^(PGRST[0-9]{3}|[0-9A-Z]{5})$/.test(body?.code || '')) error.code = body.code
      }
      throw error
    }
    const result = await res.json()
    // Legacy records can still appear until the database migration is applied.
    if (name === 'roster') result.forEach(normalizeGrade)
    if (name === 'admin' && result?.data) {
      result.data.students?.forEach(normalizeGrade)
      result.data.queue?.forEach(normalizeGrade)
    }
    return result
  }

  function normalizeGrade(row) {
    const alphabet = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШ'
    const match = /^(10|11|[7-9])([А-ЯЁ])$/.exec(row.grade?.toUpperCase().replace(/ /g,''))
    if (!match) return
    const index = alphabet.indexOf(match[2])
    if (index >= 0) row.grade = match[1] + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[index]
  }

  // The catalog exposes schedule, but never the admin's contacts array.
  // Copy only validated teacher numbers for active courses.
  function publicSchedule({schedule, courses, contacts}) {
    const active = new Set(courses.filter(c => !c.archived && c.id !== 'admin').map(c => c.id))
    return Object.fromEntries(Object.entries(schedule).map(([id, slot]) => {
      const {teacherContact, ...details} = slot
      if (active.has(id)) {
        const entry = contacts.find(c => c.id === id)
        details.teacherContact = {}
        for (const field of ['phone', 'whatsapp']) {
          const value = entry?.[field]
          if (typeof value === 'string' && /^\+[1-9]\d{6,14}$/.test(value))
            details.teacherContact[field] = value
        }
      }
      return [id, details]
    }))
  }

  // Match the identity and half-open time intervals used by clubhub_submit/check_places.
  function pupilKey({name,surname,grade}) {
    const clean = value => value.trim().replace(/ +/g,' ').toLowerCase()
    return [...[clean(name),clean(surname)].sort(),clean(grade).replace(/ /g,'')].join('|')
  }
  function overlaps(a,b) {
    return a.id!==b.id && (a.days & b.days)!==0 && a.start<b.end && b.start<a.end
  }

  const slot = 'clubhub-demo.session.v1'
  let timer
  function stored() {
    try { return sessionStorage.getItem(slot) || localStorage.getItem(slot) || '' }
    catch { return '' }
  }
  function forget(token) {
    for (const area of ['localStorage','sessionStorage']) {
      try { if (window[area].getItem(slot) === token) window[area].removeItem(slot) } catch {}
    }
  }
  async function proof(password) {
    const utf = s => new TextEncoder().encode(s)
    const material = await crypto.subtle.importKey('raw',utf(password),'PBKDF2',false,['deriveBits'])
    const bits = await crypto.subtle.deriveBits({
      name:'PBKDF2', hash:'SHA-256', iterations:600000,
      salt:utf('clubhub-demo:xnuoowlmsqsqhamgsvul:v1')
    }, material, 256)
    return Array.from(new Uint8Array(bits),x=>x.toString(16).padStart(2,'0')).join('')
  }
  globalThis.clubDBChange = async (old, next) => {
    await rpc('password',{proof:await proof(old),replacement:await proof(next)})
  }
  window.addEventListener('storage',e=>{
    if (e.key===slot && key && e.oldValue===key) location.reload()
  })
  window.addEventListener('pageshow',e=>{ if (e.persisted && key) location.reload() })
  return {
    enabled: true,
    normalizeClass(value) {
      const row={grade:value.toUpperCase().replace(/^(10|11|[7-9])\s+([А-ЯЁA-Z])$/, '$1$2')}
      normalizeGrade(row)
      return row.grade
    },
    schoolHours({days,start,end}) {
      return Number.isInteger(days) && days>=1 && days<=63 &&
        [start,end].every(time=>/^(1[5-7]:[0-5][0-9]|18:00)$/.test(time)) &&
        start>=((days&1)?'16:10':'15:20') && start<end
    },
    get online() { return status === 'online' },
    async start() {
      try {
        initial = (await rpc('catalog')).data
        if (!initial?.counts || !initial.schedule) throw Error()
        for(const item of initial.categories||[])clubCategories.register(item)
        status = 'online'
      } catch {
        initial = null
        status = 'offline'
      }
    },
    catalog() {
      return {courses:initial?.courses||[],counts:initial?.counts || {},schedule:initial?.schedule || {},queue:[],students:[],contacts:[],accounts:[]}
    },
    cover(image_id) {return rpc('cover',{image_id})},
    async clearHistory(){
      if(!key)throw Error('unauthorized')
      const result=await rpc('clear_history',{access_key:key})
      if(!result?.ok)throw Error('unknown')
    },
    async addCategory(label_ru,label_ky){
      if(!key)throw Error('unauthorized')
      return clubCategories.register(await rpc('add_category',{access_key:key,label_ru,label_ky}))
    },
    sameTeacher(a,b){return school.sameTeacher(a,b)},
    teacherWarning(ui,operation,course,fields){
      if(!['create','update','restore','subject'].includes(operation))return ''
      const {state,lang,t}=ui
      const proposed=fields||course
      const teacher=proposed.teacher.normalize('NFC').trim().replace(/\s+/g,' ')
      if(!/^[А-Яа-яЁёҮүҢңӨө]+(?:[ ’'-][А-Яа-яЁёҮүҢңӨө]+)*$/.test(teacher))
        return t("Введите имя преподавателя кириллицей, без цифр и латиницы.","Мугалимдин аты-жөнүн кириллица менен жазыңыз.")
      if(fields)fields.teacher=teacher
      if(operation==='update'&&course.archived)return ''
      const conflict=school.teacherConflict(state.clubs,operation,course,fields)
      if(!conflict)return ''
      const {a,b,start,end}=conflict
      return t('Конфликт преподавателя','Мугалимдин убактысы дал келет')+' · '+teacher+
        ' · '+start+'–'+end+' · «'+a.title[lang]+'» / «'+b.title[lang]+'»'
    },
    async course(operation,course_id,fields,image_data) {
      if(!key||pending)throw Error('network')
      pending=true
      try {
        const result=['archive_subject','delete_subject'].includes(operation)
          ? await rpc(operation,{course_id,expected:revision,access_key:key})
          : await rpc(fields?.teacherMode?'teaching':fields?.terms?'subject':'course',{operation,course_id,fields,image_data,expected:revision,access_key:key})
        if(result.error)throw Error(result.error)
        revision=result.revision
        if(initial)initial={...initial,courses:result.courses,schedule:result.schedule}
        return result
      }catch(e){
        if(e.message==='409')throw Error('conflict')
        throw e
      }finally{pending=false}
    },
    async teacherContact(target) {
      const published = initial?.schedule?.[target]?.teacherContact
      if (published) return published
      // Older catalogs may still use the dedicated RPC.
      try { return await rpc('teacher_contact',{target}) }
      catch (error) {
        if (error.code !== 'PGRST202') throw error
        const fresh = (await rpc('catalog')).data
        return fresh.schedule[target]?.teacherContact ?? {error:'PGRST202'}
      }
    },
    async syncContacts(data) {
      const schedule = publicSchedule(data)
      if (Object.keys(schedule).some(id =>
        JSON.stringify(schedule[id].teacherContact) !== JSON.stringify(data.schedule[id].teacherContact)
      )) await this.save(data)
    },
    async enrollmentConflict(target,fields) {
      if (!initial) return null
      const pupil=pupilKey({name:fields.given_name,surname:fields.family_name,grade:fields.school_class})
      const courses=initial.courses.filter(c=>!c.archived).map(c=>({...c,...initial.schedule[c.id]}))
      const selected=courses.find(c=>c.id===target)
      if (!selected) return null
      const candidates=[selected,...courses.filter(c=>overlaps(selected,c))]
      // Public rosters are a preview only. Approval always checks all records in SQL.
      const matches=await Promise.allSettled(candidates.map(async c=>{
        const roster=await this.roster(c.id)
        return roster.some(row=>pupilKey(row)===pupil) ? {...c,days:c.days & selected.days} : null
      }))
      return matches.find(m=>m.status==='fulfilled' && m.value)?.value || null
    },
    reviewConflict(request,club,ui) {
      if (request.kind!=='join') return null
      const key=pupilKey(request)
      const approved=ui.students.filter(s=>pupilKey(s)===key).flatMap(s=>s.clubs)
      const pending=ui.state.queue.filter(q=>q.kind==='join' && q.id!==request.id && pupilKey(q)===key).map(q=>q.club)
      if(approved.includes(club.id)||pending.includes(club.id)){
        return {blocked:approved.includes(club.id),days:club.days,message:ui.t("Повторная заявка на этот кружок","Бул ийримге кайталанган өтүнмө")}
      }
      const others=ui.state.clubs.filter(c=>!c.archived && overlaps(club,c))
      const booked=others.find(c=>approved.includes(c.id))
      const other=booked || others.find(c=>pending.includes(c.id))
      if (!other) return null
      const title=other.title[ui.lang] || other.title.ru
      const message=booked ? ui.t("Пересечение с записью","Катталган ийрим менен убактысы дал келет")
        : ui.t("Пересечение с другой заявкой","Башка өтүнмө менен убактысы дал келет")
      return {blocked:!!booked,days:club.days & other.days,message:message+" «"+title+"» · "+other.start+"–"+other.end}
    },
    roster(target) {return rpc('roster',{target})},
    apply(params) { return rpc('submit',{...params,publish:true}) },
    recentApplications() { return rpc('recent_applications') },
    telegramAvailable(){return rpc('telegram_available')},
    telegram(ticket,locale){return rpc('telegram_link',{ticket,locale})},
    withdraw(ticket) {return rpc('withdraw',{ticket})},
    statuses(codes) {return rpc('status',{codes})},
    async adminUpdates() {
      if(!key || pending)return null
      const row=await rpc('admin',{access_key:key})
      return row.data
    },
    async removeStudent(student_id,target) {
      if(!key||pending) throw Error('busy')
      const result=await rpc('remove_student',{access_key:key,student_id,target})
      if(!result.ok&&result.error!=='stale') throw Error('invalid')
      const data=await this.adminUpdates()
      if(!data) throw Error('network')
      return {students:data.students,queue:data.queue,removed:!!result.ok}
    },
    async review(id,decision) {
      try{
        const result=await rpc('review',{access_key:key,application_id:id,decision})
        if(result.error)throw Error(result.error)
        const data=await this.adminUpdates()
        if(!data)throw Error('network')
        return data
      }catch(err){
        if(err.message==='409')throw Error('reviewConflict')
        throw err
      }
    },
    hasSession() { return Boolean(stored() || key) },
    async login(password, remember) {
      let token = stored() || key
      if (password) {
        const response = await rpc('login',{proof:await proof(password),remember})
        token = response.ticket
      }
      if (!token) return null
      try {
        const row = await rpc('admin',{access_key:token})
        if (password) {
          forget(stored())
          try { (remember ? localStorage : sessionStorage).setItem(slot,token) } catch {}
        }
        key=token
        revision=row.revision
        status='online'
        clearTimeout(timer)
        if(row.expires) timer=setTimeout(()=>{forget(token);location.reload()}, Math.max(0,Date.parse(row.expires)-Date.now()))
        // Backfill older records using the existing revision-checked admin save.
        try { await this.syncContacts(row.data) }
        catch { alert('Не удалось обновить контакты каталога. Обновите страницу и войдите снова.') }
        return row.data
      } catch (err) {
        if (['401','403'].includes(err.message)) { forget(token); key='' }
        throw err
      }
    },
    async logout() {
      const token=key || stored()
      key=''
      clearTimeout(timer)
      forget(token)
      if (token) await rpc('logout',{access_key:token}).catch(()=>{})
    },
    async save(data) {
      if (!key || pending) throw Error('busy')
      pending = true
      try {
        const {contacts,accounts}=data
        const schedule = publicSchedule(data)
        const row = await rpc('admin', {access_key:key, expected:revision, payload:{contacts,accounts,schedule}})
        revision = row.revision
        data.schedule = schedule
        if (initial) initial = {...initial, schedule}
      } catch (err) {
        if (['401','403'].includes(err.message)) { forget(key); location.reload(); throw err }
        alert(err.message === '409' ? 'Данные изменились в другой вкладке. Обновите страницу.' :
          'Не удалось подтвердить сохранение в Supabase. Обновите страницу.')
        throw err
      } finally { pending = false }
    }
  }
})()

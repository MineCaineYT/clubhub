// Refresh the editable components in the existing static distribution.
// The legacy application shell and its React runtime are already bundled.
import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {buildSync,transformSync} from 'esbuild'

function source(path){return read(path,'utf8')}
function compile(src,jsxFactory='React.createElement'){
 return transformSync(src,{loader:'tsx',jsxFactory,jsxFragment:jsxFactory.replace('createElement','Fragment'),minifyWhitespace:true,charset:'ascii'}).code
}
function replaceBetween(input,start,end,body){
 const a=input.indexOf(start),b=input.indexOf(end,a)
 if(a<0||b<=a)throw Error('Missing bundle boundary '+start)
 return input.slice(0,a)+body+input.slice(b)
}

let admin=source('admin.js')
const courses=source('src/courses.tsx').replace(/^import .*$/gm,'').replace('export default function','function')
admin=replaceBetween(admin,'function formatTime(',';return Courses})();',compile(courses))
const directory=source('src/student-directory.tsx')
 .replace('"use client";','')
 .replace('import {useState} from "react";','')
 .replace('export default function StudentDirectory','function xe')
 .replace(' const {t,lang,state,students}=ui',' const React=globalThis.clubhubModules.react;const {useState}=React;const {t,lang,state,students}=ui')
admin=replaceBetween(admin,'function xe(','var l=x(P());function Ve(',compile(directory))
const clear=source('src/admin-tools.jsx').split('function ClearHistory(')[1]
admin=replaceBetween(admin,'function ClearHistory(','export{Ve as default}',compile('function ClearHistory('+clear))

let app=source('clubhub.js')
const [forms,recent]=source('src/enrollment.jsx').split('function RecentApplications(')
const apply=compile('function q0('+forms.split('function ApplyForm(')[1],'z.default.createElement')
 .replaceAll('Wo.use','z.use').replaceAll('gl(','Nl(').replace('rememberCode(id)','sd(id)')
app=replaceBetween(app,'function q0(','function K0(',apply)
const requests=compile('function K0('+recent,'z.default.createElement')
 .replaceAll('Wo.use','z.use').replaceAll('myCodes()','Vi()')
app=replaceBetween(app,'function K0(','function ScheduleConflicts(',requests)
const conflicts=compile(source('src/conflicts.jsx'),'z.default.createElement').replace('React.useState','z.useState')
app=replaceBetween(app,'function ScheduleConflicts(','function FamilyDirectory(',conflicts)
app=replaceBetween(app,'function createClubViews(','const ClubViews=globalThis.ClubViews=',compile(source('src/school-views.jsx')))
transformSync(admin)
transformSync(app)
// Bundle the writers with the admin panel so a download needs no network request.
const writers=buildSync({entryPoints:['src/report.mjs'],bundle:true,minify:true,format:'iife',globalName:'ClubHubReport',write:false}).outputFiles[0].text
admin=admin.split('\n/* admin export writers */')[0]+'\n/* admin export writers */\n'+writers+'globalThis.ClubHubReport=ClubHubReport;\n'
write('admin.js',admin)
write('clubhub.js',app)

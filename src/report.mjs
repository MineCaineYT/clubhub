import {zipSync,strToU8} from 'fflate'

const xml=value=>String(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

// Always encode user input as inline strings, never formulas.
export function workbook(rows){
 const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
 const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
 const link=(kind,target)=>strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${kind}" Target="${target}"/></Relationships>`)
 const widths=rows[0].map((_,i)=>{
  const width=rows.reduce((w,row)=>Math.max(w,String(row[i]).length+4),12)
  return `<col min="${i+1}" max="${i+1}" width="${Math.min(80,width)}" customWidth="1"/>`
 }).join('')
 const body=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t>'+xml(v)+'</t></is></c>').join('')+'</row>').join('')
 return zipSync({
  '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
  '_rels/.rels':link('officeDocument','xl/workbook.xml'),
  'xl/workbook.xml':strToU8(`<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="ClubHub" sheetId="1" r:id="rId1"/></sheets></workbook>`),
  'xl/_rels/workbook.xml.rels':link('worksheet','worksheets/sheet1.xml'),
  'xl/worksheets/sheet1.xml':strToU8(`<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${body}</sheetData></worksheet>`)
 })
}
export function csv(rows){
 const cell=v=>'"'+String(v).replace(/^([\s\uFEFF]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
 return '\uFEFF'+rows.map(row=>row.map(cell).join(';')).join('\r\n')
}

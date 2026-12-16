"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import type { StudentSummary } from "../lib/student-search";
import { ErrorLine, type Ui } from "./ui";
import { errorCode, requestData } from "./role-panels";

type Result = Pick<StudentSummary, "name" | "surname" | "clubs"> & Partial<Pick<StudentSummary, "grade" | "id">>;
type Results = {students: Result[]; truncated: boolean};

export default function StudentDirectory({ ui, publicView = false }: {ui: Ui; publicView?: boolean}) {
  const {state, lang, t} = ui;
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Results | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clubTitles = new Map(state.clubs.map(club => [club.id, club.title[lang]]));

  return <div className="admin-content role-sections">
    <form className="panel narrow" onSubmit={async event => {
      event.preventDefault();
      setResults(null);
      setBusy(true);
      setError("");
      try {
        setResults(await requestData<Results>("/api/students", {query, publicView}));
      } catch (error) {
        setError(errorCode(error));
      } finally {
        setBusy(false);
      }
    }}>
      {publicView ? <p>{t("Введи имя и фамилию полностью в любом порядке, чтобы увидеть подтверждённые кружки.",
        "Ырасталган ийримдерди көрүү үчүн атын жана фамилиясын каалаган тартипте толук жаз.")}</p> : <h2>{t("Поиск учеников по записи в кружки", "Ийримдерге катталган окуучуларды издөө")}</h2>}
      <label>{t("Имя и фамилия ученика", "Окуучунун аты-жөнү")}
        <input type="search" value={query} required minLength={3} maxLength={121} autoComplete="off" disabled={busy}
          onChange={event => {setQuery(event.target.value); setResults(null); setError("");}}/>
      </label>
      <button className="primary" disabled={busy || query.trim().length < 3 || (publicView && !/\S\s+\S/.test(query))}><Search size={16}/>{t("Найти", "Издөө")}</button>
    </form>
    <ErrorLine error={error} t={t}/>
    {results && <div aria-live="polite" className="records">
      {!results.students.length && <p>{t("Учеников с подтверждёнными записями не найдено.", "Катталуусу ырасталган окуучулар табылган жок.")}</p>}
      {results.students.map((student, index) => <article className="panel" key={student.id ?? index}>
        <h3>{student.name} {student.surname}</h3>
        {student.grade && <p>{t("Класс", "Класс")} · {student.grade}</p>}
        <ul className="role-list">{student.clubs.map(id => <li key={id}>{clubTitles.get(id)}</li>)}</ul>
        {!publicView&&<div className="directory-visibility">
          <p>{student.visible?t("Виден в открытом поиске по имени и фамилии.","Аты-жөнү менен ачык издөөдө көрүнөт."):t("Скрыт из открытого поиска.","Ачык издөөдө көрүнбөйт.")}</p>
          <button type="button" disabled={busy} className="secondary" onClick={async()=>{
            if(!student.visible&&!confirm(t("Подтверждаю согласие родителя на открытый поиск. Любой, кто введёт имя и фамилию, увидит класс и все подтверждённые кружки ученика.","Ата-эненин макулдугун ырастайм. Аты-жөнүн киргизген ар бир адам классты жана ырасталган ийримдерди көрө алат.")))return
            setBusy(true);setError("")
            try{
             const visible=await ui.visibility(student.id,!student.visible)
             setResults(prev=>prev?{...prev,students:prev.students.map(s=>s.id===student.id?{...s,visible}:s)}:prev)
            }catch{setError("network")}finally{setBusy(false)}
          }}>{student.visible?t("Скрыть из поиска","Издөөдөн жашыруу"):t("Разрешить показ в поиске","Издөөдө көрсөтүү")}</button>
        </div>}
      </article>)}
      {results.truncated && publicView && <p>{t("Показаны первые 50 совпадений.", "Алгачкы 50 жыйынтык көрсөтүлдү.")}</p>}
      {results.truncated && !publicView && <p>{t("Уточни имя или фамилию, чтобы сузить поиск.", "Издөөнү тактоо үчүн окуучунун атын же фамилиясын толук жаз.")}</p>}
    </div>}
  </div>;
}

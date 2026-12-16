import Courses from "./courses";
"use client";

import {Password} from "./password";
import { useState } from "react";
import { Check, Inbox, LogOut, Phone, Search, Settings2, ShieldCheck, UsersRound } from "lucide-react";
import { days, dayList } from "../lib/clubs";
import Contacts from "./contacts";
import { ManageAccounts, PasswordSetup } from "./role-panels";
import StudentDirectory from "./student-directory";
import { ErrorLine, type Ui } from "./ui";

type Tab = "contacts" | "queue" | "edit" | "accounts" | "students";

export default function Admin({ ui, openContacts }: {ui: Ui; openContacts: () => void}) {
  const { state, t, mutate, busy, error } = ui;
  const [tab, setTab] = useState<Tab>("queue");
  const [key, setKey] = useState("");

  return <section className="workspace admin-workspace">
    <div className="page-heading admin-heading">
      <div><span className="eyebrow"><ShieldCheck/>{t("Управление", "Башкаруу")}</span>
        <h1>{t("Кабинет администратора", "Администратордун кабинети")}</h1></div>
      {state.admin && <button type="button" className="secondary" disabled={busy} onClick={() => mutate({action:"adminLogout"})}>
        <LogOut size={16}/>{t("Выйти", "Чыгуу")}
      </button>}
    </div>
    {!state.admin ? state.passwordSetup?.role === "administrator" ? <PasswordSetup ui={ui}/> :
      <form className="panel narrow credential-panel" onSubmit={async event => {
        event.preventDefault();
        if (await mutate({action:"adminLogin",key})) setKey("");
      }}>
        <label>{t("Пароль или код первого входа", "Сырсөз же биринчи кирүү коду")}
          <input name="password" type="password" autoComplete="current-password" required value={key} maxLength={128} onChange={event => setKey(event.target.value)}/>
        </label>
        <button className="primary" disabled={busy}>{t("Войти", "Кирүү")}</button>
      </form> : <>
      <div className="tabs admin-tabs" role="group" aria-label={t("Разделы администратора", "Администратордун бөлүмдөрү")}>
        <button aria-pressed={tab==="queue"} onClick={() => setTab("queue")}><Inbox/>{t("Заявки", "Өтүнмөлөр")} ({state.queue.length})</button>
        <button aria-pressed={tab==="edit"} onClick={() => setTab("edit")}><Settings2/>{t("Кружки", "Ийримдер")}</button>
        <button aria-pressed={tab==="accounts"} onClick={() => setTab("accounts")}><UsersRound/>{t("Учётные записи", "Аккаунттар")}</button>
        <button aria-pressed={tab==="students"} onClick={() => setTab("students")}><Search/>{t("Ученики", "Окуучулар")}</button>
        <button onClick={()=>setTab("contacts")}><Phone/>{t("Контакты", "Байланыш")}</button>
      </div>
      {tab === "contacts" ? <Contacts ui={ui}/> : tab === "queue" ? <ApplicationQueue ui={ui}/> : tab === "edit" ? <Courses ui={ui}/> : tab === "students" ? <StudentDirectory ui={ui}/> : <ManageAccounts ui={ui}/>}
    </>}
    <ErrorLine error={error} t={t}/>
    <Password ui={ui}/>
  </section>;
}

function ApplicationQueue({ ui }: {ui: Ui}) {
  const { state, t, lang, busy, mutate } = ui;
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const entries = state.queue.flatMap(request => {
    const club = state.clubs.find(club => club.id === request.club);
    if (!club || ![request.name, request.surname, request.grade, club.title[lang]].join(" ").toLowerCase().includes(term)) return [];
    return [{ request, club }];
  });

  return <div className="admin-content">
    <div className="admin-queue-heading">
      <h2>{t("Заявки на рассмотрении", "Каралып жаткан өтүнмөлөр")}</h2>
      <label className="search"><Search size={17}/><input type="search"
        aria-label={t("Поиск по заявкам", "Өтүнмөлөрдү издөө")}
        placeholder={t("Имя, класс или кружок", "Аты, классы же ийрими")}
        value={query} onChange={event => setQuery(event.target.value)}/></label>
    </div>
    {!entries.length ? <div className="empty admin-empty"><Inbox/>
      <h2>{term ? t("Ничего не найдено", "Эч нерсе табылган жок") : t("Новых заявок нет", "Жаңы өтүнмө жок")}</h2>
      {term && <button className="secondary" onClick={() => setQuery("")}>{t("Очистить поиск", "Издөөнү тазалоо")}</button>}
    </div> : <div className="queue admin-queue">
      {entries.map(({ request, club }) => <article className="panel admin-request" key={request.id}>
        <div>
          <small className="status pending">{request.kind === "join" ? t("Запись", "Катталуу") : t("Отмена", "Чыгуу")}</small>
          <h3>{request.name} {request.surname}</h3>
          <p>{t("Класс", "Класс")} · {request.grade}</p>
          <p><strong>{club.title[lang]}</strong> · {dayList(club.days, lang)} · {club.start}–{club.end}</p>
          {request.note && <p className="note"><b>{t("Причина отмены", "Чыгуу себеби")}</b> · {request.note}</p>}
        </div>
        <div className="button-row">
          <button disabled={busy} className="primary" onClick={() => mutate({action:"review",id:request.id,decision:"approved"})}><Check size={16}/>{t("Одобрить", "Жактыруу")}</button>
          <button disabled={busy} className="secondary" onClick={() => mutate({action:"review",id:request.id,decision:"rejected"})}>{t("Отклонить", "Четке кагуу")}</button>
        </div>
      </article>)}
    </div>}
  </div>;
}


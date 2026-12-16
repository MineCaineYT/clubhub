-- Разовое открытие ранее одобренных записей с подтвержденным согласием семей.
-- Ограничение по дате сохраняет выбор доступа для последующих заявок.
with changed as (
  update clubhub.applications
  set directory_allowed = true
  where status = 'approved'
    and not directory_allowed
    and coalesce(decided, submitted) <= timestamptz '2026-12-16 14:44:11+00'
  returning pupil
)
select count(*) as opened_applications, count(distinct pupil) as affected_students
from changed;

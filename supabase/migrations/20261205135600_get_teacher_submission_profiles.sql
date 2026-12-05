begin;

create or replace function public.get_teacher_submission_profiles(
    p_submission_ids uuid[]
)
returns table (
    submission_id uuid,
    display_name text,
    email text
)
language sql
stable
security definer
set search_path = ''
as $$
    select
        s.id,
        p.display_name::text,
        p.email::text
    from public.lesson_submissions s
    join public.lessons l
        on l.id = s.lesson_id
    join public.courses c
        on c.id = l.course_id
        and c.id = s.course_id
    join public.profiles p
        on p.id = s.user_id
    where s.id = any(p_submission_ids)
      and c.created_by = (select auth.uid())
      and exists (
          select 1
          from public.profiles teacher
          where teacher.id = (select auth.uid())
            and teacher.role = 'teacher'
      );
$$;

revoke all
on function public.get_teacher_submission_profiles(uuid[])
from public, anon, authenticated;

grant execute
on function public.get_teacher_submission_profiles(uuid[])
to authenticated;

commit;

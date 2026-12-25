-- =============================================================
-- مدرستي تتنافس — مخطط قاعدة البيانات (PostgreSQL / Supabase)
-- -------------------------------------------------------------
-- هذا الملف جاهز للتنفيذ عند ربط الموقع بقاعدة بيانات SQL.
-- الموقع الحالي ثابت (GitHub Pages) ويحفظ البيانات في localStorage.
-- بعد تنفيذ هذا المخطط: أنشئ مشروع Supabase، نفّذ هذا الملف من
-- SQL Editor، ثم ضع عنوان المشروع والمفتاح العام في إعدادات الموقع
-- واستبدل دوال القراءة/الكتابة في data.js بطلبات REST.
--
-- ملاحظات أمنية:
--   * القراءة عامة للمدارس والمسابقات وقواعد النقاط.
--   * أي زائر يمكنه إضافة مدرسة (بحالة معتمدة تلقائيًا كما في الموقع).
--   * أي زائر يمكنه إرسال مشاركة بحالة pending فقط (لا يستطيع اعتمادها).
--   * الاعتماد والرفض والحذف يحتاجان مفتاح service_role (لا يُوضع في المتصفح أبدًا)
--     أو لوحة تحكم محمية بمصادقة حقيقية (Supabase Auth).
-- =============================================================

create extension if not exists "pgcrypto";

-- ----------------------------- الجداول -----------------------------
create table if not exists public.schools (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 3 and 80),
  city        text not null default 'غير محدد' check (char_length(city) <= 40),
  contact     text not null default '' check (char_length(contact) <= 60),
  phone       text not null default '' check (char_length(phone) <= 20),
  created_at  timestamptz not null default now()
);

create unique index if not exists schools_name_unique on public.schools (lower(btrim(name)));

create table if not exists public.challenges (
  id          text primary key,
  track       text not null check (track in (
                'المنافسات العلمية', 'منافسات اللغات', 'الابتكار والتقنية',
                'الثقافة والإبداع')),
  title       text not null,
  description text not null default '',
  points      integer not null check (points between 1 and 200),
  deadline    date not null,
  type        text not null default 'فردي' check (type in ('فردي', 'فرق')),
  venue       text not null default '',
  created_at  timestamptz not null default now()
);

create table if not exists public.participations (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid not null references public.schools(id) on delete cascade,
  challenge_id   text not null references public.challenges(id) on delete restrict,
  student_name   text not null check (char_length(student_name) between 3 and 60),
  grade          text not null default '' check (char_length(grade) <= 30),
  contact        text not null default '' check (char_length(contact) <= 20),
  notes          text not null default '' check (char_length(notes) <= 300),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  points_awarded integer not null default 0 check (points_awarded >= 0),
  created_at     timestamptz not null default now(),
  reviewed_at    timestamptz
);

create index if not exists participations_school_idx on public.participations (school_id);
create index if not exists participations_challenge_idx on public.participations (challenge_id);
create index if not exists participations_status_idx on public.participations (status);

create table if not exists public.points_rules (
  id          text primary key,
  label       text not null,
  badge       text not null default '',
  sort_order  integer not null default 0
);

-- الحملات التطوعية (تشجير وغيره): ترسلها المدرسة بصور ووصف، ويعتمدها المشرف
-- وعند الاعتماد تُضاف نقاط الحملة إلى المدرسة في لوحة الترتيب
create table if not exists public.campaigns (
  id              uuid primary key default gen_random_uuid(),
  school_id       uuid not null references public.schools(id) on delete cascade,
  title           text not null check (char_length(title) between 3 and 80),
  activity_type   text not null check (activity_type in ('تشجير', 'نظافة', 'توعية صحية', 'عمل تطوعي آخر')),
  description     text not null default '' check (char_length(description) <= 800),
  location        text not null default '' check (char_length(location) <= 60),
  date            date,
  participants    integer not null default 0 check (participants between 0 and 9999),
  images          text[] not null default '{}' check (coalesce(array_length(images, 1), 0) <= 4),
  status          text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  points_awarded  integer not null default 0 check (points_awarded >= 0),
  review_note     text not null default '' check (char_length(review_note) <= 300),
  created_at      timestamptz not null default now(),
  reviewed_at     timestamptz
);

create index if not exists campaigns_school_idx on public.campaigns (school_id);
create index if not exists campaigns_status_idx on public.campaigns (status);

-- حسابات المدارس (بروفايل المدرسة): طلب تسجيل بمراجعة المشرف ثم كود دخول
-- كلمة المرور تُخزن hash فقط (bcrypt/argon2 عبر خادم آمن) ولا تُخزن كنص صريح أبدًا
create table if not exists public.school_accounts (
  id             uuid primary key default gen_random_uuid(),
  school_id      uuid references public.schools(id) on delete set null,
  school_name    text not null check (char_length(school_name) between 3 and 80),
  manager_name   text not null default '' check (char_length(manager_name) <= 60),
  city           text not null default '' check (char_length(city) <= 40),
  email          text not null,
  password_hash  text not null,
  whatsapp       text not null default '' check (char_length(whatsapp) <= 20),
  bio            text not null default '' check (char_length(bio) <= 500),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  login_code     text not null default '' check (login_code = '' or login_code ~ '^[0-9]{6}$'),
  activated      boolean not null default false,
  created_at     timestamptz not null default now(),
  reviewed_at    timestamptz
);

create unique index if not exists school_accounts_email_unique on public.school_accounts (lower(btrim(email)));
create index if not exists school_accounts_school_idx on public.school_accounts (school_id);
create index if not exists school_accounts_status_idx on public.school_accounts (status);

-- منع تكرار الطلب لنفس الطالب في نفس المسابقة (إلا إذا كان مرفوضًا)
create unique index if not exists participations_unique_request
  on public.participations (school_id, challenge_id, lower(btrim(student_name)))
  where status <> 'rejected';

-- -------------------- قواعد الأمان (Row Level Security) --------------------
alter table public.schools        enable row level security;
alter table public.challenges     enable row level security;
alter table public.participations enable row level security;
alter table public.campaigns      enable row level security;
alter table public.points_rules   enable row level security;

-- قراءة عامة
drop policy if exists "schools_read" on public.schools;
create policy "schools_read" on public.schools for select using (true);

drop policy if exists "challenges_read" on public.challenges;
create policy "challenges_read" on public.challenges for select using (true);

drop policy if exists "points_rules_read" on public.points_rules;
create policy "points_rules_read" on public.points_rules for select using (true);

-- إضافة مدرسة من الزائر
drop policy if exists "schools_insert" on public.schools;
create policy "schools_insert" on public.schools for insert with check (true);

-- المشاركات: قراءة عامة، وإرسال بحالة pending فقط وبقيمة نقاط صفر
drop policy if exists "participations_read" on public.participations;
create policy "participations_read" on public.participations for select using (true);

drop policy if exists "participations_insert_pending" on public.participations;
create policy "participations_insert_pending" on public.participations
  for insert with check (status = 'pending' and points_awarded = 0);

-- الحملات: قراءة عامة للمعرض، وإرسال بحالة pending فقط وبقيمة نقاط صفر
drop policy if exists "campaigns_read" on public.campaigns;
create policy "campaigns_read" on public.campaigns for select using (true);

drop policy if exists "campaigns_insert_pending" on public.campaigns;
create policy "campaigns_insert_pending" on public.campaigns
  for insert with check (status = 'pending' and points_awarded = 0);

-- حسابات المدارس: لا تُقرأ بيانات الحسابات (بريد/هاش) علنًا.
-- يسمح للزائر بإرسال طلب تسجيل بحالة pending فقط وبدون كود أو تفعيل.
-- الموافقة وإصدار الكود وتسجيل الدخول تحتاج خادمًا آمنًا (service_role / Edge Function).
alter table public.school_accounts enable row level security;

drop policy if exists "school_accounts_insert_pending" on public.school_accounts;
create policy "school_accounts_insert_pending" on public.school_accounts
  for insert with check (status = 'pending' and login_code = '' and activated = false);

-- لا توجد سياسات UPDATE أو DELETE للزوار:
-- الاعتماد والرفض والحذف يتم فقط عبر مفتاح service_role أو لوحة إدارة بمصادقة.

-- ------------------------- قاعدة النقاط التلقائية -------------------------
-- عند اعتماد مشاركة تُملأ النقاط من جدول المسابقات تلقائيًا.
create or replace function public.set_participation_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved' then
    select points into new.points_awarded from public.challenges where id = new.challenge_id;
  else
    new.points_awarded := 0;
  end if;
  if new.status <> 'pending' and new.reviewed_at is null then
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists participations_points on public.participations;
create trigger participations_points
  before insert or update of status, challenge_id on public.participations
  for each row execute function public.set_participation_points();

-- نقاط الحملة التطوعية تُحدد حسب نوعها عند الاعتماد، وتعود صفرًا عند الرفض
create or replace function public.set_campaign_points()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved' then
    new.points_awarded := case new.activity_type
      when 'تشجير' then 30
      when 'توعية صحية' then 25
      when 'نظافة' then 20
      else 15
    end;
  else
    new.points_awarded := 0;
  end if;
  if new.status <> 'pending' and new.reviewed_at is null then
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists campaigns_points on public.campaigns;
create trigger campaigns_points
  before insert or update of status, activity_type on public.campaigns
  for each row execute function public.set_campaign_points();

-- ------------------------- البيانات الابتدائية -------------------------
insert into public.points_rules (id, label, badge, sort_order) values
  ('pr_1', 'نقاط المسابقات التنافسية', '20 – 40 نقطة', 1),
  ('pr_2', 'اعتماد المشاركة في المسابقة', '+ نقاط المسابقة', 2),
  ('pr_3', 'المشاركة قيد المراجعة', '0 نقطة', 3),
  ('pr_4', 'رفض المشاركة', '0 نقطة', 4),
  ('pr_5', 'اعتماد الحملة التطوعية', '15 – 30 نقطة', 5),
  ('pr_6', 'إضافة مدرسة جديدة', '0 نقطة', 6)
on conflict (id) do nothing;

insert into public.challenges (id, track, title, description, points, deadline, type, venue) values
  ('ct_1', 'المنافسات العلمية', 'أولمبياد الرياضيات',
   'اختبار تحريري في الجبر والهندسة والتفكير المنطقي على مستوى المديريات.',
   30, '2026-12-30', 'فردي', 'ثانوية المكلا النموذجية'),
  ('ct_2', 'المنافسات العلمية', 'مسابقة الفيزياء التطبيقية',
   'تجارب عملية وتحديات حسابية في الميكانيكا والكهرباء ضمن فرق من طالبين.',
   25, '2027-01-06', 'فرق', 'مركز العلوم بالمكلا'),
  ('ct_3', 'منافسات اللغات', 'مسابقة الخطابة باللغة العربية',
   'خطبة قصيرة لا تتجاوز خمس دقائق في موضوع يُسحب يوم المسابقة.',
   25, '2027-01-14', 'فردي', 'قاعة المدرسة'),
  ('ct_4', 'منافسات اللغات', 'تحدي الإنجليزية Spelling Bee',
   'تهجئة كلمات وترجمة فورية ومحادثة قصيرة أمام لجنة تحكيم.',
   20, '2027-01-21', 'فردي', 'مدرسة الشحر الثانوية'),
  ('ct_5', 'الابتكار والتقنية', 'هاكاثون الحلول الذكية',
   'فريق من ثلاثة طلاب يقدّم حلًا تقنيًا لمشكلة تعليمية أو مجتمعية خلال يومين.',
   40, '2027-01-28', 'فرق', 'حاضنة الأعمال'),
  ('ct_6', 'الابتكار والتقنية', 'مسابقة الروبوت التعليمي',
   'تصميم روبوت صغير ينفذ مسارًا محددًا بأقل زمن وأعلى دقة.',
   35, '2027-02-04', 'فرق', 'نادي التقنية'),
  ('ct_7', 'الثقافة والإبداع', 'مسابقة الشعر والقصة القصيرة',
   'نص إبداعي غير منشور يُقيّمه محكّمون من خارج المدارس.',
   25, '2027-02-11', 'فردي', 'بيت الثقافة'),
  ('ct_8', 'الثقافة والإبداع', 'معرض الفنون التشكيلية',
   'لوحة أو عمل تشكيلي حول هوية ساحل حضرموت، مع شرح قصير للعمل.',
   20, '2027-02-18', 'فردي', 'قاعة المعارض')
on conflict (id) do nothing;

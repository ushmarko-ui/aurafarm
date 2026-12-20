-- ════════════════════════════════════════════════════════════════════
-- AuraFarm : base de données Supabase
-- À coller en entier dans Supabase > SQL Editor > New query, puis Run.
-- Peut être relancé sans danger (tout est en « if not exists » / « or replace »).
-- ════════════════════════════════════════════════════════════════════

-- ─── Profils (un par compte) ───────────────────────────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9._]{3,20}$'),
  name text not null check (char_length(name) between 1 and 30),
  avatar_url text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "profils visibles par les membres" on public.profiles;
create policy "profils visibles par les membres" on public.profiles
  for select to authenticated using (true);

drop policy if exists "modifier son propre profil" on public.profiles;
create policy "modifier son propre profil" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- seuls le nom, le pseudo et la photo sont modifiables
revoke update on public.profiles from authenticated, anon;
grant update (username, name, avatar_url) on public.profiles to authenticated;

-- le profil est créé automatiquement à l'inscription.
-- Email + mot de passe : pseudo et nom choisis dans l'appli.
-- Google : pas de pseudo, on en fabrique un à partir de l'email (kai.wingsuit@gmail.com → kai.wingsuit),
-- avec un chiffre au bout s'il est déjà pris ; le nom et la photo viennent du compte Google.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  base text;
  u text;
  n int := 0;
begin
  base := lower(coalesce(nullif(meta ->> 'username', ''), split_part(coalesce(new.email, ''), '@', 1)));
  base := left(regexp_replace(base, '[^a-z0-9._]', '', 'g'), 20);
  if char_length(base) < 3 then base := base || 'farmer'; end if;
  u := base;
  while exists (select 1 from public.profiles where username = u) loop
    n := n + 1;
    u := left(base, 20 - char_length(n::text)) || n::text;
  end loop;
  insert into public.profiles (id, username, name, avatar_url)
  values (
    new.id,
    u,
    left(coalesce(nullif(meta ->> 'name', ''), nullif(meta ->> 'full_name', ''), u), 30),
    coalesce(nullif(meta ->> 'avatar_url', ''), nullif(meta ->> 'picture', ''))
  );
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users for each row execute function public.handle_new_user();

-- vérifier qu'un pseudo est libre avant l'inscription (appelable sans être connecté)
create or replace function public.username_available(u text)
returns boolean language sql security definer set search_path = '' stable as $$
  select not exists (select 1 from public.profiles where username = lower(u));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- ─── Posts (exploits) ──────────────────────────────────────────────────
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  cat text not null check (cat in ('heros','parachute','elastique','aviation','endurance','moto','circuit','combat','victoire','sommet','falaise','force','transfo','plongee','eauvive','speleo','velo','natation','escalade','glisse','ski','voile','froid','survie','sportco','solo','peur','scene','business','accompli','creation','danse','gaming','bienfait','surf','bivouac','autre','rando')),
  caption text not null default '' check (char_length(caption) <= 500),
  place text,
  lat double precision,
  lng double precision,
  photo_url text not null,
  created_at timestamptz not null default now()
);
create index if not exists posts_created_idx on public.posts (created_at desc);
alter table public.posts enable row level security;

drop policy if exists "posts visibles par les membres" on public.posts;
create policy "posts visibles par les membres" on public.posts
  for select to authenticated using (true);

drop policy if exists "publier en son nom" on public.posts;
create policy "publier en son nom" on public.posts
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "supprimer ses posts" on public.posts;
create policy "supprimer ses posts" on public.posts
  for delete to authenticated using (user_id = (select auth.uid()));

-- ─── Likes ─────────────────────────────────────────────────────────────
create table if not exists public.likes (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.likes enable row level security;

drop policy if exists "likes visibles par les membres" on public.likes;
create policy "likes visibles par les membres" on public.likes
  for select to authenticated using (true);

drop policy if exists "liker en son nom" on public.likes;
create policy "liker en son nom" on public.likes
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "retirer son like" on public.likes;
create policy "retirer son like" on public.likes
  for delete to authenticated using (user_id = (select auth.uid()));

-- ─── Amis ──────────────────────────────────────────────────────────────
-- requester envoie la demande, addressee l'accepte (status passe à 'accepted')
create table if not exists public.friendships (
  requester uuid not null default auth.uid() references public.profiles on delete cascade,
  addressee uuid not null references public.profiles on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
-- une seule relation par paire, dans un sens ou dans l'autre
create unique index if not exists friendships_pair_idx
  on public.friendships (least(requester, addressee), greatest(requester, addressee));
alter table public.friendships enable row level security;

drop policy if exists "voir ses relations" on public.friendships;
create policy "voir ses relations" on public.friendships
  for select to authenticated using ((select auth.uid()) in (requester, addressee));

drop policy if exists "envoyer une demande" on public.friendships;
create policy "envoyer une demande" on public.friendships
  for insert to authenticated with check (requester = (select auth.uid()) and status = 'pending');

drop policy if exists "accepter une demande reçue" on public.friendships;
create policy "accepter une demande reçue" on public.friendships
  for update to authenticated
  using (addressee = (select auth.uid()))
  with check (addressee = (select auth.uid()) and status = 'accepted');

drop policy if exists "refuser ou retirer" on public.friendships;
create policy "refuser ou retirer" on public.friendships
  for delete to authenticated using ((select auth.uid()) in (requester, addressee));

-- on ne peut changer que le statut (pas qui est dans la relation)
revoke update on public.friendships from authenticated, anon;
grant update (status) on public.friendships to authenticated;

-- ─── Photos (stockage) ─────────────────────────────────────────────────
-- bucket public en lecture : les photos s'affichent avec leur lien.
-- chacun n'écrit que dans son dossier : photos/<son id>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
-- 3 Mo max par photo : l'appli les compresse avant (environ 200 à 400 Ko)
values ('photos', 'photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

drop policy if exists "envoyer dans son dossier" on storage.objects;
create policy "envoyer dans son dossier" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "supprimer dans son dossier" on storage.objects;
create policy "supprimer dans son dossier" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ─── Ajout par QR code ─────────────────────────────────────────────────
-- Le QR code contient un code secret valable 10 minutes.
-- Celui qui le scanne devient ami tout de suite (on est face à face, pas besoin d'accepter).
-- Personne ne peut lire les codes des autres : seules les deux fonctions ci-dessous y touchent.
create table if not exists public.friend_codes (
  user_id uuid primary key references public.profiles on delete cascade,
  code text unique not null,
  created_at timestamptz not null default now()
);
alter table public.friend_codes enable row level security;
-- aucune policy : la table n'est accessible que par les fonctions security definer

-- crée un nouveau code pour moi (l'ancien ne marche plus)
create or replace function public.new_friend_code()
returns text language plpgsql security definer set search_path = '' as $$
declare c text := replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  insert into public.friend_codes (user_id, code, created_at) values (auth.uid(), c, now())
  on conflict (user_id) do update set code = excluded.code, created_at = excluded.created_at;
  return c;
end;
$$;

-- utilise le code scanné : crée l'amitié et renvoie l'id du nouvel ami
create or replace function public.redeem_friend_code(c text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare owner uuid;
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  select user_id into owner from public.friend_codes
    where code = c and created_at > now() - interval '10 minutes';
  if owner is null then raise exception 'code expiré'; end if;
  if owner = auth.uid() then raise exception 'ton propre code'; end if;
  delete from public.friendships
    where (requester = owner and addressee = auth.uid()) or (requester = auth.uid() and addressee = owner);
  insert into public.friendships (requester, addressee, status) values (auth.uid(), owner, 'accepted');
  return owner;
end;
$$;

revoke execute on function public.new_friend_code() from public, anon;
revoke execute on function public.redeem_friend_code(text) from public, anon;
grant execute on function public.new_friend_code() to authenticated;
grant execute on function public.redeem_friend_code(text) to authenticated;

-- ─── Aura Farmer Ultime (objet de la boutique) ─────────────────────────
-- Badge sur la photo, en tête des suggestions, à la une dans « Pour toi ».
-- Personne ne peut cocher cette case lui-même (pas de droit d'update sur la colonne).
alter table public.profiles add column if not exists is_ultimate boolean not null default false;

-- Le paiement n'est pas encore branché : le statut se donne depuis le serveur uniquement,
-- après un paiement confirmé (webhook Stripe, ou achats intégrés Apple / Google).
-- (ancienne fonction d'achat simulé, supprimée)
drop function if exists public.buy_ultimate_simulated();

-- ─── Accès de l'appli aux tables ──────────────────────────────────────
-- Donnés explicitement (les nouveaux projets Supabase ne les donnent plus tout seuls).
-- Les règles RLS plus haut décident ensuite de ce que chacun peut lire ou modifier.
grant usage on schema public to anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, delete on public.posts to authenticated;
grant select, insert, delete on public.likes to authenticated;
grant select, insert, delete on public.friendships to authenticated;
revoke all on public.friend_codes from anon, authenticated; -- seulement via les fonctions du QR code

-- ─── Admin ─────────────────────────────────────────────────────────────
-- Aucun mot de passe ici : l'admin est reconnu par son email, une fois cet email CONFIRMÉ
-- (sinon n'importe qui pourrait créer un compte avec ton adresse sans y avoir accès).
-- Le mot de passe reste celui que tu choisis à l'inscription, comme tout le monde.
alter table public.profiles add column if not exists is_admin boolean not null default false;
-- (personne ne peut modifier is_admin depuis l'appli : la colonne n'est pas dans le « grant update » plus haut)

create table if not exists public.admin_emails (
  email text primary key
);
alter table public.admin_emails enable row level security; -- aucune policy : invisible depuis l'appli
revoke all on public.admin_emails from anon, authenticated;

-- ⚠️ vérifie l'adresse : c'est celle qui deviendra admin
insert into public.admin_emails (email) values ('ushmarko@gmail.com') on conflict do nothing;

create or replace function public.sync_admin()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles
     set is_admin = (new.email_confirmed_at is not null
                     and exists (select 1 from public.admin_emails a where lower(a.email) = lower(new.email)))
   where id = new.id;
  return new;
end;
$$;

-- nommé pour passer après on_auth_user_created (les triggers s'exécutent par ordre alphabétique)
drop trigger if exists on_auth_user_sync_admin on auth.users;
create trigger on_auth_user_sync_admin
  after insert or update of email, email_confirmed_at on auth.users
  for each row execute function public.sync_admin();

-- pour un compte qui existe déjà
update public.profiles p
   set is_admin = (u.email_confirmed_at is not null
                   and exists (select 1 from public.admin_emails a where lower(a.email) = lower(u.email)))
  from auth.users u
 where u.id = p.id;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = (select auth.uid())), false);
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- l'admin peut supprimer n'importe quel post (modération), et sa photo
drop policy if exists "admin supprime les posts" on public.posts;
create policy "admin supprime les posts" on public.posts
  for delete to authenticated using ((select public.is_admin()));

drop policy if exists "admin supprime les photos" on storage.objects;
create policy "admin supprime les photos" on storage.objects
  for delete to authenticated using (bucket_id = 'photos' and (select public.is_admin()));

-- ─── Boutique : achats (Stripe) ───────────────────────────────────────
-- Une ligne par objet acheté : 'theme:jade', 'decor:ocean', 'pack' ou 'ultimate'.
-- Seule la fonction serveur stripe-webhook écrit ici, après un paiement confirmé par Stripe.
-- L'appli peut seulement lire ses propres achats.
create table if not exists public.purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  item text not null,
  stripe_session text unique,
  amount_cents integer,
  currency text,
  created_at timestamptz not null default now(),
  unique (user_id, item)
);
alter table public.purchases enable row level security;

drop policy if exists "voir ses achats" on public.purchases;
create policy "voir ses achats" on public.purchases
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.purchases from anon, authenticated;
grant select on public.purchases to authenticated;
-- le serveur (fonctions Stripe) : écrire les achats et donner le statut Ultime
grant usage on schema public to service_role;
grant select, insert, update on public.purchases to service_role;
grant select, update on public.profiles to service_role;

-- ─── Lieu des posts ───────────────────────────────────────────────────
-- true : position GPS ou lieu enregistré dans la photo. false : lieu choisi à la main.
alter table public.posts add column if not exists loc_verified boolean not null default true;

-- ─── Anti-troll : photos déjà postées ─────────────────────────────────
-- Chaque post garde l'empreinte de sa photo (64 bits, calculée par l'appli, voir src/phash.js).
-- Une photo trop proche d'une photo déjà postée (6 bits d'écart au plus sur 64) est refusée :
-- même recompressée, redimensionnée ou un peu recadrée.
alter table public.posts add column if not exists phash bigint;

-- (les posts à plusieurs photos gardent les empreintes de toutes leurs photos dans phashes)
alter table public.posts add column if not exists phashes bigint[];

create or replace function public.photo_seen(h bigint)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.posts p, unnest(coalesce(p.phashes, array[p.phash])) x
     where x is not null and bit_count((x # h)::bit(64)) <= 6
  );
$$;
revoke execute on function public.photo_seen(bigint) from public, anon;
grant execute on function public.photo_seen(bigint) to authenticated;

-- ─── Anti-troll : signalements ────────────────────────────────────────
-- Un bouton « C'est fake » sur chaque post. Chaque signalement pèse 1, plus jusqu'à 2 selon
-- l'activité du membre (1 point de plus tous les 5 posts), et 3 pour l'admin.
-- À 3 points, le post est « signalé » : il ne rapporte plus d'aura et disparaît du fil des autres,
-- jusqu'à ce que l'admin le garde (il ne peut alors plus être signalé) ou le supprime.
alter table public.posts add column if not exists flagged boolean not null default false;
alter table public.posts add column if not exists review_ok boolean not null default false;

create table if not exists public.reports (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.reports enable row level security;

drop policy if exists "voir ses signalements" on public.reports;
create policy "voir ses signalements" on public.reports
  for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "signaler le post d'un autre" on public.reports;
create policy "signaler le post d'un autre" on public.reports
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and not exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid()))
  );

revoke all on public.reports from anon, authenticated;
grant select, insert on public.reports to authenticated;

alter table public.posts add column if not exists views integer not null default 0;

-- à chaque nouveau post : personne ne peut se mettre « déjà vérifié » lui-même,
-- et une photo déjà postée est refusée
create or replace function public.check_new_post()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.flagged := false;
  new.review_ok := false;
  new.views := 0; -- personne ne choisit son nombre de vues
  if exists (select 1 from unnest(coalesce(new.phashes, array[new.phash])) x
              where x is not null and public.photo_seen(x)) then
    raise exception 'PHOTO_DEJA_POSTEE';
  end if;
  return new;
end;
$$;
drop trigger if exists on_post_check on public.posts;
create trigger on_post_check before insert on public.posts
  for each row execute function public.check_new_post();

-- à chaque signalement : on recalcule le poids total, et on signale le post à 3 points
create or replace function public.on_report()
returns trigger language plpgsql security definer set search_path = '' as $$
declare w numeric;
begin
  select coalesce(sum(case when pr.is_admin then 3
                           else 1 + least(2, (select count(*) from public.posts q where q.user_id = r.user_id) / 5.0) end), 0)
    into w
    from public.reports r join public.profiles pr on pr.id = r.user_id
   where r.post_id = new.post_id;
  if w >= 3 then
    update public.posts set flagged = true where id = new.post_id and not review_ok;
  end if;
  return new;
end;
$$;
drop trigger if exists on_report_added on public.reports;
create trigger on_report_added after insert on public.reports
  for each row execute function public.on_report();

-- l'admin garde un post signalé : il redevient normal et ne peut plus être signalé
create or replace function public.keep_post(p uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin seulement'; end if;
  update public.posts set flagged = false, review_ok = true where id = p;
  delete from public.reports where post_id = p;
end;
$$;
revoke execute on function public.keep_post(uuid) from public, anon;
grant execute on function public.keep_post(uuid) to authenticated;

-- ─── Bio du profil ────────────────────────────────────────────────────
alter table public.profiles add column if not exists bio text check (char_length(bio) <= 160);
grant update (bio) on public.profiles to authenticated;

-- ─── Temps réel ───────────────────────────────────────────────────────
-- l'appli est prévenue d'un nouveau post, like ou demande d'ami, et recharge le fil toute seule
-- (chacun ne reçoit que ce que les règles RLS lui permettent de voir)
do $$
begin
  begin alter publication supabase_realtime add table public.posts; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.likes; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.friendships; exception when duplicate_object then null; end;
end $$;

-- ─── Plusieurs photos par post ────────────────────────────────────────
-- photos : toutes les photos du post (1 à 3), dans l'ordre. photo_url reste la première.
alter table public.posts add column if not exists photos text[];
do $$
begin
  alter table public.posts add constraint posts_photos_max check (photos is null or cardinality(photos) between 1 and 3);
exception when duplicate_object then null;
end $$;

-- ─── Vues des posts ───────────────────────────────────────────────────
-- Une vue = un membre (autre que l'auteur) qui a eu le post à l'écran. Chacun compte une fois par post.
-- Le total est gardé dans posts.views ; la liste n'est lisible par personne.
alter table public.posts add column if not exists views integer not null default 0;

create table if not exists public.post_views (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_views enable row level security; -- aucune policy : seulement via mark_seen
revoke all on public.post_views from anon, authenticated;

create or replace function public.mark_seen(ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  with ins as (
    insert into public.post_views (post_id, user_id)
    select p.id, auth.uid() from public.posts p
     where p.id = any(ids[1:50]) and p.user_id <> auth.uid()
    on conflict do nothing
    returning post_id
  )
  update public.posts set views = views + 1 where id in (select post_id from ins);
end;
$$;
revoke execute on function public.mark_seen(uuid[]) from public, anon;
grant execute on function public.mark_seen(uuid[]) to authenticated;

-- ─── Vues de profil ───────────────────────────────────────────────────
-- Quand quelqu'un ouvre ton profil, il apparaît dans « Vues de profil » (une ligne par personne,
-- avec la date de sa dernière visite). Tu ne vois que qui a regardé TON profil.
create table if not exists public.profile_views (
  viewer uuid not null references public.profiles on delete cascade,
  viewed uuid not null references public.profiles on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (viewer, viewed),
  check (viewer <> viewed)
);
alter table public.profile_views enable row level security;

drop policy if exists "voir qui a vu mon profil" on public.profile_views;
create policy "voir qui a vu mon profil" on public.profile_views
  for select to authenticated using (viewed = (select auth.uid()));

revoke all on public.profile_views from anon, authenticated;
grant select on public.profile_views to authenticated;

create or replace function public.view_profile(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or target = auth.uid() then return; end if;
  insert into public.profile_views (viewer, viewed) values (auth.uid(), target)
  on conflict (viewer, viewed) do update set viewed_at = now();
end;
$$;
revoke execute on function public.view_profile(uuid) from public, anon;
grant execute on function public.view_profile(uuid) to authenticated;

do $$
begin
  begin alter publication supabase_realtime add table public.profile_views; exception when duplicate_object then null; end;
end $$;

-- ─── Abonnés / abonnements (comme TikTok) ──────────────────────────────
-- Chacun ne peut lire que ses propres relations : cette fonction donne juste les nombres pour n'importe quel profil.
-- abonnés = amis + demandes reçues ; abonnements = amis + demandes envoyées.
create or replace function public.profile_counts(target uuid)
returns table (followers int, following int)
language sql stable security definer set search_path = '' as $$
  select
    (count(*) filter (where f.addressee = target or (f.status = 'accepted' and f.requester = target)))::int,
    (count(*) filter (where f.requester = target or (f.status = 'accepted' and f.addressee = target)))::int
  from public.friendships f
  where target in (f.requester, f.addressee);
$$;
revoke execute on function public.profile_counts(uuid) from public, anon;
grant execute on function public.profile_counts(uuid) to authenticated;

-- ─── Commentaires ──────────────────────────────────────────────────────
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);
alter table public.comments enable row level security;

drop policy if exists "lire les commentaires" on public.comments;
create policy "lire les commentaires" on public.comments
  for select to authenticated using (true);

drop policy if exists "commenter" on public.comments;
create policy "commenter" on public.comments
  for insert to authenticated with check (user_id = (select auth.uid()));

-- supprimer : l'auteur du commentaire, l'auteur du post, ou l'admin
drop policy if exists "supprimer un commentaire" on public.comments;
create policy "supprimer un commentaire" on public.comments
  for delete to authenticated using (
    user_id = (select auth.uid())
    or exists (select 1 from public.posts p where p.id = post_id and p.user_id = (select auth.uid()))
    or public.is_admin()
  );

revoke all on public.comments from anon, authenticated;
grant select, insert, delete on public.comments to authenticated;
grant select on public.comments to service_role;

do $$
begin
  begin alter publication supabase_realtime add table public.comments; exception when duplicate_object then null; end;
end $$;

-- ─── Raison d'un signalement ───────────────────────────────────────────
-- fake : faux exploit ; hors_sujet : rien à voir avec l'aura. Les deux comptent pareil pour masquer un post.
alter table public.reports add column if not exists reason text not null default 'fake'
  check (reason in ('fake', 'hors_sujet'));

-- ─── Thème visible par tous ────────────────────────────────────────────
-- Le thème équipé est gardé sur le profil : les autres voient tes posts et ton profil à ta couleur.
-- Un thème payant ne s'équipe que s'il a été acheté (ou le Pack Légende) : sinon retour à « or ».
alter table public.profiles add column if not exists theme text not null default 'or';
grant update (theme) on public.profiles to authenticated;

create or replace function public.check_theme()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.theme is distinct from old.theme and new.theme <> 'or' and not exists (
    select 1 from public.purchases p
     where p.user_id = new.id and p.item in ('theme:' || new.theme, 'pack')
  ) then
    new.theme := 'or';
  end if;
  return new;
end;
$$;
drop trigger if exists on_profile_theme on public.profiles;
create trigger on_profile_theme before update of theme on public.profiles
  for each row execute function public.check_theme();

-- ─── Cadres, pseudos stylés, bannières (boutique) ──────────────────────
-- Ce que chacun a équipé, visible par tout le monde. Un objet ne s'équipe que s'il a été acheté.
alter table public.profiles add column if not exists frame text;
alter table public.profiles add column if not exists name_style text;
alter table public.profiles add column if not exists banner text;
grant update (frame, name_style, banner) on public.profiles to authenticated;

create or replace function public.check_cosmetics()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.frame is distinct from old.frame and new.frame is not null and not exists (
    select 1 from public.purchases p where p.user_id = new.id and p.item = 'frame:' || new.frame) then
    new.frame := old.frame;
  end if;
  if new.name_style is distinct from old.name_style and new.name_style is not null and not exists (
    select 1 from public.purchases p where p.user_id = new.id and p.item = 'name:' || new.name_style) then
    new.name_style := old.name_style;
  end if;
  if new.banner is distinct from old.banner and new.banner is not null and not exists (
    select 1 from public.purchases p where p.user_id = new.id and p.item = 'banner:' || new.banner) then
    new.banner := old.banner;
  end if;
  return new;
end;
$$;
drop trigger if exists on_profile_cosmetics on public.profiles;
create trigger on_profile_cosmetics before update of frame, name_style, banner on public.profiles
  for each row execute function public.check_cosmetics();

-- ─── Boost d'exploit ───────────────────────────────────────────────────
-- Payé via Stripe : le post est « à la une » dans Pour toi jusqu'à boosted_until (24 h).
-- Seule la fonction stripe-webhook le règle ; un nouveau post ne peut pas se l'attribuer.
alter table public.posts add column if not exists boosted_until timestamptz;
grant select, update (boosted_until) on public.posts to service_role;

create or replace function public.check_new_post()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.flagged := false;
  new.review_ok := false;
  new.views := 0; -- personne ne choisit son nombre de vues
  new.boosted_until := null; -- le boost ne s'obtient qu'en payant
  if exists (select 1 from unnest(coalesce(new.phashes, array[new.phash])) x
              where x is not null and public.photo_seen(x)) then
    raise exception 'PHOTO_DEJA_POSTEE';
  end if;
  return new;
end;
$$;

-- ─── Limite : 3 posts par 24 heures ────────────────────────────────────
-- Chaque publication est notée ici (même si le post est supprimé ensuite : supprimer puis
-- reposter ne redonne pas de place). Une place se libère 24 h après chaque publication.
create table if not exists public.post_log (
  user_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists post_log_user_idx on public.post_log (user_id, created_at desc);
alter table public.post_log enable row level security; -- aucune policy : seulement via les fonctions
revoke all on public.post_log from anon, authenticated;

-- combien de posts il me reste, et quand la prochaine place se libère
create or replace function public.post_quota()
returns table (posts_left int, next_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select greatest(0, 3 - count(*))::int,
         case when count(*) >= 3 then min(created_at) + interval '24 hours' end
    from (select created_at from public.post_log
           where user_id = auth.uid() and created_at > now() - interval '24 hours'
           order by created_at desc limit 3) l;
$$;
revoke execute on function public.post_quota() from public, anon;
grant execute on function public.post_quota() to authenticated;

create or replace function public.check_new_post()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.flagged := false;
  new.review_ok := false;
  new.views := 0; -- personne ne choisit son nombre de vues
  new.boosted_until := null; -- le boost ne s'obtient qu'en payant
  if (select count(*) from public.post_log
       where user_id = new.user_id and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'LIMITE_POSTS';
  end if;
  if exists (select 1 from unnest(coalesce(new.phashes, array[new.phash])) x
              where x is not null and public.photo_seen(x)) then
    raise exception 'PHOTO_DEJA_POSTEE';
  end if;
  insert into public.post_log (user_id) values (new.user_id);
  return new;
end;
$$;

-- ─── Post en plus (1,50 €) ─────────────────────────────────────────────
-- Chaque paiement Stripe « post en plus » ajoute un achat 'post:<session>' = un crédit.
-- Au-delà de 3 posts en 24 h, un crédit est utilisé (le post est noté extra) au lieu de refuser.
-- Les posts « en plus » ne prennent pas de place dans la limite des 3.
alter table public.post_log add column if not exists extra boolean not null default false;

create or replace function public.post_credits(u uuid)
returns int language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.purchases where user_id = u and item like 'post:%')::int
       - (select count(*) from public.post_log where user_id = u and extra)::int;
$$;
revoke execute on function public.post_credits(uuid) from public, anon, authenticated;

drop function if exists public.post_quota();
create function public.post_quota()
returns table (posts_left int, next_at timestamptz, credits int)
language sql stable security definer set search_path = '' as $$
  select greatest(0, 3 - count(*))::int,
         case when count(*) >= 3 then min(created_at) + interval '24 hours' end,
         public.post_credits(auth.uid())
    from (select created_at from public.post_log
           where user_id = auth.uid() and not extra and created_at > now() - interval '24 hours'
           order by created_at desc limit 3) l;
$$;
revoke execute on function public.post_quota() from public, anon;
grant execute on function public.post_quota() to authenticated;

create or replace function public.check_new_post()
returns trigger language plpgsql security definer set search_path = '' as $$
declare use_credit boolean := false;
begin
  new.flagged := false;
  new.review_ok := false;
  new.views := 0; -- personne ne choisit son nombre de vues
  new.boosted_until := null; -- le boost ne s'obtient qu'en payant
  if (select count(*) from public.post_log l
       where l.user_id = new.user_id and not l.extra and l.created_at > now() - interval '24 hours') >= 3 then
    if public.post_credits(new.user_id) > 0 then use_credit := true;
    else raise exception 'LIMITE_POSTS';
    end if;
  end if;
  if exists (select 1 from unnest(coalesce(new.phashes, array[new.phash])) x
              where x is not null and public.photo_seen(x)) then
    raise exception 'PHOTO_DEJA_POSTEE';
  end if;
  insert into public.post_log (user_id, extra) values (new.user_id, use_credit);
  return new;
end;
$$;

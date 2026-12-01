-- Email sign-in: customers who sign in by email give a delivery phone number at sign-up.
-- profiles.phone becomes the contact number (auto-filled for phone sign-ins, editable by its owner).

-- Store digits only (E.164 without "+"), the same format Supabase Auth uses for phone users.
update public.profiles set phone = regexp_replace(phone, '\D', '', 'g') where phone is not null;
alter table public.profiles
  add constraint profiles_phone_format check (phone is null or phone ~ '^[0-9]{8,15}$');

-- Owners may now update their contact phone as well as their name (role stays locked).
grant update (full_name, phone) on public.profiles to authenticated;

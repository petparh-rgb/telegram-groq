CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE TABLE public.bot_worlds(id uuid PRIMARY KEY);
CREATE TABLE public.characters(id uuid PRIMARY KEY,name text NOT NULL,age text,portrait_url text);
GRANT SELECT,UPDATE ON public.bot_worlds TO service_role;
GRANT SELECT ON public.characters TO service_role;
INSERT INTO public.bot_worlds VALUES ('10000000-0000-0000-0000-000000000001'),('10000000-0000-0000-0000-000000000002');
INSERT INTO public.characters VALUES
('20000000-0000-0000-0000-000000000001','София','27','original'),
('20000000-0000-0000-0000-000000000002','Роман','32',NULL),
('20000000-0000-0000-0000-000000000003','Макс','35',NULL),
('20000000-0000-0000-0000-000000000004','Invalid','not an age',NULL);

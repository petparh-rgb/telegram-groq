UPDATE public.characters c
SET backstory=concat_ws(E'\n\n',nullif(c.backstory,''),'Андрей Ветров и Макс давно дружат. Дружба известна городу; она сама по себе не доказывает особых условий сделки или контроля над мэрией.')
WHERE c.id='e45b1892-d41c-4fdd-a206-220d289ea1ab'::uuid
AND EXISTS (
 SELECT 1 FROM public.city_world_residents r
 WHERE r.world_id='d6fa98a8-6e95-4c4d-aee0-c7ef35d40401'::uuid AND r.character_id=c.id
)
AND strpos(coalesce(c.backstory,''),'Андрей Ветров и Макс давно дружат.')=0;

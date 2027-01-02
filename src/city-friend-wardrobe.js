export const cityFriendWardrobe=Object.freeze({
  "5cd10d42-9b81-401b-91f1-ac6c96bdaf64": Object.freeze({
    "alina-cafe":"Для кафе", "alina-gym":"Для тренировок", "alina-evening":"На вечер",
  }),
  "5a373c5e-a9c2-4b4c-88ba-1276f7cc947e": Object.freeze({
    "victoria-city":"Светлый костюм", "victoria-gym":"Для тренировок", "victoria-evening":"На вечер", "victoria-home":"Домашний образ",
  }),
});

export function defaultCityFriendLook(looks,characterId,location){
  const options=looks[characterId];
  if(!options)return null;
  const keys=Object.keys(options);
  const scope=location?.parent||location?.id;
  if(Object.hasOwn(options,"victoria-home")&&["home","homehall","homebedroom","homeliving","homekitchen","homebathroom"].includes(scope))return "victoria-home";
  if(["gym","reception","gymlounge","gymweights","gymcardio","gymstudio"].includes(scope))return keys[1];
  if(["restaurant","nightclub","stripclub"].includes(scope))return keys[2];
  return keys[0];
}

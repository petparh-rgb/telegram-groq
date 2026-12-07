// Subareas are navigable places, not evidence that an NPC visited them.
// Existing top-level city IDs and travel connections are preserved.
const zones={
  home:[["homehall","Прихожая",true],["homeliving","Гостиная",true],["homekitchen","Кухня",true],["homebedroom","Спальня",true],["homebathroom","Ванная",true],["homebalcony","Балкон",true]],
  residential:[["resyard","Двор"],["resstreet","Улица"],["reswalk","Пешеходная дорожка"],["resparking","Парковка"],["ressquare","Сквер"]],
  park:[["parkalley","Главная аллея"],["parkfountain","Фонтан"],["parklake","Пруд"],["parkbenches","Зона отдыха"],["parksport","Спортивная площадка"],["parkgarden","Сад"],["parkrestroom","Туалет",true]],
  center:[["centersquare","Городская площадь"],["centerstreet","Торговая улица"],["centerstop","Остановка"],["centerparking","Парковка"]],
  cafe:[["cafehall","Основной зал"],["cafecounter","Стойка"],["cafewindow","Столики у окна"],["cafepatio","Терраса"],["cafeprivateroom","Отдельная комната",true],["caferestroom","Туалет",true]],
  office:[["officelobby","Вестибюль"],["officework","Рабочая зона"],["officemeeting","Переговорная",true],["officebreak","Комната отдыха"],["officerestroom","Туалет",true]],
  mall:[["mallatrium","Атриум"],["mallshops","Магазины"],["mallfood","Фуд-корт"],["mallcinema","Кинотеатр"],["mallparking","Парковка"],["mallprivatelounge","Отдельная гостиная",true],["mallrestroom","Туалет",true]],
  gym:[["gymcardio","Кардиозона"],["gymweights","Силовая зона"],["gymstudio","Зал групповых занятий"],["gymchanging","Раздевалка",true],["gymshower","Душевые",true],["gymrestroom","Туалет",true]],
  restaurant:[["restlobby","Вход"],["resthall","Основной зал"],["restterrace","Терраса"],["restbar","Бар"],["restprivatehall","Закрытый зал",true],["restroom","Туалет",true]],
  waterfront:[["waterwalk","Променад"],["waterpier","Причал"],["waterview","Смотровая площадка"],["waterbenches","Скамейки"],["waterbeach","Берег"],["waterrestroom","Туалет",true]],
};
export const CITY_ZONE_GROUPS=Object.freeze(Object.fromEntries(Object.entries(zones).map(([parent,rows])=>[parent,Object.freeze(rows.map(([id,name,privateArea])=>Object.freeze({id,name,parent,private:privateArea===true,links:Object.freeze([parent])})))])));
export const CITY_SUBAREAS=Object.freeze(Object.values(CITY_ZONE_GROUPS).flat());
export function attachCityZones(locations){
  return locations.map(location=>({
    ...location,links:[...location.links,...(CITY_ZONE_GROUPS[location.id]||[]).map(z=>z.id)]
  })).concat(CITY_SUBAREAS);
}

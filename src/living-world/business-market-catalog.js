const enterprise=(id,name,locationId,price,turnover,cost,details)=>Object.freeze({
  id,name,locationId,price,turnover,cost,details,kind:"business_purchase",
});
// Independent commercial entities, not rooms or municipal buildings. The bar,
// cinema and food court are separately operated venues inside larger buildings.
export const businessMarket=Object.freeze({
  cafe:enterprise("cafe","Кафе","cafe",4_500_000,41_000,31_000,"Кафе с залом и летней площадкой."),
  bar:enterprise("bar","Бар при ресторане","restbar",6_000_000,57_000,43_000,"Самостоятельный бар с собственной кассой."),
  restaurant:enterprise("restaurant","Ресторан","restaurant",12_000_000,91_000,72_000,"Кухня, основной зал и терраса. Бар продаётся отдельно."),
  nightclub:enterprise("nightclub","Ночной клуб","nightclub",26_000_000,156_000,111_000,"Ночные мероприятия и билетная касса."),
  stripclub:enterprise("stripclub","Клуб сценических шоу 18+","stripclub",20_000_000,130_000,102_000,"Действующее заведение. Сделка не меняет состав сотрудников."),
  gym:enterprise("gym","Фитнес-клуб","gym",9_500_000,62_000,48_000,"Абонементы и персональные тренировки."),
  hotel:enterprise("hotel","Гостиница","hotel",23_000_000,148_000,117_000,"Гостиничный бизнес. Правила доступа к номерам не меняются."),
  mall:enterprise("mall","Торговый центр","mall",72_000_000,276_000,205_000,"Управляющая компания и арендные поступления. Арендаторы остаются отдельными."),
  shops:enterprise("shops","Магазины в ТЦ","mallshops",13_000_000,95_000,73_000,"Действующая торговая сеть."),
  foodcourt:enterprise("foodcourt","Фуд-корт","mallfood",8_000_000,68_000,53_000,"Оператор городского фуд-корта."),
  cinema:enterprise("cinema","Кинотеатр","mallcinema",15_000_000,102_000,82_000,"Билеты и регулярные кинопоказы."),
  florist:enterprise("florist","Цветочный бизнес · флористика",null,3_800_000,29_000,21_000,
    "Заказы на букеты и оформление. Работает на фоне, отдельной точки на карте нет."),
  "business-center":Object.freeze({...enterprise("business-center","Бизнес-центр","businesscenter",0,205_000,151_000,
    "Офисы и аренда. Здесь находится кабинет Макса."),preOwned:true}),
  bank:enterprise("bank","Городской банк","bank",95_000_000,360_000,301_000,"Муниципальный банк понёс убытки. Цена сделки не включает вложения на восстановление. Счета клиентов остаются неприкосновенными."),
  "model-agency":enterprise("model-agency","Модельное агентство «Линия»","modelagency",18_000_000,81_000,63_000,"Готовое агентство: команда, офис и действующая студия."),
  "sofia-foundation":Object.freeze({id:"sofia-foundation",name:"Благотворительный фонд «Открытые двери»",kind:"foundation_endowment",
    price:5_000_000,details:"Стартовый бюджет фонда. Отдельное здание не требуется."}),
});
export const cityBusinessListing=id=>Object.hasOwn(businessMarket,id)?businessMarket[id]:null;

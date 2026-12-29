// Fictional goods and services only. No external shops or real payments.
// Keys are stable SKUs; legacy prices are kept for existing wallet receipts.
import {isNightClubOpen} from "../night-club.js";
import {isStripClubOpen} from "../city-navigation.js";
import {ASSET_TYPES,ASSET_SERVICES} from "./property-assets.js";
import {CITY_COAST_VOUCHER} from "./vacation-config.js";
const entries=[
 ["coffee","Кофе",200,["cafe","cafecounter","cafehall","cafewindow","cafepatio","mallfood"]],
 ["meal","Обед",450,["cafe","restaurant","cafehall","cafewindow","cafepatio","resthall","restterrace","mallfood"]],
 ["groceries","Продукты",600,["mall","mallshops","online_market"]],
 ["shopping","Покупки",900,["mall","mallshops","centerstreet","online_market"]],
 ["leisure","Развлечения",350,["mall","park","waterfront","mallcinema"]],
 ["gift","Подарок",700,["mall","mallshops","centerstreet","online_market"]],
 ["tea","Чай",150,["cafe","cafecounter","cafehall","cafewindow","cafepatio","mallfood"]],
 ["dessert","Десерт",250,["cafe","cafecounter","cafehall","cafewindow","cafepatio","resthall","restaurant","mallfood"]],
 ["snack","Перекус",180,["cafe","cafecounter","mallfood","officebreak","park","waterfront"]],
 ["dinner","Ужин",850,["restaurant","resthall","restterrace"]],
 ["juice","Сок",200,["cafe","cafecounter","restaurant","restbar","clubbar","mallfood"]],
 ["club_entry","Вход в клуб",500,["nightclub","clubfoyer"]],
 ["show_entry","Билет на вечернее шоу",500,["stripclub"]],
 ["club_drink","Безалкогольный коктейль",300,["clubbar","clublounge"]],
 ["cloakroom","Гардероб",100,["clubcloakroom"]],
 ["club_table","Столик в клубе",1200,["clublounge","clubvip"]],
 ["gym_pass","Разовое посещение зала",450,["gym","reception"]],
 ["gym_month","Абонемент в зал",3000,["gym","reception","online_market"]],
 ["trainer_session","Занятие с тренером",900,["gym","reception"]],
 ["water","Питьевая вода",80,["gym","reception","gymlounge","cafe","cafecounter","mallfood","park","waterfront"]],
 ["cinema_ticket","Билет в кино",500,["mall","mallcinema"]],
 ["clothing","Одежда",1800,["mall","mallshops","centerstreet","online_market"]],
 ["shoes","Обувь",2200,["mall","mallshops","online_market"]],
 ["flowers","Цветы",700,["mallshops","centerstreet","online_market"]],
 ["cosmetics","Косметика",950,["mall","mallshops","online_market"]],
 ["household","Товары для дома",1200,["mall","mallshops","online_market"]],
 ["electronics","Электроника",3500,["mall","mallshops","online_market"]],
 ["book","Книга",500,["mallshops","centerstreet","online_market"]],
 ["transport","Проезд",100,["centerstop","resstreet"]],
 ["parking","Парковка",150,["resparking","centerparking","mallparking"]],
 ["market_goods","Товар на ярмарке",450,["center","centersquare","centerstreet"]],
 ["park_activity","Прокат инвентаря",350,["park","parksport","waterfront"]],
 ["intimate_hygiene","Средства интимной гигиены",450,["online_intimate"]],
 ["condoms","Презервативы",350,["online_intimate"]],
 ["personal_lubricant","Персональный лубрикант",500,["online_intimate"]],
 ["underwear","Нижнее бельё",1300,["online_intimate","mallshops"]],
 ["espresso","Эспрессо",160,["cafe","cafecounter","cafehall","cafewindow","cafepatio","mallfood"]],
 ["croissant","Круассан",210,["cafe","cafecounter","cafehall","cafewindow","cafepatio","mallfood"]],
 ["brunch","Бранч",690,["cafe","cafehall","cafewindow","cafepatio"]],
 ["pasta","Паста",720,["restaurant","resthall","restterrace"]],
 ["dinner_for_two","Ужин на двоих",1750,["restaurant","resthall","restterrace"]],
 ["cafe_table","Столик в кафе",320,["cafe","cafecounter","cafehall","cafewindow","cafepatio"]],
 ["restaurant_table","Столик в ресторане",600,["restaurant","resthall","restterrace"]],
 ["cinema_for_two","Два билета в кино",900,["mall","mallcinema"]],
 ["bike_rental","Прокат велосипеда",480,["park","parksport","waterfront"]],
 ["photo_session","Фотосессия на прогулке",850,["park","waterfront","centerstreet"]],
 ["flowers_order","Авторский букет",1250,["mallshops","centerstreet","online_market"],"goods"],
 ["chocolate_box","Коробка шоколада",480,["cafe","cafecounter","mall","mallshops","online_market"],"goods"],
 ["fruit_basket","Корзина фруктов",560,["mall","mallshops","online_market"],"goods"],
 ["notebook","Блокнот",350,["mall","mallshops","centerstreet","online_market"],"goods"],
 ["bracelet","Браслет",1550,["mall","mallshops","online_market"],"goods"],
 ["board_game","Настольная игра",1100,["mall","mallshops","online_market"],"goods"],
 ["scented_candle","Ароматическая свеча",620,["mall","mallshops","online_market"],"goods"],
 ["weekend_bag","Дорожная сумка",2300,["mall","mallshops","online_market"],"goods"],
 ["gift_coffee_set","Набор кофе",780,["mallshops","online_market"],"goods"],
 ["gift_tea_set","Чайный набор",920,["mallshops","online_market"],"goods"],
 ["gift_photo_album","Фотоальбом",880,["mallshops","centerstreet","online_market"],"goods"],
 ["gift_silk_scarf","Шёлковый платок",2400,["mallshops","online_market"],"goods"],
 ["gift_perfume_set","Парфюмерный набор",3300,["mallshops","online_market"],"goods"],
 ["gift_earrings","Серебряные серьги",3200,["mallshops","online_market"],"goods"],
 ["gift_watch","Наручные часы",4600,["mallshops","online_market"],"goods"],
 ["gift_headphones","Беспроводные наушники",4300,["mall","mallshops","online_market"],"goods"],
 ["gift_instant_camera","Камера моментальной печати",5600,["mallshops","online_market"],"goods"],
 ["vibrator","Вибратор",2500,["mallshops","online_market"],"goods"],
 ["dildo","Фаллоимитатор",1800,["mallshops","online_market"],"goods"],
 ["handcuffs","Наручники",1200,["mallshops","online_market"],"goods"],
 ["blindfold","Повязка на глаза",600,["mallshops","online_market"],"goods"],
 ["lingerie_set","Комплект белья",3500,["mallshops","online_market"],"goods"],
 ["butt_plug","Анальная пробка",1500,["mallshops","online_market"],"goods"],
 ["whip","Плётка",900,["mallshops","online_market"],"goods"],
 ["collar","Ошейник",800,["mallshops","online_market"],"goods"],
 ["lube","Смазка",400,["mallshops","online_market"],"goods"],
 ["condoms","Презервативы",300,["mallshops","online_market"],"goods"],
 ["strap_on","Страпон",2800,["mallshops","online_market"],"goods"],
 ["nipple_clamps","Зажимы для сосков",700,["mallshops","online_market"],"goods"],
 [CITY_COAST_VOUCHER,"Путёвка на побережье · 1 игровой день",3500,["mallshops","online_market"],"goods"],
 ["gift_potted_plant","Комнатное растение",650,["mallshops","centerstreet","online_market"],"goods"],
 ["delivery","Доставка заказа",150,["online_market","online_intimate"]],
 ...Object.entries(ASSET_TYPES).map(([id,a])=>[id,a.name,a.price,[a.kind==="car"?"online_auto":"online_property"]]),
 ["car_service","Обслуживание автомобиля",ASSET_SERVICES.car_service,["online_auto"]],
 ["property_service","Содержание недвижимости",ASSET_SERVICES.property_service,["online_property"]]
];
export const ONLINE_STORES=Object.freeze(["online_market","online_intimate","online_auto","online_property"]);
const legacyGoods=new Set(["groceries","shopping","gift","clothing","shoes","flowers","cosmetics","household","electronics","book","market_goods","intimate_hygiene","condoms","personal_lubricant","underwear"]);
export const CITY_CATALOG=Object.freeze(Object.fromEntries(entries.map(([id,name,price,locations,kind])=>[id,Object.freeze({id,name,price,kind:kind??(legacyGoods.has(id)?"goods":Object.hasOwn(ASSET_TYPES,id)?"asset":"service"),locations:Object.freeze(locations),adultOnly:(locations.includes("online_intimate")&&id!=="delivery")||locations.includes("stripclub")})])));
export const CITY_PRICE_LIST=Object.freeze(Object.fromEntries(entries.map(([id,,price])=>[id,price])));
export const CITY_VENUES=Object.freeze(Object.fromEntries(entries.map(([id,,,locations])=>[id,Object.freeze(locations)])));
export function isOnlineStore(id){return ONLINE_STORES.includes(id);}
const clubPlaces=new Set(["nightclub","clubfoyer","clubbar","clublounge","clubvip","clubcloakroom"]);
export function catalogPurchaseAllowed(sku,locationId,cityMs,{adult=false}={}){
 if(!Object.hasOwn(CITY_CATALOG,sku)||!Number.isSafeInteger(cityMs)||cityMs<0||cityMs>8640000000000000)return false;
 const item=CITY_CATALOG[sku];
 return item.locations.includes(locationId)&&(!item.adultOnly||adult===true)&&(!clubPlaces.has(locationId)||isNightClubOpen(new Date(cityMs)))&&(locationId!=="stripclub"||isStripClubOpen(new Date(cityMs)));
}
export function readStoreCatalog(locationId,{adult=false}={}){
 return Object.values(CITY_CATALOG).filter(item=>item.locations.includes(locationId)&&(!item.adultOnly||adult===true));
}

// The phone gift counter is a distinct, immediate fulfillment channel.
// Legacy online baskets still keep their own delivery status and prices.
export function cityInstantGiftStore(sku){
 const item=Object.hasOwn(CITY_CATALOG,sku)?CITY_CATALOG[sku]:null;
 if(!item||item.adultOnly||sku===CITY_COAST_VOUCHER)return null;
 if(item.kind==="goods"&&item.locations.includes("online_market"))return "online_market";
 if(item.kind==="asset"&&item.locations.includes("online_auto"))return "online_auto";
 if(item.kind==="asset"&&item.locations.includes("online_property"))return "online_property";
 return null;
}

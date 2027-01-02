import {existsSync} from "node:fs";
import {citySofiaId} from "./city-sofia-wardrobe.js";
import {cityClockPending,readCityClock} from "./city-clock.js";
import {readSofiaPhotoInterest,sofiaPublishedPhotoId} from "./city-sofia-social-influence.js";

const H=3600000, MIN=60000, DAY=24*H, MAX=64;
const canStamp=n=>Number.isSafeInteger(n)&&n>=0&&n<=8640000000000000;
const draft=(mature,topic,title,text)=>Object.freeze({mature,topic,title,text,draft:true});
const newEditorial=(mature,topic,title,text,locations)=>Object.freeze({...draft(mature,topic,title,text),newEditorial:true,locations:Object.freeze(locations)});
const outfit=(mature,topic,title,text,look,locations)=>Object.freeze({mature,topic,title,text,look:"wardrobe-"+look,locations:Object.freeze(locations)});
const savedLook=(mature,topic,title,text,look)=>Object.freeze({mature,topic,title,text,look:"wardrobe-"+look,editorial:true});
const locationPhoto=(mature,topic,title,text,media,locations,outfitId=null)=>Object.freeze({mature,topic,title,text,media,outfitId,locations:Object.freeze(locations)});
const photos=Object.freeze({
 "sofia-vacation-beach":Object.freeze({mature:false,topic:"waterfront",title:"У самой воды",text:"Сняла сандалии ещё у тропинки. Дальше только тёплый песок, ветер и море.",editorial:true}),
 "sofia-location-gym":locationPhoto(false,"gym","Между подходами","Моя любимая часть тренировки: когда подход закончился, а следующий ещё не начался.","gym",["gym","gymweights"],"v2-sport-black"),
 "sofia-location-cafe":locationPhoto(false,"cafe","Серый и кофе","Серая погода, серый комплект. Хорошо, что кофе хотя бы не серый.","cafe",["cafe","cafehall","cafecounter","cafewindow"],"v2-everyday-grey-terrace"),
 "sofia-location-park":locationPhoto(false,"park","Ещё один круг","Собиралась только забрать кофе. В итоге обошла парк, пока он не остыл.","park",["park","parkmain","parkalley","parkpond"]),
 "sofia-location-restaurant":locationPhoto(false,"restaurant","Когда свет попал на золото","Днём это просто чёрное платье. При таком свете первой замечаешь застёжку.","restaurant",["restaurant","resthall"],"v2-evening-jazz"),
 "sofia-location-mesh":locationPhoto(true,"fashion-night","Не только спереди","Хорошо, что всё-таки сняли со спины. Спереди самое интересное не видно.","mesh",["restaurant","resthall"],"v2-evening-mesh"),
 "sofia-editorial-gallery-blue":newEditorial(false,"shopping","Голубой вместо чёрного","На этом кадре мне больше всего нравится холодный свет. Чёрный костюм в нём смотрелся бы совсем иначе.",["center","mall","mallhall"]),
 "sofia-editorial-flowers-suede":newEditorial(false,"shopping","Пока выбирала цветы","Зашла бы за белыми, а в итоге выбрала розовые. С цветами у меня примерно как с одеждой: на месте всё решается иначе.",["mallshops","center"]),
 "sofia-editorial-park-riding":newEditorial(false,"park","Шнурки и кофе","Те самые ботинки, в которых можно долго гулять. Правда, сначала их приходится нормально зашнуровать.",["park","parkmain","parkalley","parkpond"]),
 "sofia-gym-hot":locationPhoto(true,"gym","После тренировки","Хорошо себя чувствую.","sofia-gym-hot",["gym"],"v2-gym"),
  "sofia-club-toilet":locationPhoto(true,"nightclub","В туалете клуба","Ночь, свет и никуда не торопиться.","sofia-club-toilet",["nightclub","clubrestroom"],"v2-club"),
  "sofia-club-mirror":locationPhoto(true,"nightclub","У зеркала","Просто стою и смотрю.","sofia-club-mirror",["nightclub","clubrestroom"],"v2-club"),
  "sofia-club-stall":locationPhoto(true,"nightclub","В кабинке","Ночь в клубе.","sofia-club-stall",["nightclub","clubrestroom"],"v2-club"),
  "sofia-club-dance":locationPhoto(true,"nightclub","На танцполе","Ночь, музыка и близко.","sofia-club-dance",["nightclub"],"v2-club"),
  "sofia-club-dance-2":locationPhoto(true,"nightclub","Танцую","Просто танцую.","sofia-club-dance-2",["nightclub"],"v2-club"),
  "sofia-club-bent":locationPhoto(true,"nightclub","На танцполе","Ночь.","sofia-club-bent",["nightclub"],"v2-club"),
  "sofia-gym-roman":locationPhoto(true,"gym","С тренером","После тренировки.","sofia-gym-roman",["gym"],"v2-gym"),
  "sofia-gym-bend":locationPhoto(true,"gym","Растяжка","С тренером.","sofia-gym-bend",["gym"],"v2-gym"),
    "sofia-hot-1":locationPhoto(true,"home","Дома","Просто дома.","sofia-hot-1",["home"],"v2-hot"),
    "sofia-hot-2":locationPhoto(true,"home","Вечер","Тихий вечер.","sofia-hot-2",["home"],"v2-hot"),
    "sofia-hot-3":locationPhoto(true,"home","У окна","Ночь.","sofia-hot-3",["home"],"v2-hot"),
    "sofia-hot-4":locationPhoto(true,"home","На диване","Отдыхаю.","sofia-hot-4",["home"],"v2-hot"),
    "sofia-hot-5":locationPhoto(true,"home","В ванной","После душа.","sofia-hot-5",["home"],"v2-hot"),
    "sofia-hot-6":locationPhoto(true,"home","На балконе","Ночной воздух.","sofia-hot-6",["home"],"v2-hot"),
    "sofia-hot-7":locationPhoto(true,"home","На кровати","Поздно.","sofia-hot-7",["home"],"v2-hot"),
    "sofia-sexy-1":locationPhoto(true,"home","Со спины","Просто стою.","sofia-sexy-1",["home"],"v2-sexy"),
    "sofia-sexy-2":locationPhoto(true,"home","На кровати","Вечер.","sofia-sexy-2",["home"],"v2-sexy"),
    "sofia-sexy-3":locationPhoto(true,"home","В гостиной","Дома.","sofia-sexy-3",["home"],"v2-sexy"),
    "sofia-sexy-4":locationPhoto(true,"home","На балконе","Ночь.","sofia-sexy-4",["home"],"v2-sexy"),
    "sofia-sexy-5":locationPhoto(true,"home","У окна","Поздно.","sofia-sexy-5",["home"],"v2-sexy"),
    "sofia-vlad-car":locationPhoto(true,"car","С Владом","Ночь.","sofia-vlad-car",["car"],"v2-affair"),
    "sofia-dmitry-office":locationPhoto(true,"office","С Дмитрием","После работы.","sofia-dmitry-office",["office"],"v2-affair"),
    "sofia-dmitry-bed":locationPhoto(true,"home","Дома с Дмитрием","Вечер.","sofia-dmitry-bed",["home"],"v2-affair"),
    "sofia-porn-1":locationPhoto(true,"home","На кровати","Поздно.","sofia-porn-1",["home"],"v2-porn"),
    "sofia-porn-2":locationPhoto(true,"home","На коленях","Дома.","sofia-porn-2",["home"],"v2-porn"),
    "sofia-porn-3":locationPhoto(true,"home","На четвереньках","Дома.","sofia-porn-3",["home"],"v2-porn"),
    "sofia-porn-4":locationPhoto(true,"home","На коленях","Смотрю вверх.","sofia-porn-4",["home"],"v2-porn"),
    "sofia-lingerie-black":locationPhoto(true,"home","Чёрное бельё","Вечер дома.","sofia-lingerie-black",["home"],"v2-lingerie"),
    "sofia-lingerie-red":locationPhoto(true,"home","Красное бельё","На кровати.","sofia-lingerie-red",["home"],"v2-lingerie"),
    "sofia-lingerie-white":locationPhoto(true,"home","Белое бельё","Утро.","sofia-lingerie-white",["home"],"v2-lingerie"),
    "sofia-behind-black":locationPhoto(true,"home","Со спины чёрное","Раком.","sofia-behind-black",["home"],"v2-behind"),
    "sofia-behind-red":locationPhoto(true,"home","Со спины красное","Нагнулась.","sofia-behind-red",["home"],"v2-behind"),
    "sofia-behind-white":locationPhoto(true,"home","Со спины белое","Лежу.","sofia-behind-white",["home"],"v2-behind"),
    "sofia-art-black":locationPhoto(true,"home","Арт чёрное","Цифровое искусство.","sofia-art-black",["home"],"v2-art"),
    "sofia-art-micro":locationPhoto(true,"home","Арт микро","Минимализм.","sofia-art-micro",["home"],"v2-art"),
    "sofia-art-digital1":locationPhoto(true,"home","Арт 1","Яркие цвета.","sofia-art-digital1",["home"],"v2-art"),
    "sofia-art-digital2":locationPhoto(true,"home","Арт 2","Мягкий свет.","sofia-art-digital2",["home"],"v2-art"),
    "sofia-bedroom-black":locationPhoto(true,"home","Спальня чёрное","Вечер в спальне.","sofia-bedroom-black",["home"],"v2-bedroom"),
    "sofia-bedroom-red":locationPhoto(true,"home","Спальня красное","На кровати.","sofia-bedroom-red",["home"],"v2-bedroom"),
    "sofia-bedroom-pink":locationPhoto(true,"home","Спальня розовое","Утро.","sofia-bedroom-pink",["home"],"v2-bedroom"),
    "sofia-bedroom-dress":locationPhoto(true,"home","Спальня платье","Ночь.","sofia-bedroom-dress",["home"],"v2-bedroom"),
    "sofia-face-pink":locationPhoto(true,"home","София розовое","В спальне.","sofia-face-pink",["home"],"v2-face"),
    "sofia-face-black":locationPhoto(true,"home","София чёрное","Вечер.","sofia-face-black",["home"],"v2-face"),
    "sofia-face-white":locationPhoto(true,"home","София белое","Утро.","sofia-face-white",["home"],"v2-face"),
    "sofia-face-red":locationPhoto(true,"home","София красное","На диване.","sofia-face-red",["home"],"v2-face"),
    "sofia-hot-black":locationPhoto(true,"home","В спальне чёрное","Вечер в спальне. Шлюшка.","sofia-hot-black",["home","homebedroom"],"v2-hot"),
    "sofia-hot-red":locationPhoto(true,"home","В спальне красное","На коленях в спальне.","sofia-hot-red",["home","homebedroom"],"v2-hot"),
    "sofia-hot-white":locationPhoto(true,"home","В спальне белое","На кровати. Горячая.","sofia-hot-white",["home","homebedroom"],"v2-hot"),
    "sofia-big-ass":locationPhoto(true,"home","Большая жопа","Как 1syuzi. Красные трусики.","sofia-big-ass",["home","homebedroom"],"v2-hot"),
    "sofia-1syuzi-1":locationPhoto(true,"home","1syuzi 1","Фигура как у 1syuzi. Красные трусики.","sofia-1syuzi-1",["home","homebedroom"],"v2-hot"),
    "sofia-1syuzi-2":locationPhoto(true,"home","1syuzi 2","Большая жопа. Нагнулась.","sofia-1syuzi-2",["home","homebedroom"],"v2-hot"),
    "sofia-fit-1":locationPhoto(true,"home","Фитнес 1","Фитоняшка. Спортивная.","sofia-fit-1",["home","gym"],"v2-fit"),
    "sofia-fit-2":locationPhoto(true,"home","Фитнес 2","В зале. Подтянутая.","sofia-fit-2",["home","gym"],"v2-fit"),
    "sofia-fit-3":locationPhoto(true,"home","Фитнес 3","Со спины. Спортивная жопа.","sofia-fit-3",["home","gym"],"v2-fit"),
    "sofia-natural-1":locationPhoto(true,"home","Натуральная 1","Белая рубашка. На кровати.","sofia-natural-1",["home","homebedroom"],"v2-natural"),
    "sofia-natural-2":locationPhoto(true,"home","Натуральная 2","Утро. Белая рубашка.","sofia-natural-2",["home","homebedroom"],"v2-natural"),
    "sofia-natural-3":locationPhoto(true,"home","Натуральная 3","Сижу. Белая блузка.","sofia-natural-3",["home","homebedroom"],"v2-natural"),
    "sofia-desc-1":locationPhoto(true,"home","Описание 1","Красный топ. Песочные часы.","sofia-desc-1",["home","homebedroom"],"v2-desc"),
    "sofia-desc-2":locationPhoto(true,"home","Описание 2","Белая рубашка. На кровати.","sofia-desc-2",["home","homebedroom"],"v2-desc"),
    "sofia-desc-3":locationPhoto(true,"home","Описание 3","Чёрное платье. Стою.","sofia-desc-3",["home","homebedroom"],"v2-desc"),
    "sofia-desc-4":locationPhoto(true,"home","Описание 4","Розовый топ. Сижу.","sofia-desc-4",["home","homebedroom"],"v2-desc"),
    "sofia-shower-cream":locationPhoto(true,"home","Душ с кремом","В душе. Белый крем на лице.","sofia-shower-cream",["home","shower"],"v2-cream"),
    "sofia-1syuzi-style1":locationPhoto(true,"home","Стиль 1syuzi 1","Белый топ. Чёрные шорты.","sofia-1syuzi-style1",["home"],"v2-style"),
    "sofia-1syuzi-style2":locationPhoto(true,"home","Стиль 1syuzi 2","Чёрное платье. Со спины.","sofia-1syuzi-style2",["home"],"v2-style"),
    "sofia-1syuzi-style3":locationPhoto(true,"home","Стиль 1syuzi 3","Бежевое платье.","sofia-1syuzi-style3",["home"],"v2-style"),
    "sofia-1syuzi-style4":locationPhoto(true,"home","Стиль 1syuzi 4","Красное мини.","sofia-1syuzi-style4",["home"],"v2-style"),
    "sofia-yacht-green1":locationPhoto(true,"home","Яхта зелёное 1","На яхте. Зелёное платье.","sofia-yacht-green1",["home","yacht"],"v2-yacht"),
    "sofia-yacht-green2":locationPhoto(true,"home","Яхта зелёное 2","На яхте. Смотрю на воду.","sofia-yacht-green2",["home","yacht"],"v2-yacht"),
    "sofia-plaid1":locationPhoto(true,"home","Клетка 1","Клетчатая рубашка. Белые шорты.","sofia-plaid1",["home"],"v2-plaid"),
    "sofia-plaid2":locationPhoto(true,"home","Клетка 2","Оверсайз рубашка.","sofia-plaid2",["home"],"v2-plaid"),
    "sofia-faceswap-yacht":locationPhoto(true,"home","Яхта faceswap","На яхте. Зелёное бикини. Лицо Софии.","sofia-faceswap-yacht",["home","yacht"],"v2-faceswap"),
    "sofia-faceswap-plaid":locationPhoto(true,"home","Клетка faceswap","Клетчатая рубашка. Лицо Софии.","sofia-faceswap-plaid",["home"],"v2-faceswap"),
    "sofia-hot-lingerie":locationPhoto(true,"home","Горячее бельё","Чёрное бельё. На кровати.","sofia-hot-lingerie",["home","homebedroom"],"v2-hot"),
    "sofia-hot-thong":locationPhoto(true,"home","Горячие стринги","Раком. Со спины.","sofia-hot-thong",["home","homebedroom"],"v2-hot"),
    "sofia-hot-red":locationPhoto(true,"home","Горячее красное","Красное микро бикини. На коленях.","sofia-hot-red",["home","homebedroom"],"v2-hot"),
    "sofia-art-sheer":locationPhoto(true,"home","Арт прозрачное","Художественный стиль. Прозрачное бельё.","sofia-art-sheer",["home","homebedroom"],"v2-art"),
    "sofia-art-black":locationPhoto(true,"home","Арт чёрное","Художественный стиль. Чёрное кружево.","sofia-art-black",["home","homebedroom"],"v2-art"),
    "sofia-art-red":locationPhoto(true,"home","Арт красное","Художественный стиль. Красное бельё.","sofia-art-red",["home","homebedroom"],"v2-art"),
    "sofia-vip-kneel1":locationPhoto(true,"home","VIP на коленях 1","В VIP зоне. На коленях.","sofia-vip-kneel1",["home","stripclubvip"],"v2-vip"),
    "sofia-vip-kneel2":locationPhoto(true,"home","VIP на коленях 2","В VIP комнате. Сосу.","sofia-vip-kneel2",["home","stripclubvip"],"v2-vip"),
    "sofia-bed-sensual":locationPhoto(true,"home","На кровати","Лежу. Глаза закрыты. Чувственная.","sofia-bed-sensual",["home","homebedroom"],"v2-bed"),
    "sofia-bed-lace":locationPhoto(true,"home","На кровати кружево","Чёрное кружево. Глаза закрыты.","sofia-bed-lace",["home","homebedroom"],"v2-bed"),
    "sofia-kneel-suggest1":locationPhoto(true,"home","На коленях намёк 1","На коленях. Смотрю вверх.","sofia-kneel-suggest1",["home","homebedroom"],"v2-suggest"),
    "sofia-kneel-suggest2":locationPhoto(true,"home","На коленях намёк 2","На коленях. Голова наклонена.","sofia-kneel-suggest2",["home","homebedroom"],"v2-suggest"),
    "sofia-victoria-bed1":locationPhoto(true,"home","Спальня Виктория 1","С Викторией. На кровати.","sofia-victoria-bed1",["home","homebedroom"],"v2-victoria"),
    "sofia-victoria-bed2":locationPhoto(true,"home","Спальня Виктория 2","С Викторией. Близко.","sofia-victoria-bed2",["home","homebedroom"],"v2-victoria"),
    "sofia-thighs1":locationPhoto(true,"home","Ляжки 1","Крупный план ляжек. Короткая юбка.","sofia-thighs1",["home"],"v2-thighs"),
    "sofia-thighs2":locationPhoto(true,"home","Ляжки 2","Мини платье. Ляжки видны.","sofia-thighs2",["home"],"v2-thighs"),
    "sofia-thighs-real1":locationPhoto(true,"home","Ляжки реал 1","Реалистичные. Джинсовая юбка.","sofia-thighs-real1",["home"],"v2-real"),
    "sofia-thighs-real2":locationPhoto(true,"home","Ляжки реал 2","Реалистичные. Мини платье.","sofia-thighs-real2",["home"],"v2-real"),
    "sofia-thighs-ref1":locationPhoto(true,"home","Ляжки реф 1","С референса. Мини платье.","sofia-thighs-ref1",["home"],"v2-ref"),
    "sofia-thighs-ref2":locationPhoto(true,"home","Ляжки реф 2","С референса. Короткая юбка.","sofia-thighs-ref2",["home"],"v2-ref"),
    "sofia-thighs-ref3":locationPhoto(true,"home","Ляжки реф 3","С референса. Джинсовые шорты.","sofia-thighs-ref3",["home"],"v2-ref"),
    "sofia-thighs-good1":locationPhoto(true,"home","Ляжки норм 1","Джинсовые шорты. На диване.","sofia-thighs-good1",["home"],"v2-good"),
    "sofia-thighs-good2":locationPhoto(true,"home","Ляжки норм 2","Джинсовая юбка. Стоит.","sofia-thighs-good2",["home"],"v2-good"),
    "sofia-thighs-good3":locationPhoto(true,"home","Ляжки норм 3","Обтягивающие шорты.","sofia-thighs-good3",["home"],"v2-good"),
    "sofia-bedroom-scene1":locationPhoto(true,"home","Спальня сцена 1","Две на кровати. Спальня.","sofia-bedroom-scene1",["home","homebedroom"],"v2-scene"),
    "sofia-tender-kiss":locationPhoto(true,"home","Нежный поцелуй","С Викторией. Нежно.","sofia-tender-kiss",["home","homebedroom"],"v2-tender"),
    "sofia-victoria-tender":locationPhoto(true,"home","Виктория нежно","София и Виктория. Блондинка. Нежный поцелуй.","sofia-victoria-tender",["home","homebedroom"],"v2-victoria"),
    "victoria-blonde":locationPhoto(true,"home","Виктория","Блондинка. Хвост. Бежевый костюм.","victoria-blonde",["home"],"v2-victoria"),
    "sofia-victoria-69-1":locationPhoto(true,"home","69 поза 1","София и Виктория. Интимная поза.","sofia-victoria-69-1",["home","homebedroom"],"v2-69"),
    "sofia-victoria-69-2":locationPhoto(true,"home","69 поза 2","София и Виктория. На кровати.","sofia-victoria-69-2",["home","homebedroom"],"v2-69"),
    "victoria-gentle1":locationPhoto(true,"home","Виктория нежная 1","В халате. Нежная.","victoria-gentle1",["home","homebedroom"],"v2-victoria"),
    "victoria-gentle2":locationPhoto(true,"home","Виктория нежная 2","В платье. Нежная.","victoria-gentle2",["home"],"v2-victoria"),
    "victoria-revealing1":locationPhoto(true,"home","Виктория откровенная 1","Обтягивающее платье.","victoria-revealing1",["home","homebedroom"],"v2-victoria"),
    "victoria-revealing2":locationPhoto(true,"home","Виктория откровенная 2","Облегающее платье.","victoria-revealing2",["home"],"v2-victoria"),
    "victoria-young1":locationPhoto(true,"home","Виктория молодая 1","20 лет. Лицо Лизы Василенко.","victoria-young1",["home"],"v2-victoria"),
    "victoria-young2":locationPhoto(true,"home","Виктория молодая 2","20 лет. Молодое лицо.","victoria-young2",["home"],"v2-victoria"),
    "victoria-liza1":locationPhoto(true,"home","Виктория Лиза 1","Лицо Лизы Василенко.","victoria-liza1",["home"],"v2-victoria"),
    "victoria-liza2":locationPhoto(true,"home","Виктория Лиза 2","Похожа на Лизу.","victoria-liza2",["home"],"v2-victoria"),
    "victoria-smile":locationPhoto(true,"home","Виктория улыбка","Улыбается тепло.","victoria-smile",["home"],"v2-victoria"),
    "victoria-thoughtful":locationPhoto(true,"home","Виктория задумчивая","Смотрит в сторону.","victoria-thoughtful",["home"],"v2-victoria"),
    "victoria-bedroom":locationPhoto(true,"home","Виктория спальня","Одна в спальне. В халате.","victoria-bedroom",["home","homebedroom"],"v2-victoria"),
    "victoria-sofia-bed":locationPhoto(true,"home","Виктория София","С Софией на кровати.","victoria-sofia-bed",["home","homebedroom"],"v2-victoria"),
    "victoria-shower":locationPhoto(true,"home","Виктория душ","В душе. В полотенце.","victoria-shower",["home","homebath"],"v2-victoria"),
    "victoria-kitchen":locationPhoto(true,"home","Виктория кухня","На кухне. Готовит.","victoria-kitchen",["home","homekitchen"],"v2-victoria"),
    "victoria-normal1":locationPhoto(true,"home","Виктория нормальная 1","Нейтральное выражение.","victoria-normal1",["home"],"v2-victoria"),
    "victoria-normal2":locationPhoto(true,"home","Виктория нормальная 2","Спокойная. Лёгкая улыбка.","victoria-normal2",["home"],"v2-victoria"),
    "victoria-laugh":locationPhoto(true,"home","Виктория смеётся","Смеётся. На улице.","victoria-laugh",["park"],"v2-victoria"),
    "victoria-shy":locationPhoto(true,"home","Виктория стеснительная","Смотрит вниз. В свитере.","victoria-shy",["home"],"v2-victoria"),
    "victoria-profile":locationPhoto(true,"home","Виктория профиль","Профиль. В пальто. Город.","victoria-profile",["street"],"v2-victoria"),
    "victoria-coffee":locationPhoto(true,"home","Виктория кофе","С телефоном. В кафе.","victoria-coffee",["cafe"],"v2-victoria"),
    "victoria-bed-alone":locationPhoto(true,"home","Виктория спальня одна","Одна на кровати. В халате.","victoria-bed-alone",["home","homebedroom"],"v2-victoria"),
    "victoria-sofia-together":locationPhoto(true,"home","Виктория София вместе","С Софией на кровати.","victoria-sofia-together",["home","homebedroom"],"v2-victoria"),
    "victoria-bathroom":locationPhoto(true,"home","Виктория ванна","В ванной. В халате.","victoria-bathroom",["home","homebath"],"v2-victoria"),
    "victoria-kitchen-new":locationPhoto(true,"home","Виктория кухня новая","На кухне. Готовит.","victoria-kitchen-new",["home","homekitchen"],"v2-victoria"),
    "victoria-natural1":locationPhoto(true,"home","Виктория естественная 1","Естественное выражение.","victoria-natural1",["home"],"v2-victoria"),
    "victoria-natural2":locationPhoto(true,"home","Виктория естественная 2","Спокойная. Естественная.","victoria-natural2",["home"],"v2-victoria"),
    "victoria-fullbody1":locationPhoto(true,"home","Виктория полный рост 1","В спальне. В халате. Полный рост.","victoria-fullbody1",["home","homebedroom"],"v2-victoria"),
    "victoria-fullbody2":locationPhoto(true,"home","Виктория полный рост 2","В спальне. В платье. Полный рост.","victoria-fullbody2",["home","homebedroom"],"v2-victoria"),
    "victoria-fuller1":locationPhoto(true,"home","Виктория полнее 1","Грудь побольше. В спальне.","victoria-fuller1",["home","homebedroom"],"v2-victoria"),
    "victoria-fuller2":locationPhoto(true,"home","Виктория полнее 2","Естественнее. В платье.","victoria-fuller2",["home","homebedroom"],"v2-victoria"),
    "victoria-shorts1":locationPhoto(true,"home","Виктория шорты 1","Короткие шорты. В спальне.","victoria-shorts1",["home","homebedroom"],"v2-victoria"),
    "victoria-shorts2":locationPhoto(true,"home","Виктория шорты 2","Очень короткие шорты.","victoria-shorts2",["home","homebedroom"],"v2-victoria"),
    "victoria-back":locationPhoto(true,"home","Виктория спина","Спиной. Шорты. Попа видна.","victoria-back",["home","homebedroom"],"v2-victoria"),
    "victoria-sit":locationPhoto(true,"home","Виктория сидит","Сидит на кровати. Шорты.","victoria-sit",["home","homebedroom"],"v2-victoria"),
    "sofia-victoria-intimate1":locationPhoto(true,"home","София Виктория интим 1","На кровати. Близко.","sofia-victoria-intimate1",["home","homebedroom"],"v2-victoria"),
    "sofia-victoria-intimate2":locationPhoto(true,"home","София Виктория интим 2","Сидят близко. Шорты.","sofia-victoria-intimate2",["home","homebedroom"],"v2-victoria"),
    
    "sofia-shower":locationPhoto(true,"home","В душе","Мокрая.","sofia-shower",["home","shower"],"v2-shower"),
    "sofia-bath":locationPhoto(true,"home","В ванной","Пена.","sofia-bath",["home","bath"],"v2-bath"),
    "sofia-balcony":locationPhoto(true,"home","На балконе","Ночь. Город.","sofia-balcony",["home","balcony"],"v2-balcony"),
    "sofia-morning":locationPhoto(true,"home","Утро после","Растрёпанная.","sofia-morning",["home","homebedroom"],"v2-morning"),
    "sofia-porn-5":locationPhoto(true,"home","На диване","Нагнулась.","sofia-porn-5",["home"],"v2-porn"),
    "sofia-porn-6":locationPhoto(true,"home","На кровати","Ноги врозь.","sofia-porn-6",["home"],"v2-porn"),
    "sofia-group-alt":locationPhoto(true,"home","С друзьями","Вечер дома.","sofia-group-alt",["home"],"v2-alt"),
    "sofia-after-alt":locationPhoto(true,"home","После","Отдыхаю.","sofia-after-alt",["home"],"v2-alt"),
    "sofia-shower-alt":locationPhoto(true,"home","После душа","Дома.","sofia-shower-alt",["home"],"v2-soft"),
    "sofia-group-soft":locationPhoto(true,"home","С друзьями","Вечер.","sofia-group-soft",["home"],"v2-soft"),
    "sofia-gym-solo":locationPhoto(true,"gym","В зале","Тренировка.","sofia-gym-solo",["gym"],"v2-soft"),
    "sofia-balcony-night":locationPhoto(true,"home","На балконе","Ночь и город.","sofia-balcony-night",["home"],"v2-max"),
    "sofia-hotel":locationPhoto(true,"hotel","В отеле","Номер на ночь.","sofia-hotel",["hotel"],"v2-max"),
    "sofia-vip":locationPhoto(true,"nightclub","В VIP","Ночь в клубе.","sofia-vip",["nightclub"],"v2-max"),
    "sofia-car-night":locationPhoto(true,"car","В машине","Ночная поездка.","sofia-car-night",["car"],"v2-max"),
    "sofia-window-night":locationPhoto(true,"home","У окна","Город не спит.","sofia-window-night",["home"],"v2-max"),
    "sofia-elevator":locationPhoto(true,"elevator","В лифте","Между этажами.","sofia-elevator",["elevator"],"v2-variety"),
    "sofia-rooftop":locationPhoto(true,"rooftop","На крыше","Ночь.","sofia-rooftop",["rooftop"],"v2-variety"),
    "sofia-kitchen":locationPhoto(true,"home","На кухне","Дома.","sofia-kitchen",["home"],"v2-variety"),
    "sofia-lesbian":locationPhoto(true,"home","С подругой","Вечер вдвоём.","sofia-lesbian",["home"],"v2-lesbian"),
    "sofia-penthouse":locationPhoto(true,"penthouse","В пентхаусе","Ночь над городом.","sofia-penthouse",["penthouse"],"v2-fantasy"),
    "sofia-jet":locationPhoto(true,"jet","В самолёте","Частный рейс.","sofia-jet",["jet"],"v2-fantasy"),
    "sofia-yacht":locationPhoto(true,"yacht","На яхте","Ночь на воде.","sofia-yacht",["yacht"],"v2-fantasy"),
    "sofia-artem-vlad-bedroom":locationPhoto(true,"home","В спальне","Вечер втроём.","sofia-artem-vlad-bedroom",["home","group"],"v2-artem-vlad"),
    "sofia-banana-kneel":locationPhoto(true,"home","Завтрак","Банан.","sofia-banana-kneel",["home"],"v2-banana"),
    "sofia-banana-sit":locationPhoto(true,"home","Перекус","Вкусно.","sofia-banana-sit",["home"],"v2-banana"),
    "sofia-lingerie-stand":locationPhoto(true,"home","Дома","Вечер.","sofia-lingerie-stand",["home"],"v2-home"),
    "sofia-lingerie-sit":locationPhoto(true,"home","На кровати","Отдыхаю.","sofia-lingerie-sit",["home"],"v2-home"),
    "sofia-sleepwear-sit":locationPhoto(true,"home","Дома","Вечер дома.","sofia-sleepwear-sit",["home"],"v2-home"),
    "sofia-sleepwear-kneel":locationPhoto(true,"home","На кровати","Отдыхаю.","sofia-sleepwear-kneel",["home"],"v2-home"),
    "sofia-lace-stand":locationPhoto(true,"home","Кружево","Вечер.","sofia-lace-stand",["home"],"v2-lace"),
    "sofia-lace-sit":locationPhoto(true,"home","Кружевное платье","Дома.","sofia-lace-sit",["home"],"v2-lace"),
    "sofia-mini-stand":locationPhoto(true,"home","Мини","Вечер.","sofia-mini-stand",["home"],"v2-mini"),
    "sofia-mini-sit":locationPhoto(true,"home","На кровати","Дома.","sofia-mini-sit",["home"],"v2-mini"),
    "sofia-mini-kneel":locationPhoto(true,"home","Мини-платье","Отдыхаю.","sofia-mini-kneel",["home"],"v2-mini"),
    "sofia-crop-stand":locationPhoto(true,"home","Дома","Вечер.","sofia-crop-stand",["home"],"v2-home"),
    "sofia-offshoulder":locationPhoto(true,"home","На кровати","Отдыхаю.","sofia-offshoulder",["home"],"v2-home"),
    "sofia-backless":locationPhoto(true,"home","Платье","Вечер дома.","sofia-backless",["home"],"v2-home"),
    "sofia-twopiece":locationPhoto(true,"home","Дома","Вечер.","sofia-twopiece",["home"],"v2-home"),
    "sofia-laceoverlay":locationPhoto(true,"home","Кружево","Дома.","sofia-laceoverlay",["home"],"v2-home"),
    "sofia-strappy":locationPhoto(true,"home","Вечер","Отдыхаю.","sofia-strappy",["home"],"v2-home"),
    "sofia-gen-1":locationPhoto(true,"home","Дома","Вечер.","sofia-gen-1",["home"],"v2-gen"),
    "sofia-gen-2":locationPhoto(true,"home","На кровати","Отдыхаю.","sofia-gen-2",["home"],"v2-gen"),
    "sofia-gen-3":locationPhoto(true,"home","Спальня","Дома.","sofia-gen-3",["home"],"v2-gen"),
    "sofia-gen-4":locationPhoto(true,"home","Вечер","Красиво.","sofia-gen-4",["home"],"v2-gen"),
    "sofia-gen-5":locationPhoto(true,"home","Дома","Уютно.","sofia-gen-5",["home"],"v2-gen"),
    "sofia-gen-6":locationPhoto(true,"home","На кровати","Лежу.","sofia-gen-6",["home"],"v2-gen"),
    "sofia-gen-7":locationPhoto(true,"home","Спальня","Вечер.","sofia-gen-7",["home"],"v2-gen"),
    "sofia-gen-8":locationPhoto(true,"home","Дома","Отдыхаю.","sofia-gen-8",["home"],"v2-gen"),
    "sofia-gen-9":locationPhoto(true,"home","Кровать","Дома.","sofia-gen-9",["home"],"v2-gen"),
    "sofia-gen-10":locationPhoto(true,"home","Вечер дома","Красиво.","sofia-gen-10",["home"],"v2-gen"),
    "sofia-gen-11":locationPhoto(true,"home","Спальня","Уют.","sofia-gen-11",["home"],"v2-gen"),
    "sofia-gen-12":locationPhoto(true,"home","Дома","Лежу.","sofia-gen-12",["home"],"v2-gen"),
    "sofia-gen-13":locationPhoto(true,"home","На кровати","Вечер.","sofia-gen-13",["home"],"v2-gen"),
    "sofia-gen-14":locationPhoto(true,"home","Спальня","Отдых.","sofia-gen-14",["home"],"v2-gen"),
    "sofia-gen-15":locationPhoto(true,"home","Дома","Красиво.","sofia-gen-15",["home"],"v2-gen"),
    "sofia-gen-16":locationPhoto(true,"home","Кровать","Вечер.","sofia-gen-16",["home"],"v2-gen"),
    "sofia-gen-17":locationPhoto(true,"home","Спальня","Дома.","sofia-gen-17",["home"],"v2-gen"),
    "sofia-gen-18":locationPhoto(true,"home","На кровати","Уютно.","sofia-gen-18",["home"],"v2-gen"),
    "sofia-gen-19":locationPhoto(true,"home","Дома","Лежу.","sofia-gen-19",["home"],"v2-gen"),
    "sofia-gen-20":locationPhoto(true,"home","Вечер","Отдыхаю.","sofia-gen-20",["home"],"v2-gen"),
    "sofia-hot-bed":locationPhoto(true,"home","На кровати","Вечер.","sofia-hot-bed",["home"],"v2-hot"),
    "sofia-hot-sit":locationPhoto(true,"home","Сижу","Дома.","sofia-hot-sit",["home"],"v2-hot"),
    "sofia-hot-kneel":locationPhoto(true,"home","Смотрю","Красиво.","sofia-hot-kneel",["home"],"v2-hot"),
    "sofia-hot-window":locationPhoto(true,"home","У окна","Ночь.","sofia-hot-window",["home"],"v2-hot"),
    "sofia-hotter-all4":locationPhoto(true,"home","Смотрю","Вечер.","sofia-hotter-all4",["home"],"v2-hotter"),
    "sofia-hotter-edge":locationPhoto(true,"home","На краю","Дома.","sofia-hotter-edge",["home"],"v2-hotter"),
    "sofia-hotter-kneel":locationPhoto(true,"home","На коленях","Красиво.","sofia-hotter-kneel",["home"],"v2-hotter"),
    "sofia-hotter-stomach":locationPhoto(true,"home","Лежу","Ночь.","sofia-hotter-stomach",["home"],"v2-hotter"),
  "sofia-editorial-terrace-velvet":newEditorial(true,"fashion-night","Бархат после заката","Думала, что это платье просто тёмно-зелёное. У дверей, где свет падает сбоку, оно вдруг стало почти синим.",["restaurant","resthall","restterrace"]),
  "sofia-bedroom-cityview":locationPhoto(true,"home","У окна в спальне","Сижу и смотрю на город.","sofia-bedroom-cityview",["home","homebedroom"],"v2-home-robe"),
  "sofia-bedroom-cityview-bed":locationPhoto(true,"home","На кровати","Лежу и смотрю на город за окном.","sofia-bedroom-cityview-bed",["home","homebedroom"],"v2-home-bed"),
  "sofia-bedroom-hot":locationPhoto(true,"home","В спальне","Сижу на кровати и никуда не собираюсь.","home",["home","homebedroom"],"v2-home-robe"),
  "sofia-hot-robe-2":locationPhoto(true,"home","Халат","Стояла в халате и думала, насколько сильно хочется никуда не идти.","home",["home","homebedroom"],"v2-home-robe"),
  "sofia-hot-back-2":locationPhoto(true,"home","Со спины","Просто стояла. Иногда этого достаточно.","home",["home","homebedroom"],"v2-home-dress"),
  "sofia-hot-sofa-2":locationPhoto(true,"home","На диване","Сижу дома и никуда не собираюсь.","home",["home","homeliving"],"v2-home-dress"),
  "sofia-gym-1":locationPhoto(true,"gym","В зале","После тренировки. Хорошо себя чувствую.","gym",["gym"],"v2-gym"),
  "sofia-shower-1":locationPhoto(true,"home","Душ","После душа.","home",["home","homebathroom"],"v2-shower"),
  "sofia-pool-1":locationPhoto(true,"pool","У бассейна","Сижу у воды.","pool",["pool"],"v2-pool"),
  "sofia-sexy-back-1":locationPhoto(true,"home","Со спины","Просто стояла. Иногда этого достаточно.","home",["home","homebedroom"],"v2-home-dress"),
  "sofia-sexy-sofa-1":locationPhoto(true,"home","На диване","Сижу дома и никуда не собираюсь.","home",["home","homeliving"],"v2-home-dress"),
  "sofia-location-bed-edge-2":locationPhoto(true,"home","На краю кровати","Сижу и думаю, стоит ли вообще вставать.","home",["home","homebedroom"],"v2-home-robe"),
  "sofia-location-dress-back-2":locationPhoto(true,"home","Со спины","Просто стояла. Иногда этого достаточно.","home",["home","homebedroom"],"v2-home-dress"),
  "sofia-location-robe-back":locationPhoto(true,"home","Со спины","Стояла и думала, насколько сильно хочется никуда не идти.","home",["home","homebedroom"],"v2-home-robe"),
  "sofia-location-dress-back":locationPhoto(true,"home","Короткое платье","Просто стояла. Иногда этого достаточно.","home",["home","homebedroom"],"v2-home-dress"),
  "sofia-location-robe-shoulder":locationPhoto(true,"home","Через плечо","Сижу и смотрю.","home",["home","homebedroom"],"v2-home-robe"),
  "sofia-location-robe-short":locationPhoto(true,"home","Короткий халат","Стояла и думала, насколько сильно хочется никуда не идти.","home",["home","homebedroom"],"v2-home-robe"),
  "sofia-location-bed-shirt-3":locationPhoto(true,"home","Лежу дома","Лежу и не могу уснуть.","home",["home","homebedroom"],"v2-home-bed"),
  "sofia-location-sofa-short":locationPhoto(true,"home","На диване","Сижу дома и никуда не собираюсь.","home",["home","homeliving"],"v2-home-dress"),
  "sofia-location-window-night":locationPhoto(true,"home","У окна ночью","Стояла у окна. Город за стеклом.","home",["home","homewindow"],"v2-home-robe"),
  "sofia-location-bed-shirt-2":locationPhoto(true,"home","Лежу","Лежу и не могу уснуть.","home",["home","homebedroom"],"v2-home-bed"),
  "sofia-location-bed-sit":locationPhoto(true,"home","Сижу на кровати","Сижу и смотрю. Иногда этого достаточно.","home",["home","homebedroom"],"v2-home-robe"),
  "sofia-location-bed-edge":locationPhoto(true,"home","На краю кровати","Сижу и думаю, стоит ли вообще вставать.","home",["home","homebedroom"],"v2-home-robe"),
  "sofia-location-window-robe":locationPhoto(true,"home","У окна в халате","Стояла у окна. Город за стеклом, а мне никуда не надо.","home",["home","homewindow"],"v2-home-robe"),
  "sofia-location-bed-look":locationPhoto(true,"home","Просто лежу","Лежу и смотрю. Иногда этого достаточно.","home",["home","homebedroom"],"v2-home-bed"),
  "sofia-location-robe-tied":locationPhoto(true,"home","Перед зеркалом","Просто стою и смотрю. Вроде ничего лишнего.","home",["home","homebedroom"],"v2-home-robe"),
  "sofia-location-sofa-dress":locationPhoto(true,"home","На диване","Сижу дома и никуда не собираюсь.","home",["home","homeliving"],"v2-home-dress"),
  "sofia-location-window-evening":locationPhoto(true,"home","У окна вечером","Стояла у окна и смотрела на город. Иногда так лучше, чем куда-то идти.","home",["home","homewindow"],"v2-evening-window"),
  "sofia-location-sofa-home":locationPhoto(false,"home","На диване","Просто сижу дома. Никуда не надо.","home",["home","homeliving"],"v2-casual-home"),
  "sofia-location-terrace-night":locationPhoto(true,"restaurant","На террасе","Вечер, свет и никуда не торопиться.","restaurant",["restaurant","restterrace"],"v2-evening-terrace"),
  "sofia-location-home-mirror":locationPhoto(true,"home","У зеркала дома","Сегодня просто стою и смотрю. Вроде ничего лишнего.","home",["home","homebedroom"],"v2-home-lingerie"),
  "sofia-location-gym-locker":locationPhoto(true,"gym","После подхода","Раздевалка после зала. Пот, усталость и хорошее настроение.","gym",["gym","gymlocker"],"v2-sport-black"),
  "sofia-location-cafe-window":locationPhoto(false,"cafe","У окна в кафе","Сижу у окна, кофе остывает, а я никуда не тороплюсь.","cafe",["cafe","cafewindow"],"v2-everyday-grey-terrace"),
  "sofia-location-park-evening":locationPhoto(false,"park","Вечерний круг","Ещё один круг по парку. Ветер, фонари и никуда не надо.","park",["park","parkalley"],"v2-casual-walk"),
  "sofia-editorial-home-bed":newEditorial(true,"home","Просто дома","Иногда лучший план — никуда не ходить.","home",["home","homebedroom"]),
  "sofia-editorial-restaurant-night":newEditorial(true,"restaurant","После ужина","Платье село так, что лучше не наклоняться. Но мне нравится.","restaurant",["restaurant","resthall"]),
 "bookshop":draft(false,"book","Из черновиков: книжный","У этого кадра почти слышно, как шелестят страницы. Долго держала его в черновиках. Что у вас сейчас на тумбочке?"),
 "park-bench":draft(false,"park","Из черновиков: парк","Нашла кадр с лавочкой. Мне нравится, что тут всё как есть: влажный парк, растрёпанные волосы и никакой спешки."),
 "late-piano":draft(true,"fashion-night","Из черновиков: у пианино","Почему-то этот тихий кадр кажется мне смелее всех постановочных. Решила оставить его здесь."),
 "back-home":draft(true,"fashion-night","Из черновиков: после вечера","Этот кадр нравится больше тех, где я стою по стойке смирно и делаю вид, что никуда не тороплюсь."),
 "sofia-photo-cardigan":outfit(false,"cafe","Вариант к кофе","Мысль после кафе: кардиган, который можно накинуть не глядя, спасает половину гардероба. Вот мой вариант.", "v2-everyday-milk-cardigan",["cafe","cafehall","cafewindow","cafecounter","cafepatio"]),
 "sofia-photo-terrace":outfit(false,"cafe","Серый, который не скучный","После кафе захотелось собрать что-то простое. Здесь весь фокус в мягком сером, без заметных украшений.", "v2-everyday-grey-terrace",["cafe","cafehall","cafewindow","cafepatio"]),
 "sofia-photo-linen":outfit(false,"waterfront","Ветер и лён","После набережной снова думаю про лён. Красиво, даже когда воротник решает жить отдельно от тебя.", "v2-summer-linen",["waterfront"]),
 "sofia-photo-workout":outfit(false,"gym","На зал без раздумий","После захода в зал снова оценила комплекты, про которые не надо думать. Чёрный верх, чёрные легинсы, и можно собираться.", "v2-sport-black",["gym","gymweights","gymcardio"]),
 "sofia-photo-denim":outfit(false,"park","На длинный круг","После парка пришла мысль: зачем усложнять, если джинсовые шорты и простой топ уже сочетаются. Сохранила себе такую идею.", "v2-everyday-denim",["park","parkmain","parkalley","parkpond"]),
 "sofia-photo-floral":outfit(false,"park","Одно платье и всё","После парка потянуло на цветы, но не в вазу. У платья с таким рисунком хорошо то, что больше можно ничего не подбирать.", "v2-summer-floral",["park","parkmain","parkalley","parkpond"]),
 "sofia-photo-plum":outfit(true,"fashion-night","Сливовый вечер","После ресторана поймала себя на мысли: если платье сливовое, губы можно оставить спокойными. Мне так даже больше нравится.", "v2-evening-plum",["restaurant","resthall","restterrace"]),
 "sofia-photo-red":outfit(true,"fashion-night","Алый и без извинений","Из идей после ресторана: раз уж красный, то настоящий красный. Захотелось оставить кадр без фильтра, всё и так видно.", "v2-evening-red-mini",["restaurant","resthall","restterrace"]),
 "sofia-photo-cobalt":outfit(true,"fashion-night","Кобальт","После ресторана захотелось достать это фото из черновиков. У кобальта весь цвет сразу, а у платья самая интересная деталь сзади.", "v2-evening-cobalt",["restaurant","resthall","restterrace"]),

 "sofia-photo-reading":savedLook(false,"home","Плед не обязателен","Нашла в подборке белый трикотаж. Вид у него такой, будто все дела можно отложить до конца главы.","v2-home-knit-reading"),
 "sofia-photo-plaid":savedLook(false,"home","Рубашка вместо пледа","В клетчатой рубашке мне нравится этот фокус: сверху как будто собралась, а на самом деле уже никуда не надо.","v2-home-plaid"),
 "sofia-photo-terracotta":outfit(false,"shopping","Куртка, которую я не меняю","После торгового центра пересмотрела свои сочетания. Терракота с кожей снова победила, хотя я пыталась найти что-то новое.","v2-everyday-terracotta",["mall","mallshops","mallhall"]),
 "sofia-photo-zip":outfit(false,"gym","До зала или просто по делам","После зала подумала, что оливковый топ с молнией зря приписываю только к спорту. Вот вариант, в котором можно и по делам.","v2-everyday-zip",["gym","gymweights","gymcardio","mall","mallshops"]),
 "sofia-photo-blazer":outfit(false,"cityhall","Один жакет","После дел в центре снова вспомнила этот чёрный жакет. Глубокие лацканы всё решают, особенно если утром нет времени выбирать украшения.","v2-work-black-blazer",["office","officelobby","center","cityhall","bank"]),
 "sofia-photo-emerald":outfit(false,"bank","Немного изумруда","Мысль после делового квартала: деловой образ не обязан стать скучным. Изумрудный верх я бы оставила, даже если всё остальное убрать.","v2-work-emerald",["office","officelobby","center","cityhall","bank"]),
 "sofia-photo-raspberry":outfit(false,"waterfront","Цвет до самого вечера","После набережной потянуло к этому малиновому сарафану. Люблю одежду, которой не нужен идеальный свет, чтобы быть заметной.","v2-summer-raspberry",["waterfront","park","parkmain","parkalley","parkpond"]),
 "sofia-photo-white-mini":outfit(false,"shopping","Пуговицы и ничего лишнего","После прогулки по городу вспомнила про белое платье. Кажется, из всего образа мне здесь больше всего нравятся пуговицы.","v2-evening-white-mini",["mall","mallshops","center","cafe","cafehall"]),
 "sofia-photo-brown-boots":outfit(false,"restaurant","Сапоги спорят с платьем","Мысль после ресторана: шоколадное мини без высоких сапог было бы совсем другой историей. Мне нравится этот спор.","v2-evening-brown-boots",["restaurant","resthall","restterrace","mall","mallshops"]),
 "sofia-photo-jazz":outfit(true,"fashion-night","Золото в одном месте","После вечера в городе захотелось достать этот кадр. Чёрное платье, одна золотая застёжка. Думаю, серьги тут можно оставить дома.","v2-evening-jazz",["restaurant","resthall","restterrace","nightclub"]),
 "sofia-photo-mesh":outfit(true,"fashion-night","Деталь сбоку","Вечером вспомнила, за что люблю это чёрное платье: сбоку сетка, и силуэт сразу перестаёт быть обычным. Вот кадр из моей подборки.","v2-evening-mesh",["restaurant","resthall","restterrace","nightclub"]),
 "sofia-photo-lace":outfit(true,"fashion-night","Белое на вечер","После вечернего выхода подумала: почему белое у меня всегда ждёт дня? Корсет и кружевные брюки вполне могут дождаться и ночи.","v2-evening-lace",["restaurant","resthall","restterrace","nightclub"]),
 "sofia-photo-champagne":outfit(true,"fashion-night","Атлас и тёплый свет","После ресторана захотелось вернуться к цвету шампань. У атласа своя жизнь: при тёплом свете он совсем не такой, как днём.","v2-evening-champagne",["restaurant","resthall","restterrace","nightclub"]),
 "sofia-photo-cherry-note":savedLook(true,"fashion-night","Вишня на вечер","Оставила здесь вишнёвый атлас из домашней подборки. По-моему, чёрная окантовка делает больше, чем любое украшение.","v2-home-satin-cherry"),
 "sofia-photo-black-lace-note":savedLook(true,"fashion-night","Кружево на чёрном","Из моей подборки: чёрный атлас и цветочная отделка. Я его сначала недооценила, а теперь каждый раз возвращаюсь к этому кадру.","v2-home-satin-black-lace"),
 "sofia-photo-ties-note":savedLook(true,"fashion-night","Не самый удобный узел","Из домашних образов оставлю этот с перекрёстными завязками. Не то чтобы быстро собирается, но тут мне как раз нравится деталь.","v2-home-ties"),
});
export const isSofiaPhotoWardrobeScene=scene=>Object.hasOwn(photos,scene)&&Boolean(photos[scene].look);
export const sofiaPhotoLook=scene=>isSofiaPhotoWardrobeScene(scene)?photos[scene].look:null;
export const sofiaPhotoCopy=scene=>Object.hasOwn(photos,scene)?photos[scene]:null;
const draftKeys=Object.keys(photos).filter(key=>photos[key].draft);
const archiveLocationMedia=Object.freeze({
 "sofia-vacation-beach":"sofia-vacation-beach",
 "sofia-photo-denim":"archive-denim",
 "sofia-photo-floral":"archive-floral",
 "sofia-photo-reading":"archive-reading",
});
export const isSofiaLocationPhoto=scene=>Boolean(sofiaPhotoCopy(scene)?.media);
export const sofiaLocationPhotoFile=scene=>{
 const name=sofiaPhotoCopy(scene)?.media||(Object.hasOwn(archiveLocationMedia,scene)?archiveLocationMedia[scene]:null);
 return name?new URL("../data/city-social-location/"+name+".webp",import.meta.url):null;
};
// Preserve old posts' identities, caption and discussion. If no approved
// location shot exists for an old outfit yet, don't fall back to studio art.
export const sofiaPhotoFeedScene=scene=>{
 if(!isSofiaPhotoWardrobeScene(scene))return scene;
 const newArt=sofiaLocationPhotoFile(scene);
 return newArt&&existsSync(newArt)?scene:null;
};
export async function rosterSofiaPhotoAssets(db,worldId){
 console.log("SOFIA PHOTO ASSETS", { worldId });
 const rows=await db("city_social_art",{world_id:"eq."+worldId,scene_key:"in.("+draftKeys.join(",")+")",
   select:"world_id,scene_key,published_at_city",limit:String(draftKeys.length+1)});
 const assets=new Map();
 if(Array.isArray(rows)&&rows.length<=draftKeys.length)
  for(const row of rows)if(row?.world_id===worldId&&draftKeys.includes(row.scene_key)){
   const scheduledAt=Date.parse(row.published_at_city||"");assets.set(row.scene_key,canStamp(scheduledAt)?scheduledAt:null);
  }
 for(const scene of Object.keys(photos))if(isSofiaLocationPhoto(scene)&&existsSync(sofiaLocationPhotoFile(scene)))assets.set(scene,null);
 return assets;
}
function readLedger(world,worldId){
 const s=world?.city_sofia_photo_posts;
 if(s==null)return null;
 if(s.version!==1||s.worldId!==worldId||!canStamp(s.startedAt)||!canStamp(s.checkedAt)||!Array.isArray(s.posts)||s.posts.length>MAX||
    new Set(s.posts.map(p=>p?.scene)).size!==s.posts.length||
    !s.posts.every(p=>Boolean(sofiaPhotoCopy(p?.scene))&&canStamp(p.at)&&canStamp(p.realAt)&&
      (p.arrivalId==null?(photos[p.scene].draft||photos[p.scene].editorial):
       Boolean(photos[p.scene].locations)&&/^lw-\d+$/u.test(p.arrivalId))))return null;
 return s;
}
// Day-based rotation: bedroom scenes cycle by day of week
const dayRotation = (cityMs) => Math.floor(cityMs / 86400000) % 3;


const sexyPostCaptions = [
  "Кто хочет продолжения? 😏",
  "Горячо сегодня...",
  "Кто следующий?",
  "Мои любимые",
  "После тренировки... 🔥",
  "Кто-то хорошо поработал сегодня 😏",
  "Устала, но довольна",
  "Лучший день",
  "Не могу перестать улыбаться",
  "Кто хочет продолжения?",
  "Ещё один... и ещё один...",
  "Мои любимые",
  "Сегодня было жарко",
  "Кто следующий?",
];

export function readSofiaPhotoPosts(world,worldId,cityMs,mature){
 const s=readLedger(world,worldId);
 return {startedAt:s?.startedAt??null,posts:(s?.posts||[]).filter(p=>p.at<=cityMs&&photos[p.scene].mature===mature)};
}


export function readSofiaPublicPhotoTopics(world,worldId,cityMs){
 return readSofiaPhotoPosts(world,worldId,cityMs,false).posts.map(entry=>{
   const copy=photos[entry.scene];
   return {id:sofiaPublishedPhotoId({worldId,entry,copy}),topic:copy.topic,at:entry.at};
 });
}


export function sofiaPhotoWorkDue(world,worldId,realMs){
 if(!canStamp(realMs)||cityClockPending(world)||readCityClock(world?.city_clock)?.paused)return false;
 const s=readLedger(world,worldId);
 if(world?.city_sofia_photo_posts!=null&&!s)return false;
 return !s||realMs-s.checkedAt>=5*MIN;
}
export const hasSofiaPhotoAuthor=roster=>Array.isArray(roster)&&roster.some(c=>
 String(c?.id)===citySofiaId&&String(c.name||"").trim().toLowerCase()==="софия"&&
 /^\d{1,3}$/u.test(String(c.age))&&Number(c.age)>=18&&Number(c.age)<=120);


export function advanceSofiaPhotoPosts({world,worldId,roster,assets,realMs,cityMs}={}){
 if(typeof worldId!=="string"||!worldId||!Array.isArray(roster)||!(assets instanceof Map)||!assets.size||
    !canStamp(cityMs)||!sofiaPhotoWorkDue(world,worldId,realMs))return world;
 if(!hasSofiaPhotoAuthor(roster)||world.per_character?.[citySofiaId]?.living_world_vacation_id)return world;
 const previous=readLedger(world,worldId);
 const old=previous?.posts||[];
 const startedAt=previous?.startedAt??cityMs;
 const updated=[...old],used=new Set(old.map(p=>p.scene)),usedArrivals=new Set(old.map(p=>p.arrivalId).filter(Boolean));
 const journal=world?.living_world_execution?.journal;
 const arrivals=(Array.isArray(journal)?journal.slice(-128):[]).filter(r=>{
   const recorded=Date.parse(r?.recordedAt||"");
   return r?.type==="arrive"&&r.worldId===worldId&&r.actorId===citySofiaId&&/^lw-\d+$/u.test(r.id||"")&&
      canStamp(r.cityMs)&&r.cityMs<=cityMs&&cityMs-r.cityMs<=30*H&&Number.isFinite(recorded)&&
      realMs-recorded>=15*MIN&&realMs-recorded<=3*DAY&&!usedArrivals.has(r.id);
 }).sort((a,b)=>b.cityMs-a.cityMs);
 // Scene photos require a compatible public arrival; legacy drafts stay
 // explicitly archival. No position or clothes are changed by publishing.
 const hour=Math.floor(cityMs/H)%24;
 for(const mature of [false,true]){
   // no hour gate for mature
   const last=old.filter(p=>photos[p.scene].mature===mature).at(-1);
   if(last&&(cityMs-last.at<(mature?2:2)*H||realMs-last.realAt<10*MIN))continue;
   const day = Math.floor(cityMs / DAY);
   const edition=Object.keys(photos).filter(scene=>photos[scene].mature===mature&&!photos[scene].look&&assets.has(scene)&&!used.has(scene)&&
     (!photos[scene].draft||assets.get(scene)==null||assets.get(scene)>startedAt) &&
     // Rotate the two bedroom cityview variants by day
     !(scene==="sofia-bedroom-cityview" && day % 2 === 1) &&
     !(scene==="sofia-bedroom-cityview-bed" && day % 2 === 0)
   );
   let pick=null,arrival=null;
   const interest=mature?null:readSofiaPhotoInterest({world,worldId,cityMs,photos:readSofiaPublicPhotoTopics(world,worldId,cityMs)})[0];
   // Allow new photos without arrival requirement
   const newPhotos = edition.filter(scene => scene.startsWith("sofia-hot-") || scene.startsWith("sofia-faceswap") || scene.startsWith("sofia-1syuzi") || scene.startsWith("sofia-art-") || scene.startsWith("sofia-yacht") || scene.startsWith("sofia-plaid"));
   if (newPhotos.length && !pick) {
     pick = newPhotos[0];
   }
   const candidates=arrivals.filter(row=>!usedArrivals.has(row.id)&&(!last||row.cityMs>last.at)).flatMap(row=>
     edition.filter(scene=>photos[scene].locations?.includes(row.locationId)&&
      (scene!=="sofia-location-restaurant"||Math.floor(row.cityMs/H)%24>=16)).map(scene=>({scene,row})));
   const lead=candidates.find(c=>photos[c.scene].media&&photos[c.scene].topic===interest?.topic)
     ||candidates.find(c=>photos[c.scene].outfitId)
     ||candidates.find(c=>photos[c.scene].media)
     ||candidates.find(c=>photos[c.scene].newEditorial&&photos[c.scene].topic===interest?.topic)
     ||candidates.find(c=>photos[c.scene].newEditorial)
     ||(interest&&candidates.find(c=>photos[c.scene].topic===interest.topic))||candidates[0];
   if(lead){pick=lead.scene;arrival=lead.row.id;}
   if(!pick)pick=edition.find(scene=>photos[scene].draft&&!photos[scene].newEditorial);
   if(!pick)continue;
   updated.push({scene:pick,at:cityMs,realAt:realMs,arrivalId:arrival});
   if(arrival)usedArrivals.add(arrival);
   // No initial dump when opening a city that already contains old drafts.
   break;
 }
 if(!previous&&!updated.length)return world;
 return {...world,city_sofia_photo_posts:{version:1,worldId,startedAt,checkedAt:realMs,posts:updated.slice(-MAX)}};
}

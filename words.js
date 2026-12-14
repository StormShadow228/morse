// Словари для тренировки. Слова фильтруются по уже изученным буквам.
// Можно свободно дописывать свои слова через пробел.
const WORDS_RAW = {
  ru: `
кот кто ком том сто тост мост сок сом ток кем тем место тесто текст мест нет тон нос сон сено окно стон
монета мама сам там как так нам мак касса масса станок наст сетка тесак кассета камень мост маска тема
рок ром рак рост трос марка мрак кора нора рама рана сестра театр метро ракета карта старт мастер сорт
торт мера рот мир сила кино икра тир риск сани нитка аист нота роман сеанс ответ анна мина тина рис
слово лес сад сало стол стул лето лиса волк вода ветер весна вечер ведро вино вид вкус волна взвод
дом дым день дело дети дверь друг дорога дождь дно дар два да дуб душа
утро улица ум ус суп сук путь пол пот пар парк папа пила пирог поле поезд порт пора пост пруд пуск
море мыло мышь мясо яма яблоко ясно язык якорь моя твоя своя семья земля неделя мяч тяга
голос город год гора гусь груша глаз голова игра книга нога гриб гром газ гвоздь
бег берег брат бровь буква белый бумага банка бас бак бой бор баня борода бот
зима звезда заяц завтра зерно звон знак зуб зал зонт
сыр сын рыба мысль быстро вы мы ты был были дым мыло тыква
конь соль боль мать ночь тень пыль рысь дочь вещь зверь ель пять пусть сеть нить мель
мой твой свой край чай май бой герой йод война лейка чайка сойка
час часто чашка честно число читать дочка печь мяч мачта точка речка ночка печка
хлеб хор ход холод хорошо муха ухо эхо хвост хата смех орех мех
жук жар жена нож уж ложка кожа жить жизнь жираф жест жаба
шум шар шаг шея шутка шапка каша наш ваш шарф шкаф шина шесть шторм
юг юла юбка юмор каюта уют люди любить юность
цирк цепь цена царь отец конец лицо птица цветок цифра
щука щит щека плащ борщ овощ ящик чаща площадь щетка
этаж экран эра поэт эфир это эти этот
фара фото флаг факт фонарь фея кофе форма
объект подъезд съезд объем
радио ключ сигнал связь антенна прием передача станция частота код тире азбука морзе текст ответ вопрос
привет пока спасибо машина самолет корабль лодка остров песок огонь свет цвет черный красный синий
зеленый желтый новый старый большой малый плохой медленно тихо громко рано поздно сегодня вчера сейчас
всегда никогда здесь идти ехать бежать плыть лететь писать слушать говорить знать думать видеть
смотреть спать пить играть работать стоять сидеть лежать ждать искать найти помочь дать взять сказать
сделать хотеть школа класс урок ученик учитель тетрадь ручка солнце луна небо снег осень трава дерево
птица собака лошадь корова медведь молоко сахар масло яйцо вишня утка сосна тайга река озеро погода
туман облако гроза радуга эфир сеанс прием позывной маяк компас карта север юг запад восток
`,
  en: `
sure use user muse rum sum us me ruse mess seem seer sue emu mere sun run nurse menu unseen sneer ensure
man ran sea same name near area arena seam mean mask men sum sank snake ramen
pan map pump super paper spare nap snap ramp press part past put step test tent take make mark park
smart start stream team term late last leaf lamp plan plate place sleep slept walk want warm wall well
west will wipe wise wire time tip trip tree true turn it is in at as an on no so to up we he me my of or
the and was for are with his they be this have from one had by word but not what all were when your can
said there each which she do how their if other about out many then them these some her would like him
into has look two more write go see number way could people than first water been call who oil its now
find long down day did get come made may part over new sound only little work know year live back give
most very after thing our just good sentence think say great where help through much before line right
too old any tell boy follow came show also around form three small set end does another large must
big even such because here why ask went men read need land different home move try kind hand picture
again change off play spell air away animal house point page letter mother answer found study still learn
should world high every add food between own below country plant school father keep never city earth
eye light thought head under story saw left few while along might close something seem next hard open
example begin life always those both together got group often important until children side feet car
mile night white began grow took river four carry state once book hear stop without second later miss
idea enough eat face watch far really almost let above girl sometimes mountain cut young talk soon list
song being leave family radio signal code morse key dot dash tone wave power antenna station sign copy
send receive listen fast slow quiet loud rig ant pwr wx qth qsl rst cq de tnx fb hr ur op es pse agn
`
};

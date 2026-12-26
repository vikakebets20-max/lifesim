var p;
var tab = 'life';
var pending = null;
var relView = 'list'; // режим вкладки «Отношения»: список близких или семейное древо
var eventQueue = []; // очередь событий года (за год может произойти 1–2 ярких события)
var themeMode = 'dark'; // 'dark' | 'light' — тема оформления, хранится в localStorage

// Статусы «взрослой» родни, появляющиеся по мере развития династии:
// бабушки/дедушки и дяди/тёти нового героя, а также семьи братьев и сестёр
// (невестки, зятья, племянники) в жизни текущего героя.
var ELDER_STATUSES = ['Бабушка', 'Дедушка', 'Дядя', 'Тётя'];
var KIN_STATUSES = ['Невестка', 'Зять', 'Бывшая невестка', 'Бывший зять', 'Племянник', 'Племянница'];

var root = document.getElementById('life-game');
var $ = function (id) { return document.getElementById(id); };

function rnd(a) {
    return a[Math.floor(Math.random() * a.length)];
}

function clamp(n) {
    return Math.max(0, Math.min(100, n));
}

function fmt(n) {
    return Math.round(n).toLocaleString('ru-RU') + ' ' + currentCountry().currency.symbol;
}

// Эквивалент суммы в долларах США по курсам из data.js (экономика × курс страны к базовой валюте).
function toUSD(amount) {
    return convertMoney(amount, currentCountry(), getCountry('US'));
}

function fmtUSD(amount) {
    var usd = Math.round(toUSD(amount));
    return (usd < 0 ? '-' : '') + '~$' + Math.abs(usd).toLocaleString('ru-RU');
}

// Масштаб цен текущей страны: экономический уровень × курс валюты.
// Базовые суммы в коде записаны в единицах базовой валюты (₽), а показываем и
// списываем их в валюте страны проживания и в её масштабе (иены/воны — крупнее).
function moneyScale() {
    // Экономический бум/кризис в стране временно меняет и цены, и зарплаты.
    var mood = (p && p.economyMod) ? p.economyMod : 1;
    return economyFactor() * currentCountry().currency.rate * mood;
}

function localCost(base) {
    return Math.round(base * moneyScale());
}

// Конвертация суммы из валюты/масштаба одной страны в валюту другой (по экономике и курсу).
function convertMoney(amount, fromC, toC) {
    if (!fromC || !toC) return Math.round(amount);
    var fromScale = fromC.economy * fromC.currency.rate;
    var toScale = toC.economy * toC.currency.rate;
    return Math.round(amount * toScale / fromScale);
}

function log(msg) {
    p.feed.unshift({ age: p.age, msg: msg });
    if (p.feed.length > 80) p.feed.pop();
}

function getCountry(code) {
    for (var i = 0; i < countries.length; i++) {
        if (countries[i].code === code) return countries[i];
    }
    return null;
}

// Страна проживания героя. До старта новой жизни возвращаем первую страну.
function currentCountry() {
    if (p && p.countryCode) {
        var found = getCountry(p.countryCode);
        if (found) return found;
    }
    return countries[0];
}

function economyFactor() {
    return currentCountry().economy;
}

// Родовые окончания фамилий зависят от страны: slavic — русские/белорусские
// («Иванов» → «Иванова»), polish — польские («Ковальски» → «Ковальска»),
// none — фамилия одинакова для мужчин и женщин.
function femaleSurnameInCountry(base, country) {
    var style = country ? country.surnameStyle : 'slavic';
    if (style === 'polish') {
        if (base.endsWith('ски') || base.endsWith('цки')) return base.slice(0, -1) + 'а';
        return base;
    }
    if (style === 'slavic') {
        if (base.endsWith('ов') || base.endsWith('ев') || base.endsWith('ёв') || base.endsWith('ин') || base.endsWith('ын')) return base + 'а';
        if (base.endsWith('ский') || base.endsWith('ой')) return base.slice(0, -2) + 'ая';
        return base;
    }
    return base;
}

function surnameForInCountry(base, gender, country) {
    return gender === 'Ж' ? femaleSurnameInCountry(base, country) : base;
}

function femaleSurname(base) {
    return femaleSurnameInCountry(base, currentCountry());
}

function surnameFor(base, gender) {
    return surnameForInCountry(base, gender, currentCountry());
}

function randomSurname(gender) {
    var c = currentCountry();
    return surnameForInCountry(rnd(c.surnames), gender, c);
}

function firstNameFor(gender, country) {
    var c = country || currentCountry();
    return rnd(gender === 'М' ? c.maleNames : c.femaleNames);
}

function genderOfName(name) {
    return maleNames.indexOf(name) !== -1 ? 'М' : 'Ж';
}

function makeAppearance(gender, inherit, country) {
    gender = gender || 'Ж';
    inherit = inherit || {};
    var c = country || currentCountry();
    var skins = (c && c.skin) ? c.skin : appearanceOptions.skin;
    var hairs = (c && c.hair) ? c.hair : appearanceOptions.hair;
    var eyesPalette = (c && c.eyes) ? c.eyes : appearanceOptions.eyes;
    return {
        gender: gender,
        skin: rnd(skins),
        hairStyle: rnd(appearanceOptions.styles),
        hairColor: inherit.hairColor || rnd(hairs),
        eyeColor: inherit.eyeColor || rnd(eyesPalette),
        outfit: rnd(appearanceOptions.outfits),
        glasses: Math.random() < 0.18,
        hat: Math.random() < 0.12,
        attractiveness: 45 + Math.floor(Math.random() * 46)
    };
}

// Зарплата по профессии зависит от экономического коэффициента страны проживания
// и от ступени должности (careerStageBonus).
function jobSalaryInCountry(jobName, stage) {
    var j = jobs.find(function (x) { return x.name === jobName; });
    if (!j) return 0;
    var st = stage == null ? 0 : stage;
    var mult = 1 + (careerStageBonus[st] || 0);
    return Math.round(j.salary * moneyScale() * mult);
}

// Название ступени должности на текущей работе (или 'Стажёр' без работы).
function jobStageLabel() {
    return careerStages[p.jobStage] || careerStages[0];
}

// Можно ли претендовать на повышение: стаж и «Ум» достаточны, ступень не максимальная.
function promotionReady() {
    var j = jobs.find(function (x) { return x.name === p.job; });
    if (!j || !p.job) return { ok: false, reason: 'Нет работы' };
    if (p.jobStage >= careerStages.length - 1) return { ok: false, reason: 'Ты уже на высшей ступени' };
    var needYears = careerStageReq[p.jobStage + 1] || 99;
    if (p.jobYears < needYears) return { ok: false, reason: 'Нужен стаж ' + needYears + ' ' + yearsWord(needYears) + ' (сейчас ' + p.jobYears + ')' };
    var needInt = j.need + (p.jobStage + 1) * 10;
    if (p.int < needInt) return { ok: false, reason: 'Нужен ум ' + needInt + '% (сейчас ' + p.int + '%)' };
    if (p.promoFailYear === p.age) return { ok: false, reason: 'В этом году уже получен отказ — попробуй в следующем' };
    return { ok: true, reason: '' };
}

// Блок карьеры для вкладки «Работа»: текущая ступень и кнопка «Попросить повышение».
function careerBlock() {
    if (!p.job) return '';
    var j = jobs.find(function (x) { return x.name === p.job; });
    if (!j) return '';
    var h = '<hr><div class="section-title">📈 Карьера</div>';
    h += '<div class="action"><div class="flex between center" style="gap:8px"><b>' + j.emoji + ' ' + j.name + '</b><span class="pill">' + jobStageLabel() + ' · ' + (p.jobStage + 1) + '/' + careerStages.length + '</span></div>' +
        '<div class="small muted">Стаж на работе: <b>' + p.jobYears + ' ' + yearsWord(p.jobYears) + '</b> · Зарплата: <b class="money">' + fmt(p.salary) + '</b>/год</div>';
    if (p.jobStage < careerStages.length - 1) {
        var nextStage = careerStages[p.jobStage + 1];
        var reqYears = careerStageReq[p.jobStage + 1];
        var needInt = j.need + (p.jobStage + 1) * 10;
        var chk = promotionReady();
        h += '<div class="small muted" style="margin:6px 0">Следующая ступень: <b>' + nextStage + '</b> (+ ' + Math.round(careerStageBonus[p.jobStage + 1] * 100) + '% к зарплате). Нужен стаж ' + reqYears + ' ' + yearsWord(reqYears) + ' и ум ' + needInt + '%. Шанс успеха: ~' + Math.round(promotionChance() * 100) + '%.</div>' +
            '<button class="btn primary" data-career="promote" ' + (chk.ok ? '' : 'disabled title="' + escapeHTML(chk.reason) + '"') + '>📈 Попросить повышение</button>';
    } else {
        h += '<div class="small muted" style="margin-top:6px">🏆 Ты достиг(ла) высшей ступени в этой профессии.</div>';
    }
    h += '</div>';
    return h;
}

// Шанс успеха при просьбе о повышении: растёт от ума и стажа.
function promotionChance() {
    var j = jobs.find(function (x) { return x.name === p.job; });
    if (!j) return 0;
    return clamp(0.35 + (p.int - j.need) / 250 + p.jobYears * 0.02, 0.15, 0.8);
}

// Попросить повышение на работе. При успехе — новая ступень, прибавка к зарплате и премия.
function requestPromotion() {
    if (!p.job) { notify('Сначала найди работу.'); return; }
    var chk = promotionReady();
    if (!chk.ok) { notify(chk.reason + '.'); return; }
    var chance = promotionChance();
    p.actions++;
    if (Math.random() < chance) {
        p.jobStage++;
        var newSalary = jobSalaryInCountry(p.job);
        var bonus = Math.round(newSalary * 0.4);
        p.money += bonus;
        p.earned += bonus;
        syncSalary();
        change('happy', 10);
        log('📈 Тебе дали повышение! Теперь ты ' + jobStageLabel() + ' — зарплата выросла до ' + fmt(p.salary) + '/год, премия ' + fmt(bonus) + '.');
        notify('🎉 Повышение! Ты теперь ' + jobStageLabel() + '. Зарплата: ' + fmt(p.salary) + '/год, премия: ' + fmt(bonus) + '.');
    } else {
        p.promoFailYear = p.age;
        change('happy', -3);
        log('📉 Ты попросил(а) о повышении, но получил(а) вежливый отказ. Попробуй снова в следующем году.');
        notify('😔 В этот раз повышение не дали. Отказ не критичен — продолжай работать и пробуй позже.');
    }
    render();
    showTab();
}

function syncSalary() {
    p.salary = p.job ? jobSalaryInCountry(p.job, p.jobStage || 0) : 0;
}

function rentCost() { return localCost(600); }
function rentDeposit() { return localCost(200); }
function houseCost() { return localCost(20000); }

function eduLevelRank(level) {
    return eduRank[level] || 0;
}

// Проверка требований вакансии: возраст, уровень образования, профиль диплома и «Ум».
function jobCheck(job) {
    if (p.age < 18) return { ok: false, reason: 'Доступно с 18 лет' };
    if (eduLevelRank(p.eduLevel) < eduLevelRank(job.edu)) return { ok: false, reason: 'Нужно: ' + job.edu };
    if (job.profile && p.eduProfile !== job.profile) return { ok: false, reason: 'Нужен диплом «' + profileNames[job.profile] + '»' };
    if (p.int < job.need) return { ok: false, reason: 'Нужен ум ' + job.need + '%' };
    return { ok: true, reason: '' };
}

function careerProfile(age) {
    if (age === undefined) age = 30;
    if (age < 7) return { education: 'Дошкольник', profession: 'Пока не работает' };
    if (age < 18) return { education: 'Школьник', profession: 'Пока не работает' };
    var education = rnd(educationRoll);
    return { education: education, profession: rnd(careerPools[education]) };
}

function ensurePersonProfile(person) {
    if (!person) return;
    if (typeof person.age !== 'number') person.age = 25;
    if (person.age < 7) {
        person.education = 'Дошкольник';
        person.profession = 'Пока не работает';
    } else if (person.age < 18) {
        person.education = 'Школьник';
        person.profession = 'Пока не работает';
    } else if (!person.education || !careerPools[person.education] || careerPools[person.education].indexOf(person.profession) === -1) {
        var profile = careerProfile(person.age);
        person.education = profile.education;
        person.profession = profile.profession;
    }
    if (!person.appearance) person.appearance = makeAppearance(person.gender || 'Ж');
    if (!person.appearance.id) person.appearance.id = 'person-' + Math.random().toString(36).slice(2, 11);
}

function personLifeStage(person) {
    if (person.age < 7) return 'Дошкольник';
    if (person.age < 18) return 'Школьник';
    return person.status === 'Ребёнок' ? 'Взрослый ребёнок' : roleLabel(person);
}

function ageStageFor(age) {
    if (age < 3) return 'младенец';
    if (age < 13) return 'ребёнок';
    if (age < 18) return 'подросток';
    if (age < 60) return 'взрослый';
    return 'пожилой';
}

function diceValue(color) {
    return hairColorMap[color] || 'brown';
}

function diceSkin(color) {
    return skinColorMap[color] || 'light';
}

// DiceBear Avataaars v9: гибридный аватар. Зерно формируется из имени персонажа
// и возрастной стадии через encodeURIComponent, а кожа и цвет волос берутся из внешности.
// backgroundColor совпадает с фоном контейнера, чтобы онлайн-аватар был непрозрачным.
function diceAvatarURL(a, happiness, age, name) {
    if (age === undefined) age = 25;
    if (!a) a = {};
    var stage = ageStageFor(age);
    var seed = encodeURIComponent((name || a.name || 'character') + '_' + stage);
    return 'https://api.dicebear.com/9.x/avataaars/svg?seed=' + seed + '&skinColor=' + diceSkin(a.skin) + '&hairColor=' + diceValue(a.hairColor) + '&backgroundColor=252e42';
}

function avatarSVG(a, happiness, age) {
    if (happiness === undefined) happiness = 70;
    if (age === undefined) age = 25;
    if (!a) return '🙂';
    if (!a.id) a.id = 'svg-' + Math.random().toString(36).slice(2, 8);

    // Возрастные стадии: 0–2 младенец, 3–12 ребёнок, 13–17 подросток,
    // 18–59 взрослый, 60+ пожилой.
    var infant = age < 3;
    var child = age >= 3 && age < 13;
    var teen = age >= 13 && age < 18;
    var elder = age >= 60;

    var skin = a.skin || '#e8b995';
    var hair = (elder ? '#aaa9a5' : a.hairColor) || '#241914';
    var eyes = a.eyeColor || '#4b7caa';
    var style = infant ? 'Короткая' : (a.hairStyle || 'Короткая');

    // Уникальные id градиентов, чтобы у разных карточек не «слипались» цвета.
    var uid = String(a.id).replace(/[^a-zA-Z0-9_-]/g, '');
    var shirtGrad = 'shirtGrad-' + uid;
    var skinGrad = 'skinGrad-' + uid;

    // Задние пряди волос рисуются ПОЗАДИ головы (до лица), поэтому они никогда
    // не перекрывают глаза. Фронтальные пряди (чёлка) рисуются ВЫШЕ бровей:
    // их нижняя кромка не опускается ниже y=34, а брови находятся на y≈35–38.
    var hairBack, hairFront;
    if (style === 'Каре') {
        hairBack = '<path d="M22 44Q15 10 50 8Q85 10 78 44L80 78Q72 80 70 50Q50 56 30 50L26 80Q18 80 22 44Z"/>';
        hairFront = '<path d="M25 44Q22 11 50 10Q78 11 75 44L73 32Q50 27 27 32Z"/><path d="M30 27Q50 22 70 27" fill="none" stroke="#ffffff" stroke-opacity=".18" stroke-width="2"/>';
    } else if (style === 'Кудрявая') {
        hairBack = '<path d="M20 42Q10 26 21 15Q22 0 38 9Q48 -3 58 9Q76 0 80 17Q94 27 80 44L78 70Q70 76 70 50Q50 57 30 50L24 72Q15 74 20 42Z"/>';
        hairFront = '<path d="M26 44Q23 12 50 11Q77 12 74 44L72 33Q66 25 60 32Q54 25 48 32Q42 25 34 31Q30 30 28 33Z"/>';
    } else if (style === 'Волнистая') {
        hairBack = '<path d="M20 44Q13 9 50 8Q87 9 80 44L82 86Q72 82 72 52Q60 44 50 52Q38 44 28 52L26 86Q17 82 20 44Z"/>';
        hairFront = '<path d="M26 44Q23 12 50 11Q77 12 74 44L72 33Q62 23 50 25Q38 27 28 33Z"/>';
    } else if (style === 'Собранная') {
        hairBack = '<circle cx="50" cy="7" r="9"/><path d="M23 44Q18 10 50 9Q82 10 77 44Q64 32 50 32Q36 32 23 44Z"/>';
        hairFront = '<path d="M25 44Q22 11 50 10Q78 11 75 44L72 32Q50 28 28 32Z"/>';
    } else if (style === 'Короткая') {
        hairBack = '<path d="M25 46Q20 11 50 10Q80 11 75 46Q62 34 50 34Q38 34 25 46Z"/>';
        hairFront = '<path d="M26 44Q23 12 50 11Q77 12 74 44L72 32Q62 24 50 24Q38 24 28 32Z"/>';
    } else { // Длинная
        hairBack = '<path d="M20 44Q13 8 50 7Q87 8 80 44L83 88Q74 90 71 52Q50 60 29 52L25 88Q16 90 20 44Z"/>';
        hairFront = '<path d="M26 44Q23 12 50 11Q77 12 74 44L72 33Q64 24 54 23Q40 22 28 34Z"/>';
    }

    // Младенцам не рисуем взрослые аксессуары (очки) и взрослые головные уборы.
    var glasses = (a.glasses && !infant) ? '<g fill="none" stroke="#dce6f7" stroke-width="2.5"><rect x="27" y="39" width="19" height="13" rx="5"/><rect x="54" y="39" width="19" height="13" rx="5"/><path d="M46 44h8"/></g>' : '';
    var hat = (a.hat && !infant) ? '<path d="M20 25Q50 3 80 25L86 30H14Z" fill="#6655dc"/><path d="M11 31H89" stroke="#9b8cff" stroke-width="5"/>' : '';
    // Чепчик для младенца.
    var bonnet = infant ? '<path d="M22 42Q22 8 50 8Q78 8 78 42Q64 32 50 32Q36 32 22 42Z" fill="#f9c8d6"/><path d="M22 42Q50 35 78 42" fill="none" stroke="#e79bb2" stroke-width="2"/><path d="M26 44q-3 9 3 15M74 44q3 9-3 15" fill="none" stroke="#f9c8d6" stroke-width="2.5" stroke-linecap="round"/>' : '';

    // Одежда по возрасту: младенец — комбинезон, ребёнок — яркая футболка,
    // подросток — худи, взрослый/пожилой — образ под профессию и стиль.
    var shirt;
    if (infant) shirt = '#f9c8d6';
    else if (child) shirt = '#5cc6ea';
    else if (teen) shirt = '#5a63e8';
    else shirt = outfitColors[a.outfit] || '#6655dc';

    var clothingDetails;
    if (infant) {
        clothingDetails = '<path d="M50 74v25" stroke="#e79bb2" stroke-width="1.6" opacity=".7"/><circle cx="50" cy="83" r="1.5" fill="#e79bb2"/><circle cx="50" cy="89" r="1.5" fill="#e79bb2"/><path d="M33 76Q50 85 67 76" fill="none" stroke="#ffffff" stroke-opacity=".4" stroke-width="2"/>';
    } else if (child) {
        clothingDetails = '<path d="M39 74Q50 82 61 74" fill="none" stroke="#ffffff" stroke-opacity=".5" stroke-width="2"/><path d="M50 85l2.2 4.6 5 .7-3.6 3.5.9 4.9-4.5-2.4-4.5 2.4.9-4.9-3.6-3.5 5-.7z" fill="#ffd54a"/>';
    } else if (teen) {
        clothingDetails = '<path d="M37 73Q50 59 63 73L69 86Q50 94 31 86Z" fill="#000" opacity=".22"/><path d="M46 84L50 92L54 84" fill="none" stroke="#c9ccff" stroke-width="1.6"/>';
    } else if (a.outfit === 'Спортивный') {
        clothingDetails = '<path d="M30 77Q50 91 70 77L78 100H22Z" fill="#172b2b" opacity=".28"/><path d="M35 77Q50 85 65 77" fill="none" stroke="#d7fff0" stroke-opacity=".3" stroke-width="2"/>';
    } else if (a.outfit === 'Классический' || a.outfit === 'Элегантный') {
        clothingDetails = '<path d="M38 73L49 86L43 100H20L27 80Z" fill="#26334a"/><path d="M62 73L51 86L57 100H80L73 80Z" fill="#26334a"/><path d="M49 86L50 100M39 78L46 84M61 78L54 84" stroke="#dce6f7" stroke-opacity=".65" stroke-width="1.5" fill="none"/>';
    } else if (a.outfit === 'Уличный') {
        clothingDetails = '<path d="M35 77H65L70 100H30Z" fill="#ffffff" opacity=".12"/><path d="M43 86H57M43 90H57" stroke="#ffffff" stroke-opacity=".55" stroke-width="2"/>';
    } else {
        clothingDetails = '<path d="M49 79L51 79L54 100H46Z" fill="#ffffff" opacity=".13"/>';
    }
    var hoodieDetail = (!infant && !child && !teen && a.outfit === 'Спортивный') ? '<path d="M37 73Q50 59 63 73L69 86Q50 94 31 86Z" fill="#172b2b" opacity=".5"/><path d="M46 83L50 90L54 83" fill="none" stroke="#b5eadb" stroke-width="1.5"/>' : '';

    var mouth = happiness >= 65 ? 'M43 60Q50 69 57 60' : happiness >= 35 ? 'M44 62Q50 61 56 62' : 'M43 67Q50 58 57 67';
    // Соска-пустышка для младенца.
    var pacifier = infant ? '<ellipse cx="50" cy="61" rx="9" ry="7" fill="#f4c0cf"/><circle cx="50" cy="59" r="4.5" fill="#ffe0ea"/><circle cx="50" cy="68" r="4" fill="none" stroke="#f4c0cf" stroke-width="2.4"/>' : '';
    // Лёгкие морщинки для пожилых.
    var wrinkles = elder ? '<path d="M31 57q5 3 9 0M60 57q5 3 9 0M39 72q11 4 22 0" fill="none" stroke="#9b6d59" stroke-opacity=".45" stroke-width="1"/>' : '';

    var faceRx = infant ? 28 : child ? 26 : 25;
    var faceRy = infant ? 33 : child ? 31 : 30;

    return '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><linearGradient id="' + shirtGrad + '" x2="0" y2="1"><stop stop-color="' + shirt + '"/><stop offset="1" stop-color="#172033"/></linearGradient><linearGradient id="' + skinGrad + '" x2="0" y2="1"><stop stop-color="' + skin + '"/><stop offset="1" stop-color="#bd866d"/></linearGradient></defs><rect width="100" height="100" rx="18" fill="#252e42"/><g fill="' + hair + '">' + hairBack + '</g><path d="M12 101Q16 76 35 73L39 69H61L65 73Q84 76 88 101Z" fill="url(#' + shirtGrad + ')"/>' + clothingDetails + hoodieDetail + '<path d="M39 68L38 82Q50 88 62 82L61 68Z" fill="#000" opacity=".13"/><path d="M40 66H60V82H40Z" fill="url(#' + skinGrad + ')"/><ellipse cx="50" cy="46" rx="' + faceRx + '" ry="' + faceRy + '" fill="url(#' + skinGrad + ')"/><ellipse cx="23" cy="48" rx="5" ry="8" fill="' + skin + '"/><ellipse cx="77" cy="48" rx="5" ry="8" fill="' + skin + '"/><g fill="' + hair + '">' + hairFront + '</g><path d="M34 38Q40 35 45 38M55 38Q61 35 66 38" fill="none" stroke="#4b3029" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="40" cy="46" rx="4" ry="4.2" fill="#fff"/><ellipse cx="60" cy="46" rx="4" ry="4.2" fill="#fff"/><circle cx="40" cy="46" r="2.5" fill="' + eyes + '"/><circle cx="60" cy="46" r="2.5" fill="' + eyes + '"/><circle cx="41" cy="45" r="1" fill="#fff"/><circle cx="61" cy="45" r="1" fill="#fff"/><path d="M50 49L47 57Q50 59 53 57" fill="none" stroke="#a56f5d" stroke-width="1.5" stroke-linecap="round"/><path d="' + mouth + '" fill="none" stroke="#914f53" stroke-width="2.3" stroke-linecap="round"/>' + pacifier + wrinkles + glasses + bonnet + hat + '<path d="M29 89Q50 96 71 89" fill="none" stroke="#ffffff" stroke-opacity=".16" stroke-width="2"/></svg>';
}

// Гибридный аватар: сначала запасной SVG-портрет, поверх него — <img> с DiceBear.
// Если интернет отключён или картинка не загрузилась, в onerror прячем <img>,
// чтобы остался виден запасной SVG без иконки битого файла.
function avatarInner(a, happiness, age, name) {
    if (happiness === undefined) happiness = 70;
    if (age === undefined) age = 25;
    if (!a) a = makeAppearance();
    if (!a.id) a.id = 'avatar-' + Math.random().toString(36).slice(2, 11);
    var fallback = avatarSVG(a, happiness, age);
    var img = '<img alt="Портрет персонажа" loading="lazy" referrerpolicy="no-referrer" src="' + diceAvatarURL(a, happiness, age, name) + '" onerror="this.onerror=null;this.style.display=&#39;none&#39;" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block">';
    return fallback + img;
}

function avatarHTML(a, small, happiness, age, name) {
    if (small === undefined) small = false;
    if (happiness === undefined) happiness = 70;
    if (age === undefined) age = 25;
    a = a || makeAppearance();
    var cls = 'avatar' + (small ? ' small-avatar' : '');
    return '<div class="' + cls + '" style="position:relative">' + avatarInner(a, happiness, age, name) + '</div>';
}

function fresh(countryCode, city) {
    var country = countryCode ? getCountry(countryCode) : null;
    if (!country) country = rnd(countries);
    if (!city || country.cities.indexOf(city) === -1) city = rnd(country.cities);

    p = {
        name: '',
        age: 0,
        money: 0,
        health: 100,
        happy: 80,
        int: 45 + Math.floor(Math.random() * 16),
        energy: 100,
        job: null,
        salary: 0,
        home: 'С родителями',
        rent: 0,
        education: 'Младенец',
        eduLevel: 'Нет образования',
        eduProfile: null,
        study: null,
        schoolType: 'none', // 'state' | 'private' | 'none' — выбор школы в 7 лет
        jobStage: 0,        // ступень должности по careerStages
        jobYears: 0,        // стаж на текущей работе
        promoFailYear: -99, // год последней неудачной попытки повышения
        experience: 0,
        earned: 0,
        spent: 0,
        actions: 0,
        dead: false,
        feed: [],
        relationships: [],
        lastParentMoneyYear: -1,
        lastSiblingBirthYear: -99,
        visaRefusalAge: {},
        license: false,
        car: null,
        credits: [],
        creditScore: 60,
        creditBlocked: false,
        negYears: 0,
        pills: 0,
        spiral: false,
        vices: { alcohol: 0, drugs: 0 }, // счётчики вредных привычек: бар/домашний алкоголь и вещества
        birthYear: -99,
        parentsTogether: true,
        parentUnion: 'married',
        lastParentEventYear: -99,
        lastVacationYear: -99,
        lastTripYear: -99,
        hobbies: {},
        scheduled: [],
        diseases: [],
        economyMod: 1,
        economyState: null,
        economyYears: 0,
        countryCode: country.code,
        city: city
    };
    var heroGender = Math.random() < 0.5 ? 'М' : 'Ж';
    p.appearance = makeAppearance(heroGender, null, country);
    var familySurnameBase = rnd(country.surnames);
    p.name = firstNameFor(heroGender, country) + ' ' + surnameForInCountry(familySurnameBase, heroGender, country);
    function makeParent(gender) {
        var age = Math.floor(25 + Math.random() * 21);
        var profile = careerProfile(age);
        return {
            name: firstNameFor(gender, country) + ' ' + surnameForInCountry(familySurnameBase, gender, country),
            status: 'Родитель',
            gender: gender,
            appearance: makeAppearance(gender, null, country),
            closeness: 75,
            profession: profile.profession,
            education: profile.education,
            health: 80 + Math.floor(Math.random() * 20),
            age: age,
            wealth: rnd(wealthLevels)
        };
    }
    // Тип союза родителей: официальный брак, гражданский брак или рождение вне пары.
    var unionRoll = Math.random();
    var baseUnion = unionRoll < 0.5 ? 'married' : unionRoll < 0.8 ? 'civil' : 'single';
    // Неполные семьи: в ряде случаев один из родителей отсутствует уже при рождении героя —
    // отец ушёл до рождения, мать умерла при родах, ребёнок случайной связи
    // или один из родителей погиб в аварии. Ребёнок всегда остаётся хотя бы с одним родителем.
    var scenarioRoll = Math.random();
    var birthScenario = null;
    if (scenarioRoll < 0.06) birthScenario = 'father_left';
    else if (scenarioRoll < 0.11) birthScenario = 'mother_died';
    else if (scenarioRoll < 0.17) birthScenario = 'one_night';
    else if (scenarioRoll < 0.22) birthScenario = 'accident';
    p.birthScenario = birthScenario;
    var father = makeParent('М');
    var mother = makeParent('Ж');
    var keepFather = true, keepMother = true, accidentSurvivor = null;
    if (birthScenario === 'father_left' || birthScenario === 'one_night') keepFather = false;
    if (birthScenario === 'mother_died') keepMother = false;
    if (birthScenario === 'accident') {
        accidentSurvivor = Math.random() < 0.5 ? 'Ж' : 'М';
        if (accidentSurvivor === 'М') keepMother = false; else keepFather = false;
    }
    var bothParents = keepFather && keepMother;
    p.parentUnion = bothParents ? baseUnion : 'single';
    p.relationships = [];
    if (keepFather) p.relationships.push(father);
    if (keepMother) p.relationships.push(mother);
    p.parentsTogether = bothParents;
    var parentsList = p.relationships.slice();
    var inheritedParent = rnd(parentsList);
    p.appearance.hairColor = inheritedParent.appearance.hairColor;
    p.appearance.eyeColor = inheritedParent.appearance.eyeColor;
    p.appearance.attractiveness = clamp(p.appearance.attractiveness + Math.floor(Math.random() * 9) - 4);
    var wealthScore = parentsList.reduce(function (sum, x) { return sum + wealthScoreMap[x.wealth]; }, 0);
    p.familyWealth = wealthScore >= 3 ? 'Высокий' : wealthScore === 0 ? 'Низкий' : 'Средний';
    p.parentCareerBonus = parentsList.filter(function (x) { return higherIncomeJobs.indexOf(x.profession) !== -1; }).length;
    // Стартовый баланс всегда равен 0 — деньги появляются только от подарков родителей,
    // карманных денег и первой зарплаты.
    p.money = 0;
    // Родные братья и сёстры: от 0 до 3 сиблингов, с шансом родиться близнецом / двойняшкой.
    function makeSibling(gender, age, rank, twinLike) {
        var profile = careerProfile(age);
        var look;
        if (twinLike) {
            // Близнец: почти копия героя по внешности.
            look = makeAppearance(gender, { hairColor: p.appearance.hairColor, eyeColor: p.appearance.eyeColor }, country);
            look.skin = p.appearance.skin;
            look.hairStyle = p.appearance.hairStyle;
            look.attractiveness = clamp(p.appearance.attractiveness + (Math.floor(Math.random() * 5) - 2));
        } else {
            var mom = parentsList.filter(function (x) { return x.gender === 'Ж'; })[0] || parentsList[0];
            look = makeAppearance(gender, { hairColor: mom.appearance.hairColor, eyeColor: mom.appearance.eyeColor }, country);
        }
        return {
            name: firstNameFor(gender, country) + ' ' + surnameForInCountry(familySurnameBase, gender, country),
            status: gender === 'М' ? 'Брат' : 'Сестра',
            gender: gender,
            age: age,
            appearance: look,
            closeness: 60 + Math.floor(Math.random() * 26),
            profession: profile.profession,
            education: profile.education,
            sibling: true,
            siblingRank: rank
        };
    }
    var siblingCount = Math.floor(Math.random() * 4);
    var isTwin = Math.random() < 0.12;
    if (isTwin && siblingCount < 1) siblingCount = 1;
    for (var si = 0; si < siblingCount; si++) {
        var sibGender = Math.random() < 0.5 ? 'М' : 'Ж';
        if (si === 0 && isTwin) {
            p.relationships.push(makeSibling(sibGender, 0, 'Близнец', true));
        } else {
            p.relationships.push(makeSibling(sibGender, 1 + Math.floor(Math.random() * 6), 'Старший', false));
        }
    }
    log('👶 ' + p.name + ' родился в городе ' + city + ' ' + country.where + ' ' + country.flag + '. Началась новая жизнь!');
    if (!bothParents) {
        if (birthScenario === 'mother_died') log('🕯️ Твоя мама умерла при родах — тебя воспитывает отец.');
        else if (birthScenario === 'accident') log('💥 Один из родителей погиб в аварии ещё до твоего рождения — семью держит ' + (accidentSurvivor === 'М' ? 'папа' : 'мама') + '.');
        else if (birthScenario === 'father_left') log('🚶 Твой отец ушёл из семьи ещё до твоего рождения — рядом только мама.');
        else if (birthScenario === 'one_night') log('🌙 Ты появился на свет от случайной связи — отец неизвестен, растёшь с мамой.');
    } else if (p.parentUnion === 'married') log('💍 Твои родители в официальном браке, и ты растёшь с мамой и папой.');
    else if (p.parentUnion === 'civil') log('💞 Твои родители живут вместе в гражданском браке.');
    else log('💔 Твои родители не состоят в браке, но ты растёшь с обоими — мамой и папой.');
    log('🏡 Ты растёшь в семье с достатком: ' + p.familyWealth.toLowerCase() + '.');
    var sibList = p.relationships.filter(function (x) { return x.sibling; });
    if (sibList.length) {
        log('👨‍👩‍👧 У тебя есть родные: ' + sibList.map(function (x) { return siblingRoleShort(x) + ' ' + x.name; }).join(', ') + '.');
    }
    if (isTwin) log('👯 Ты родился вместе с близнецом — вас почти не отличить!');
    tab = 'life';
    render();
    showTab();
}

function spend(n) {
    if (p.money < n) {
        notify('Недостаточно денег! Нужно ' + fmt(n));
        return false;
    }
    p.money -= n;
    p.spent += n;
    return true;
}

function change(k, n) {
    p[k] = clamp(p[k] + n);
}

function notify(s) {
    $('modal').innerHTML = '<div style="font-size:20px;font-weight:800;margin-bottom:12px">💬 Сообщение</div><p class="small muted" style="margin-bottom:20px">' + s + '</p><button class="btn primary" style="width:100%" id="closeModal">Понятно</button>';
    $('overlay').classList.remove('hidden');
    $('closeModal').onclick = function () { $('overlay').classList.add('hidden'); };
}

// Поставить событие в очередь. За год их может быть несколько — они идут по очереди.
function event(title, description, choices) {
    eventQueue.push({ title: title, description: description, choices: choices });
    showEvent();
}

function showEvent() {
    if (!eventQueue.length) { pending = null; return; }
    pending = eventQueue[0];
    $('modal').innerHTML = '<div class="small" style="color:#b5aaff;font-weight:800;letter-spacing:1px">СОБЫТИЕ ТВОЕЙ ЖИЗНИ · ' + p.age + ' ЛЕТ</div><div style="font-size:23px;font-weight:900;margin:9px 0">' + pending.title + '</div><p class="small muted">' + pending.description + '</p>' + pending.choices.map(function (c, i) {
        return '<button class="event-choice" data-choice="' + i + '"' + (c.disabled ? ' disabled' : '') + '>' + c.label + '</button>';
    }).join('');
    $('overlay').classList.remove('hidden');
    $('modal').querySelectorAll('[data-choice]').forEach(function (b) {
        b.onclick = function () {
            var cur = pending;
            var c = cur.choices[+b.dataset.choice];
            eventQueue.shift();
            pending = null;
            c.run();
            if (c.result) log('🎲 ' + cur.title + ': ' + c.result);
            $('overlay').classList.add('hidden');
            checkDeath();
            render();
            showTab();
            if (p.dead) { eventQueue = []; return; }
            if (eventQueue.length) showEvent();
        };
    });
}

function ageStage() {
    if (p.age < 3) return 'Младенец';
    if (p.age < 7) return 'Малыш';
    if (p.age < 18) return 'Школьник';
    if (p.age < 23) return 'Студент / молодой взрослый';
    if (p.age < 60) return 'Взрослый';
    if (p.age < 75) return 'Зрелый возраст';
    return 'Пожилой человек';
}

// === Тема оформления (тёмная / светлая) ===

// Смешивание двух hex-цветов: t — доля второго цвета (0..1).
function mixHex(a, b, t) {
    function rgb(h) {
        h = String(h).replace('#', '');
        if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
        return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
    }
    var A = rgb(a), B = rgb(b);
    var m = A.map(function (v, i) { return Math.round(v + (B[i] - v) * t); });
    return '#' + m.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
}

function setTheme(mode) {
    themeMode = mode === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', themeMode);
    try { localStorage.setItem('lifesim-theme', themeMode); } catch (e) {}
    var b = $('themeToggle');
    if (b) b.textContent = themeMode === 'dark' ? '☀️ Тема' : '🌙 Тема';
    applyCountryTheme();
}

function initTheme() {
    try { themeMode = localStorage.getItem('lifesim-theme') === 'light' ? 'light' : 'dark'; } catch (e) { themeMode = 'dark'; }
    document.documentElement.setAttribute('data-theme', themeMode);
    var b = $('themeToggle');
    if (b) b.onclick = function () { setTheme(themeMode === 'dark' ? 'light' : 'dark'); };
    if (b) b.textContent = themeMode === 'dark' ? '☀️ Тема' : '🌙 Тема';
}

// Атмосферный фон страницы в цветах флага текущей страны.
// В светлой теме оттенки страны осветляются, чтобы сохранить читаемость.
function applyCountryTheme() {
    var t = currentCountry().theme || {};
    var s = document.documentElement.style;
    var light = themeMode === 'light';
    function bg(hex, fallback) {
        return light ? mixHex(hex || fallback, '#f2f5fb', 0.78) : (hex || fallback);
    }
    s.setProperty('--bg-1', bg(t.bg1, '#101522'));
    s.setProperty('--bg-2', bg(t.bg2, '#0e1526'));
    s.setProperty('--bg-3', bg(t.bg3, '#1c1013'));
    s.setProperty('--glow-1', t.glow1 || 'rgba(74,114,209,.26)');
    s.setProperty('--glow-2', t.glow2 || 'rgba(192,57,43,.22)');
}

function render() {
    applyCountryTheme();
    $('heroAvatar').innerHTML = avatarInner(p.appearance, p.happy, p.age, p.name);
    $('heroName').textContent = p.name;
    $('heroGender').textContent = 'Пол: ' + (p.appearance.gender === 'М' ? 'Мужской' : 'Женский');
    $('heroLooks').textContent = '✨ Привлекательность: ' + p.appearance.attractiveness + '% · 🍼 Фертильность: ' + fertilityFor(p.age, p.health) + '%';
    var loc = currentCountry();
    $('heroLocation').textContent = loc.flag + ' ' + p.city + ' · живёт ' + loc.where + ' · ' + loc.currency.symbol;
    var mood = economyMoodLabel();
    $('heroMood').textContent = mood;
    $('heroMood').style.display = mood ? '' : 'none';
    // Активные диагнозы отображаются в профиле персонажа.
    var dz = $('heroDiseases');
    if (dz) {
        var dl = (p.diseases || []).map(function (x) {
            var info = diseaseByCode(x.code);
            return info ? info.emoji + ' ' + info.name + (x.severity >= 2 ? ' (' + (x.severity >= 3 ? 'тяжело' : 'средне') + ')' : '') : '';
        }).filter(Boolean);
        dz.textContent = dl.length ? '🩺 ' + dl.join(' · ') : '';
        dz.style.display = dl.length ? '' : 'none';
    }
    $('age').textContent = p.age + ' лет';
    $('stage').textContent = ageStage();
    $('money').innerHTML = fmt(p.money) + ' <span class="small muted">(' + fmtUSD(p.money) + ')</span>';
    $('income').textContent = p.salary ? 'Зарплата: ' + fmt(p.salary) + '/год' : 'Нет дохода';
    $('job').textContent = p.job ? (p.job + ' · ' + jobStageLabel()) : 'Нет работы';
    $('salary').textContent = p.salary ? fmt(p.salary) + '/год' : '—';
    $('home').textContent = p.home;
    $('rent').textContent = p.rent ? 'Аренда: ' + fmt(p.rent) + '/год' : 'Без расходов на аренду';
    [['health', 'health'], ['happy', 'happy'], ['int', 'int'], ['energy', 'energy']].forEach(function (pair) {
        var k = pair[0];
        var id = pair[1];
        $(id + 'Val').textContent = p[k] + '%';
        $(id + 'Bar').style.width = p[k] + '%';
    });
    $('education').textContent = p.education + (p.eduProfile && eduRank[p.eduLevel] >= 3 ? ' · ' + profileNames[p.eduProfile] : '');
    $('experience').textContent = p.experience + ' лет';
    $('earned').textContent = fmt(p.earned);
    $('spent').textContent = fmt(p.spent);
    $('vehicle').innerHTML = p.car ? ('<span style="display:inline-flex;align-items:center;gap:8px">' + carSVG(p.car, 90) + '<span>' + p.car.name + '</span></span>') : 'Нет машины';
    var totalDebt = (p.credits || []).reduce(function (s, c) { return s + c.remaining; }, 0);
    $('debt').textContent = totalDebt > 0 ? fmt(totalDebt) : '—';
    $('creditScore').textContent = creditRatingLabel() + ' · ' + p.creditScore;
    $('actions').textContent = p.actions;
    $('feedCount').textContent = p.feed.length + ' событий';
    $('feed').innerHTML = p.feed.map(function (f) {
        return '<div class="feed"><div class="small muted" style="margin-bottom:4px">' + f.age + ' лет</div><div>' + f.msg + '</div></div>';
    }).join('');
    $('goals').innerHTML = [
        ['💰', 'Накопить ' + fmt(localCost(10000)), p.money >= localCost(10000)],
        ['🧠', 'Развить ум до 80%', p.int >= 80],
        ['❤️', 'Сохранить здоровье', p.health >= 70],
        ['💼', 'Получить профессию', !!p.job]
    ].map(function (g) {
        return '<div class="flex center" style="gap:8px"><span>' + g[0] + '</span><span class="' + (g[2] ? 'money' : 'muted') + '">' + g[1] + '</span><span style="margin-left:auto">' + (g[2] ? '✓' : '○') + '</span></div>';
    }).join('');
    $('nextYear').disabled = p.dead;
}

function showTab() {
    root.querySelectorAll('.tab').forEach(function (b) {
        b.classList.toggle('active', b.dataset.tab === tab);
    });
    var c = $('content');
    if (tab === 'life') {
        c.innerHTML = '<div class="section-title">📖 Твоя история</div><p class="small muted" style="margin-bottom:16px">Ты прожил ' + p.age + ' ' + (p.age === 1 ? 'год' : p.age >= 2 && p.age <= 4 ? 'года' : 'лет') + '. Каждый год приносит новые возможности и испытания.</p><div class="grid two"><div class="action"><div style="font-size:25px">🌱</div><b>Развивайся</b><span class="small muted">Учись, работай и открывай новые возможности.</span></div><div class="action"><div style="font-size:25px">❤️</div><b>Береги себя</b><span class="small muted">Следи за здоровьем, счастьем и энергией.</span></div></div><p class="small muted" style="margin-top:16px">Нажми «Прожить год», чтобы узнать, что произойдёт дальше.</p>';
    }
    if (tab === 'work') {
        c.innerHTML = '<div class="section-title">💼 Карьера и работа</div><p class="small muted" style="margin-bottom:12px">Устроиться можно с 18 лет при наличии нужного образования (и профиля диплома) и достаточного «Ума». Зарплата начисляется ежегодно.</p><div class="grid two">' + jobs.map(function (j, i) {
            var chk = jobCheck(j);
            var working = p.job === j.name;
            var pill = working ? ('Текущая · ' + jobStageLabel()) : (chk.ok ? 'Доступно' : chk.reason);
            var disabled = working || !chk.ok;
            var sal = working ? fmt(p.salary) : fmt(jobSalaryInCountry(j.name));
            return '<div class="action"><div class="flex between" style="gap:8px"><b>' + j.emoji + ' ' + j.name + '</b><span class="pill">' + pill + '</span></div><div class="money" style="font-weight:800">' + sal + '/год</div><div class="small muted">' + j.desc + '</div><button class="btn ' + (working ? 'green' : '') + '" data-job="' + i + '" ' + (disabled ? 'disabled' : '') + '>' + (working ? 'Текущая работа' : (chk.ok ? 'Устроиться' : '🔒 Недоступно')) + '</button></div>';
        }).join('') + '</div>' + careerBlock() + (p.job ? '<button class="btn red" style="width:100%;margin-top:12px" id="quit">Уволиться с работы</button>' : '');
    }
    if (tab === 'study') c.innerHTML = studyScreen();
    if (tab === 'relationships') c.innerHTML = relationshipScreen();
    if (tab === 'rest') {
        c.innerHTML = '<div class="section-title">🏖️ Отдых и имущество</div><div class="grid two"><div class="action"><div style="font-size:25px">🍕</div><b>Вкусно поесть</b><span class="small muted">' + fmt(localCost(150)) + ' · +8 счастья · +5 энергии</span><button class="btn" data-action="food">Заказать еду</button></div><div class="action"><div style="font-size:25px">😴</div><b>Выспаться</b><span class="small muted">Бесплатно · +20 энергии · +3 здоровья</span><button class="btn" data-action="sleep">Отдохнуть</button></div><div class="action"><div style="font-size:25px">🏠</div><b>Снять квартиру</b><span class="small muted">' + fmt(rentDeposit()) + ' сейчас, затем ' + fmt(rentCost()) + '/год · +8 счастья</span><button class="btn" data-action="rent" ' + (p.rent ? 'disabled' : '') + '>Арендовать</button></div><div class="action"><div style="font-size:25px">🌴</div><b>Отправиться в отпуск</b><span class="small muted">' + fmt(localCost(1200)) + ' · +25 счастья · +20 энергии</span><button class="btn" data-action="holiday">Купить путёвку</button></div><div class="action"><div style="font-size:25px">🏡</div><b>Купить жильё</b><span class="small muted">' + fmt(houseCost()) + ' · без аренды</span><button class="btn primary" data-action="house" ' + (p.home === 'Собственная квартира' ? 'disabled' : '') + '>💵 Купить за ' + fmt(houseCost()) + '</button><button class="btn" data-action="houseCredit" ' + (p.home === 'Собственная квартира' ? 'disabled' : '') + '>🏦 В ипотеку (взнос ' + fmt(Math.round(houseCost() * 0.2)) + ')</button></div><div class="action"><div style="font-size:25px">✈️</div><b>Переехать</b><span class="small muted">Сменить город или эмигрировать в другую страну</span><button class="btn primary" data-action="move" ' + (p.age < 18 ? 'disabled' : '') + '>' + (p.age < 18 ? 'Доступно с 18 лет' : '✈️ Переехать') + '</button></div></div>' + nightlifeHTML() + '<hr><div class="section-title">💇 Салон красоты и гардероб</div><p class="small muted" style="margin-bottom:12px">Меняй образ, ухаживай за собой и повышай привлекательность.</p><div class="grid two"><div class="action"><b>💇 Новая причёска</b><span class="small muted">' + fmt(localCost(450)) + ' · +3% привлекательности</span><button class="btn" data-look="hair" ' + (p.age < 10 ? 'disabled' : '') + '>Сменить причёску</button></div><div class="action"><b>🎨 Цвет волос</b><span class="small muted">' + fmt(localCost(650)) + ' · +4% привлекательности</span><button class="btn" data-look="color" ' + (p.age < 10 ? 'disabled' : '') + '>Покрасить волосы</button></div><div class="action"><b>👕 Гардероб</b><span class="small muted">' + fmt(localCost(900)) + ' · новый стиль · +5 счастья</span><button class="btn" data-look="outfit">Обновить одежду</button></div><div class="action"><b>💆 Косметолог</b><span class="small muted">' + fmt(localCost(1200)) + ' · +10 привлекательности · +8 счастья</span><button class="btn" data-look="cosmetic" ' + (p.age < 16 ? 'disabled' : '') + '>Уход за собой</button></div><div class="action"><b>🏋️ Фитнес-клуб</b><span class="small muted">' + fmt(localCost(500)) + ' · +6 привлекательности · +5 здоровья и счастья</span><button class="btn" data-look="fitness" ' + (p.age < 14 ? 'disabled' : '') + '>Тренироваться</button></div><div class="action"><b>🕶️ Аксессуары</b><span class="small muted">' + fmt(localCost(350)) + ' · очки или головной убор</span><button class="btn" data-look="accessory">Сменить аксессуар</button></div></div><div class="small muted" style="margin-top:12px">Текущий образ: ' + (p.appearance.gender === 'М' ? 'мужской' : 'женский') + ', ' + p.appearance.hairStyle + ', ' + p.appearance.outfit.toLowerCase() + '. Цвет волос: <span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + p.appearance.hairColor + ';vertical-align:middle"></span> · глаза: <span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + p.appearance.eyeColor + ';vertical-align:middle"></span> · кожа: <span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + p.appearance.skin + ';vertical-align:middle"></span>. Аксессуары: ' + (p.appearance.glasses ? 'очки' : 'без очков') + ', ' + (p.appearance.hat ? 'головной убор' : 'без головного убора') + '. Привлекательность: <b>' + p.appearance.attractiveness + '%</b>.</div>' + transportScreen() + travelScreen() + creditsScreen() + healthScreen();
    }
    c.querySelectorAll('[data-job]').forEach(function (b) {
        b.onclick = function () {
            var j = jobs[+b.dataset.job];
            var chk = jobCheck(j);
            if (!chk.ok) { notify('Невозможно устроиться на «' + j.name + '». ' + chk.reason + '.'); return; }
            p.job = j.name;
            p.jobStage = 0;
            p.jobYears = 0;
            p.promoFailYear = -99;
            syncSalary();
            log('💼 Ты устроился на работу: ' + j.name + ' (' + jobStageLabel() + '). Зарплата ' + fmt(p.salary) + ' в год.');
            render();
            showTab();
        };
    });
    c.querySelectorAll('[data-career]').forEach(function (b) {
        b.onclick = function () {
            if (b.dataset.career === 'promote') requestPromotion();
        };
    });
    c.querySelectorAll('[data-action]').forEach(function (b) {
        b.onclick = function () { act(b.dataset.action); };
    });
    c.querySelectorAll('[data-treat]').forEach(function (b) {
        b.onclick = function () {
            var parts = b.dataset.treat.split('|');
            treatDisease(parts[0], parts[1]);
        };
    });
    c.querySelectorAll('[data-enroll]').forEach(function (b) {
        b.onclick = function () { enrollProgram(b.dataset.enroll, b.dataset.faculty); };
    });
    c.querySelectorAll('[data-look]').forEach(function (b) {
        b.onclick = function () { changeLook(b.dataset.look); };
    });
    c.querySelectorAll('[data-transport]').forEach(function (b) {
        b.onclick = function () {
            var a = b.dataset.transport;
            if (a === 'school') openDrivingSchool();
            else if (a === 'car') buyCar(Number(b.dataset.car), false);
            else if (a === 'carCredit') buyCar(Number(b.dataset.car), true);
            else if (a === 'repaint') repaintCar();
        };
    });
    c.querySelectorAll('[data-credit]').forEach(function (b) {
        b.onclick = function () { if (b.dataset.credit === 'payoff') payOffCredit(Number(b.dataset.index)); };
    });
    c.querySelectorAll('[data-rel-action]').forEach(function (b) {
        b.onclick = function () { relationshipAction(b.dataset.relAction, Number(b.dataset.person)); };
    });
    c.querySelectorAll('[data-rel-create]').forEach(function (b) {
        b.onclick = function () { relationshipAction(b.dataset.relCreate, undefined, b.dataset.friendScope); };
    });
    c.querySelectorAll('[data-relview]').forEach(function (b) {
        b.onclick = function () { relView = b.dataset.relview; showTab(); };
    });
    c.querySelectorAll('[data-rename]').forEach(function (b) {
        b.onclick = function () {
            var r = p.relationships[+b.dataset.rename];
            if (!r) return;
            var n = prompt('Новое имя:', r.name);
            if (n && n.trim()) { r.name = n.trim(); render(); showTab(); }
        };
    });
    c.querySelectorAll('[data-hobby]').forEach(function (b) {
        b.onclick = function () { hobbyAction(b.dataset.hobby, b.dataset.hobbyKind); };
    });
    var quit = $('quit');
    if (quit) quit.onclick = function () {
        p.job = null;
        p.jobStage = 0;
        p.jobYears = 0;
        p.salary = 0;
        log('Ты уволился с работы.');
        render();
        showTab();
    };
}

function changeLook(action) {
    if (p.dead) return;
    var a = p.appearance;
    var configs = {
        hair: { cost: localCost(450), run: function () { a.hairStyle = rnd(appearanceOptions.styles); a.attractiveness = clamp(a.attractiveness + 3); } },
        color: { cost: localCost(650), run: function () { a.hairColor = rnd(appearanceOptions.hair.filter(function (x) { return x !== a.hairColor; })); a.attractiveness = clamp(a.attractiveness + 4); } },
        outfit: { cost: localCost(900), run: function () { a.outfit = rnd(appearanceOptions.outfits.filter(function (x) { return x !== a.outfit; })); change('happy', 5); } },
        cosmetic: { cost: localCost(1200), run: function () { a.attractiveness = clamp(a.attractiveness + 10); change('happy', 8); } },
        fitness: { cost: localCost(500), run: function () { a.attractiveness = clamp(a.attractiveness + 6); change('health', 5); change('happy', 5); } },
        accessory: {
            cost: localCost(350),
            run: function () {
                if (!a.glasses && !a.hat) a.glasses = true;
                else if (a.glasses && !a.hat) { a.glasses = false; a.hat = true; }
                else { a.glasses = false; a.hat = false; }
                a.attractiveness = clamp(a.attractiveness + 2);
            }
        }
    };
    var c = configs[action];
    if (!c) return;
    if (!spend(c.cost)) return;
    c.run();
    p.actions++;
    log('✨ Ты обновил внешность: ' + lookLabels[action] + '.');
    render();
    showTab();
}

function act(a) {
    if (p.dead) return;
    var actions = {
        course: function () { if (!spend(localCost(500))) return; change('int', 8); change('energy', -12); p.actions++; log('🎓 Ты прошёл онлайн-курсы и получил новые знания.'); },
        book: function () { if (!spend(localCost(100))) return; change('int', 4); change('happy', 2); change('energy', -5); p.actions++; log('📖 Ты прочитал интересную книгу.'); },
        gym: function () { if (!spend(localCost(250))) return; change('health', 7); change('energy', -15); p.actions++; log('🏋️ Ты провёл тренировку в спортзале.'); },
        food: function () { if (!spend(localCost(150))) return; change('happy', 8); change('energy', 5); p.actions++; log('🍕 Ты вкусно поел и поднял себе настроение.'); },
        sleep: function () { change('energy', 20); change('health', 3); p.actions++; log('😴 Ты хорошо отдохнул.'); },
        rent: function () { if (!spend(rentDeposit())) return; p.rent = rentCost(); p.home = 'Съёмная квартира'; change('happy', 8); p.actions++; log('🏠 Ты снял съёмную квартиру в городе ' + p.city + '. Аренда: ' + fmt(p.rent) + '/год.'); },
        holiday: function () { if (!spend(localCost(1200))) return; change('happy', 25); change('energy', 20); p.actions++; log('🌴 Ты отлично провёл отпуск!'); },
        house: function () { buyHouse(false); },
        houseCredit: function () { buyHouse(true); },
        move: function () { openMoveSelect(); },
        drive: function () { driveAround(); },
        trip: function () { openTripPlanner(); },
        bar: function () { nightOut('bar'); },
        club: function () { nightOut('club'); },
        drink: function () { drinkAtHome(); },
        drugs: function () { takeDrugs(); }
    };
    actions[a]();
    render();
    showTab();
}

// === Ночная жизнь и вредные привычки ===

// Штраф «на месте»: списывает деньги (уходя в минус при нехватке), бьёт по кредитному рейтингу.
function nightFine(base, scoreHit, happyHit) {
    var fine = localCost(base);
    if (p.money >= fine) { p.money -= fine; p.spent += fine; }
    else { p.money -= fine; }
    p.creditScore = Math.max(0, p.creditScore - scoreHit);
    if (happyHit) change('happy', -happyHit);
    return fine;
}

// Поход в бар или ночной клуб: платный вход, всплеск счастья, минус энергия
// и счётчик алкоголя. С — случайное событие вечера (знакомство, передряга, полиция).
function nightOut(kind) {
    var isClub = kind === 'club';
    var minAge = isClub ? 18 : 16;
    if (p.age < minAge) {
        refusalModal('🍸 Ночная жизнь', isClub ? 'Ночные клубы доступны с 18 лет.' : 'Бары и алкогольные заведения доступны с 16 лет.');
        return;
    }
    var cost = localCost(isClub ? 900 : 350);
    if (!spend(cost)) return;
    p.actions++;
    var v = vices();
    v.alcohol = Math.min(99, v.alcohol + 1);
    change('energy', isClub ? -14 : -8);
    change('happy', isClub ? 16 : 10);
    log((isClub ? '🎧 Ты отлично провёл(а) вечер в ночном клубе' : '🍺 Ты заглянул(а) в бар — атмосфера была на высоте') + '. Вход и напитки обошлись в ' + fmt(cost) + '.');
    if (Math.random() < (isClub ? 0.4 : 0.3)) {
        var pool = (isClub ? clubNightEvents : barNightEvents).filter(function (ev) { return !ev.cond || ev.cond(); });
        if (!pool.length) pool = isClub ? clubNightEvents : barNightEvents;
        var ev = rnd(pool);
        event(ev.t, ev.d, ev.c.map(toChoice));
    }
}

// Алкоголь дома: дёшево и весело, но бьёт по здоровью и копит счётчик зависимости.
function drinkAtHome() {
    if (p.age < 16) {
        refusalModal('🍷 Алкоголь', 'Тебе ещё нет 16 лет — алкоголь в России и большинстве стран запрещён до совершеннолетия.');
        return;
    }
    if (!spend(localCost(120))) return;
    var v = vices();
    v.alcohol = Math.min(99, v.alcohol + 1);
    p.actions++;
    change('happy', 14); change('health', -6); change('energy', -3);
    log('🍷 Ты выпил(а) дома. Кратковременное веселье обернулось усталостью и головной болью.');
    // Небольшой шанс: перебрал, соседи вызвали полицию, выписали штраф.
    if (Math.random() < 0.15) {
        var fine = nightFine(300, 3, 10);
        log('🚔 Соседи вызвали полицию — за дебош на лестничной клетке выписан штраф ' + fmt(fine) + '.');
    }
}

// Запрещённые вещества: резкий всплеск счастья, сильный удар по здоровью,
// риск полиции, крупного штрафа и увольнения. Сильно ускоряет зависимость.
function takeDrugs() {
    if (p.age < 18) {
        refusalModal('💊 Вещества', 'Запрещённые вещества доступны только с 18 лет — и даже тогда это опасная забава.');
        return;
    }
    if (!spend(localCost(500))) return;
    var v = vices();
    v.drugs = Math.min(99, v.drugs + 1);
    p.actions++;
    change('happy', 24); change('health', -14); change('energy', 10); change('int', -2);
    log('💊 Ты принял(а) запрещённое вещество. Эйфория была сильной — и последствия не заставят себя ждать.');
    // 25% — задержание полицией: крупный штраф, удар по кредитам, возможно увольнение.
    if (Math.random() < 0.25) {
        var fine = nightFine(2000, 8, 15);
        log('🚔 Тебя поймали с запрещёнными веществами — штраф ' + fmt(fine) + ' и проблемы с законом.');
        if (p.job && Math.random() < 0.4) {
            p.job = null; p.jobStage = 0; p.jobYears = 0; p.salary = 0;
            change('happy', -10);
            log('💼 После полицейского протокола работодатель узнал о твоих проблемах и уволил тебя.');
        }
    } else if (Math.random() < 0.2) {
        // «Плохой трип»: паника, провалы в памяти, резкое ухудшение самочувствия.
        change('health', -10); change('happy', -8); change('energy', -12);
        addDisease('burnout', 1);
        log('😰 Поход в «трип» закончился паникой и провалами в памяти — теперь это официальный диагноз.');
    }
}

// Раздел «Ночная жизнь и привычки» для вкладки «Отдых и имущество».
function nightlifeHTML() {
    var v = vices();
    var alc = v.alcohol || 0, drg = v.drugs || 0;
    var statusLine = '';
    if (alc >= 5 || drg >= 3) {
        statusLine = '<div class="small" style="color:#ef9bb0;margin-top:10px">⚠️ Признаки зависимости: ' +
            (alc >= 5 ? 'алкоголь ' : '') + (drg >= 3 ? '· вещества ' : '') +
            '— это бьёт по здоровью и может привести к проблемам с полицией и увольнению.</div>';
    } else if (alc >= 3 || drg >= 1) {
        statusLine = '<div class="small muted" style="margin-top:10px">Частота: алкоголь — ' + alc + ', вещества — ' + drg + '. Пока это ещё не привычка, но счётчик растёт.</div>';
    }
    return '<hr><div class="section-title">🍸 Ночная жизнь и привычки</div>' +
        '<p class="small muted" style="margin-bottom:12px">Бары, ночные клубы, алкоголь и запрещённые вещества. Веселье здесь оплачивается здоровьем — а иногда ещё и штрафами, судимостями и работой.</p>' +
        '<div class="grid two">' +
        '<div class="action"><div style="font-size:25px">🍺</div><b>Бар</b><span class="small muted">' + fmt(localCost(350)) + ' · +10 счастья · −8 энергии · случайные события: знакомство, передряга · с 16 лет</span><button class="btn" data-action="bar" ' + (p.age < 16 ? 'disabled' : '') + '>Зайти в бар</button></div>' +
        '<div class="action"><div style="font-size:25px">🎧</div><b>Ночной клуб</b><span class="small muted">' + fmt(localCost(900)) + ' · +16 счастья · −14 энергии · больше знакомств и риска · с 18 лет</span><button class="btn" data-action="club" ' + (p.age < 18 ? 'disabled' : '') + '>Пойти в клуб</button></div>' +
        '<div class="action"><div style="font-size:25px">🍷</div><b>Алкоголь дома</b><span class="small muted">' + fmt(localCost(120)) + ' · +14 счастья · −6 здоровья · −3 энергии · риск штрафа · с 16 лет</span><button class="btn" data-action="drink" ' + (p.age < 16 ? 'disabled' : '') + '>Выпить</button></div>' +
        '<div class="action"><div style="font-size:25px">💊</div><b>Запрещённые вещества</b><span class="small muted">' + fmt(localCost(500)) + ' · +24 счастья · −14 здоровья · риск полиции и увольнения · с 18 лет</span><button class="btn red" data-action="drugs" ' + (p.age < 18 ? 'disabled' : '') + '>Употребить</button></div>' +
        '</div>' + statusLine;
}

// === Транспорт, права и кредиты ===

// Аннуитетный ежегодный платёж по кредиту (равными долями с процентами).
function annualPayment(principal, rate, years) {
    if (rate <= 0) return principal / years;
    return principal * rate / (1 - Math.pow(1 + rate, -years));
}

// Текущие ежегодные расходы на авто (бензин и обслуживание).
function carUpkeep() {
    return p.car ? localCost(p.car.upkeep) : 0;
}

// === Расстояния и путешествия ===

// Добраться на машине / поездом можно внутри страны и между сухопутными соседями.
function landConnected(fromCode, toCode) {
    if (fromCode === toCode) return true;
    var a = roadNeighbors[fromCode] || [];
    var b = roadNeighbors[toCode] || [];
    return a.indexOf(toCode) !== -1 || b.indexOf(fromCode) !== -1;
}

// «На расстоянии» — родственник или старый друг остался в родном городе после переезда.
// Партнёр, супруг и дети считаются живущими вместе с героем, поэтому не отмечаются.
function isDistant(r) {
    if (!r || r.dead) return false;
    var eligible = r.sibling || ['Родитель', 'Отчим', 'Мачеха', 'Друг', 'Лучший друг'].indexOf(r.status) !== -1;
    if (!eligible) return false;
    if (!r.homeCity && !r.homeCountry) return false;
    return r.homeCity !== p.city || r.homeCountry !== p.countryCode;
}

// Метка «На расстоянии» для карточки близкого.
function distantPill(r) {
    return isDistant(r) ? ' · <span class="pill">🌍 На расстоянии</span>' : '';
}

// Запомнить родной город близких перед переездом героя — они остаются там.
function anchorRelativesToHome() {
    (p.relationships || []).forEach(function (r) {
        if (!r.homeCity && !r.homeCountry) {
            r.homeCity = p.city;
            r.homeCountry = p.countryCode;
        }
    });
}

// Стоимость билетов, чтобы навестить близкого (в валюте текущей страны героя).
function visitTicketCost(r) {
    var sameCountry = r.homeCountry === p.countryCode || !r.homeCountry;
    var base = sameCountry ? 500 : Math.round(moveCostBase(p.countryCode, r.homeCountry) * 0.35);
    return localCost(base);
}

// Базовая стоимость поездки до показа localCost: зависит от направления, дней, класса,
// транспорта и числа попутчиков. На своей машине дорожная часть не дорожает —
// доплата идёт только за жильё и питание (меньший коэффициент).
function tripCostBase(internal, fromCode, toCode, days, clsFactor, transport, compCount) {
    var base = internal ? 900 : Math.round(moveCostBase(fromCode, toCode) * 0.5);
    var daysFactor = days / 7;
    var transportFactor = transport === 'plane' ? 1 : transport === 'train' ? 0.75 : 0.45;
    var compFactor = 1 + (compCount || 0) * (transport === 'car' ? 0.3 : 0.6);
    return Math.round(base * daysFactor * clsFactor * transportFactor * compFactor);
}

// Кого можно взять в поездку: партнёр/супруг, дети, родители, отчим/мачеха и лучший друг.
function companionOptions() {
    var opts = [];
    var partner = currentPartner();
    if (partner) opts.push({ idx: p.relationships.indexOf(partner), label: '💕 ' + roleLabel(partner) + ' — ' + partner.name });
    (p.relationships || []).forEach(function (r, i) {
        if (r.dead) return;
        if (r.status === 'Ребёнок') opts.push({ idx: i, label: '🧸 Ребёнок — ' + r.name });
        else if (r.status === 'Родитель' || r.status === 'Отчим' || r.status === 'Мачеха') opts.push({ idx: i, label: '👪 ' + roleLabel(r) + ' — ' + r.name });
        else if (r.status === 'Лучший друг') opts.push({ idx: i, label: '⭐ ' + roleLabel(r) + ' — ' + r.name });
    });
    return opts;
}

// Восстановление счастья и энергии за поездку (сильно зависит от дней и класса).
function tripHappyGain(days, clsFactor) {
    return clamp(Math.round((8 + days * 1.5) * ((clsFactor + 1) / 2)), 5, 90);
}
function tripEnergyGain(days) {
    return clamp(Math.round(12 + days * 1.6), 5, 100);
}

// Оценка кредитного рейтинга для шапки профиля и сайдбара.
function creditRatingLabel() {
    if (p.creditBlocked) return '🚫 Заблокирован';
    if (p.creditScore >= 75) return 'Отличный';
    if (p.creditScore >= 50) return 'Хороший';
    if (p.creditScore >= 30) return 'Средний';
    return 'Плохой';
}

// Партнёр или супруг героя (для последствий долгов).
function currentPartner() {
    return (p.relationships || []).filter(function (x) {
        return !x.dead && (x.status === 'Супруг' || x.status === 'Партнёр');
    })[0] || null;
}

// Проверка банка перед выдачей кредита: история, работа, доход и текущая долговая нагрузка.
// Возвращает причину отказа (строку) либо null, если банк одобряет кредит.
function creditDecision(newPayment) {
    if (p.creditBlocked) return 'Банк отказал: из-за прошлых долгов и просрочек тебе временно заблокированы новые кредиты.';
    if (!p.job || !p.salary) return 'Банк отказал: нет стабильного источника дохода — сначала нужно устроиться на работу.';
    if (p.experience < 1) return 'Банк отказал: слишком маленький стаж работы, банк не видит надёжного дохода.';
    if (p.creditScore < 30) return 'Банк отказал: плохая кредитная история из-за прежних просрочек.';
    if ((p.credits || []).length >= 3) return 'Банк отказал: у тебя уже открыто слишком много кредитов.';
    var existing = (p.credits || []).reduce(function (s, c) { return s + c.payment; }, 0);
    if (existing + newPayment > p.salary * 0.5) {
        return 'Банк отказал: платежи по кредитам превысят половину твоего дохода (' + fmt(p.salary) + '/год).';
    }
    return null;
}

// Последствия долгов: судебные приставы описывают и продают имущество в счёт погашения долга.
function bailiffAction() {
    if (p.car) {
        var carSale = Math.round(localCost(p.car.price) * 0.6);
        p.money += carSale;
        log('⚖️ Судебные приставы изъяли и продали твою машину (' + p.car.name + ') за ' + fmt(carSale) + ' в счёт долга.');
        p.car = null;
    } else if (p.home === 'Собственная квартира') {
        var homeSale = Math.round(houseCost() * 0.6);
        p.money += homeSale;
        log('⚖️ Судебные приставы изъяли твою квартиру и продали её за ' + fmt(homeSale) + ' в счёт долга.');
        p.home = 'Съёмная квартира';
        p.rent = rentCost();
    } else {
        return false;
    }
    p.creditBlocked = true;
    p.creditScore = Math.max(0, p.creditScore - 30);
    change('happy', -20);
    var partner = currentPartner();
    if (partner) partner.closeness = clamp(partner.closeness - 20);
    log('🚫 Из-за долгов банки временно отказывают тебе в новых кредитах.');
    return true;
}

// Текущее экономическое настроение страны (бум / кризис) для шапки профиля.
function economyMoodLabel() {
    if (!p || !p.economyState || !p.economyYears) return '';
    var sign = p.economyState === 'boom' ? '📈 Экономический бум' : '📉 Экономический кризис';
    return sign + ' ' + currentCountry().where + ' · ещё ' + p.economyYears + ' ' + yearsWord(p.economyYears);
}

// Установить экономическое настроение страны на несколько лет (влияет на цены и зарплаты).
function setEconomyMood(state, years) {
    p.economyState = state;
    p.economyYears = years;
    p.economyMod = state === 'boom' ? 1.18 : state === 'crisis' ? 0.82 : 1;
    if (p.job) syncSalary();
}

// === Хобби и увлечения ===

function hobbyByCode(code) {
    return hobbies.filter(function (h) { return h.code === code; })[0] || null;
}

// Состояние навыка игрока в хобби: уровень и накопленный прогресс.
function hobbyState(code) {
    if (!p.hobbies) p.hobbies = {};
    if (!p.hobbies[code]) p.hobbies[code] = { lvl: 0, progress: 0 };
    return p.hobbies[code];
}

function hobbyLevelName(lvl) {
    return hobbyLevels[Math.max(0, Math.min(hobbyLevels.length - 1, lvl))];
}

// Сколько занятий нужно до следующего уровня.
function hobbyProgressNeed(lvl) {
    return (lvl + 1) * 4;
}

// Знакомство с единомышленником на занятии хобби — новый друг.
function makeHobbyFriend(h) {
    var gender = Math.random() < 0.5 ? 'М' : 'Ж';
    var ageF = Math.max(15, p.age + Math.floor(Math.random() * 9) - 4);
    var prof = careerProfile(ageF);
    var f = {
        name: firstNameFor(gender) + ' ' + randomSurname(gender),
        status: 'Друг',
        gender: gender,
        age: ageF,
        education: prof.education,
        profession: prof.profession,
        appearance: makeAppearance(gender),
        closeness: 45 + Math.floor(Math.random() * 21),
        wealth: rnd(wealthLevels),
        hobbyCode: h.code
    };
    p.relationships.push(f);
    log('👥 На занятии «' + h.name + '» ты познакомился(ась) с ' + f.name + ' — единомышленник!');
}

// Занятия хобби: тренировка навыка или участие в конкурсе.
function hobbyAction(code, kind) {
    if (p.dead) return;
    var h = hobbyByCode(code);
    if (!h) return;
    if (p.age < 6) { notify('Хобби станут доступны с 6 лет.'); return; }
    var st = hobbyState(code);
    if (kind === 'contest') {
        if (st.lvl < 1) { notify('Для участия в конкурсе нужен хотя бы уровень «Любитель».'); return; }
        var fee = localCost(300 + st.lvl * 150);
        if (!spend(fee)) return;
        p.actions++;
        if (Math.random() < 0.25 + st.lvl * 0.18) {
            var prize = localCost(800 + st.lvl * 700);
            p.money += prize;
            p.earned += prize;
            change('happy', 12);
            change('int', 3);
            log('🏆 Ты победил(а) в конкурсе по «' + h.name + '» и получил(а) приз ' + fmt(prize) + '!');
            notify('🏆 Победа в конкурсе по «' + h.name + '»! Приз: ' + fmt(prize) + '.');
        } else {
            change('happy', -3);
            log('🏆 Ты участвовал(а) в конкурсе по «' + h.name + '», но призовое место не занял(а).');
        }
        render();
        showTab();
        return;
    }
    // Обычное занятие хобби.
    if (p.energy < h.energy) { notify('Не хватает энергии на занятие хобби (нужно ' + h.energy + ').'); return; }
    if (!spend(localCost(h.cost))) return;
    change('energy', -h.energy);
    var gain = 3 + st.lvl; // на высоких уровнях профильная характеристика растёт быстрее
    change(h.stat, gain);
    change('happy', 6);
    p.actions++;
    st.progress++;
    var leveled = false;
    if (st.lvl < hobbyLevels.length - 1 && st.progress >= hobbyProgressNeed(st.lvl)) {
        st.progress = 0;
        st.lvl++;
        leveled = true;
        change('happy', 6);
        log('🎉 Новый уровень в хобби «' + h.name + '»: ' + hobbyLevelName(st.lvl) + '!');
    } else if (st.lvl >= hobbyLevels.length - 1) {
        st.progress = 0; // мастер: прогресс не растёт, но занятие приносит доход (см. next)
    }
    if (!leveled) log('🎨 Ты позанимался(ась) хобби «' + h.name + '» (' + h.statLabel + ' +' + gain + ', счастье +6).');
    // Знакомство с единомышленниками (с 15 лет, не более 8 друзей).
    if (p.age >= 15 && Math.random() < 0.16) {
        var friendCount = (p.relationships || []).filter(function (x) { return x.status === 'Друг' || x.status === 'Лучший друг'; }).length;
        if (friendCount < 8) makeHobbyFriend(h);
    }
    render();
    showTab();
}

// === Отложенные последствия и хронические заболевания ===

// Поставить отложенное событие-последствие: сработает через delayYears лет.
function scheduleFuture(delayYears, tag, person, extra) {
    if (!p.scheduled) p.scheduled = [];
    p.scheduled.push({ year: p.age + delayYears, tag: tag, person: person || null, extra: extra || null });
}

// Найти описание болезни по коду.
function diseaseByCode(code) {
    return diseases.filter(function (d) { return d.code === code; })[0] || null;
}

// Добавить или усилить болезнь (severity 1–3, не выше 3).
function addDisease(code, severity) {
    if (!p.diseases) p.diseases = [];
    var d = diseaseByCode(code);
    if (!d) return;
    var ex = p.diseases.filter(function (x) { return x.code === code; })[0];
    if (ex) ex.severity = Math.min(3, ex.severity + (severity || 1));
    else p.diseases.push({ code: code, severity: severity || 1 });
}

// Установить хроническое заболевание — теперь это конкретный диагноз из diseases.
function setChronic(name) {
    var code = name === 'Хроническая травма' ? 'trauma' : rnd(['hypertension', 'allergy', 'burnout', 'gastritis']);
    addDisease(code, 2);
}

// Блок «Здоровье» для вкладки «Отдых»: активные диагнозы и лечение.
function healthScreen() {
    var list = p.diseases || [];
    var h = '<hr><div class="section-title">🩺 Здоровье</div>';
    if (!list.length) {
        h += '<div class="action"><span class="small muted">Активных диагнозов нет. Береги здоровье — болезни снижают его каждый год, а лечатся у врача или лекарствами.</span></div>';
        return h;
    }
    h += list.map(function (d) {
        var info = diseaseByCode(d.code);
        if (!info) return '';
        var sevName = d.severity >= 3 ? 'тяжёлая форма' : d.severity === 2 ? 'умеренная форма' : 'лёгкая форма';
        var docCost = localCost(info.doctor * d.severity);
        var medsCost = localCost(info.meds * d.severity);
        return '<div class="action"><div class="flex between center" style="gap:8px"><b>' + info.emoji + ' ' + info.name + '</b><span class="pill">' + sevName + '</span></div>' +
            '<div class="small muted">' + info.desc + '</div>' +
            '<div class="small muted">Каждый год: ❤️ ' + info.health * d.severity + ' · ⚡ ' + info.energy * d.severity + ' · 😊 ' + info.happy * d.severity + '</div>' +
            '<div class="grid two" style="margin-top:6px">' +
            '<button class="btn" data-treat="' + info.code + '|doctor">🩺 Врач · ' + fmt(docCost) + '</button>' +
            '<button class="btn" data-treat="' + info.code + '|meds">💊 Лекарства · ' + fmt(medsCost) + '</button>' +
            '</div></div>';
    }).join('');
    return h;
}

// Лечение болезни: 'doctor' — гарантированно снижает severity, 'meds' — с шансом.
function treatDisease(code, method) {
    var info = diseaseByCode(code);
    if (!info || !p.diseases) return;
    var d = p.diseases.filter(function (x) { return x.code === code; })[0];
    if (!d) return;
    var cost = localCost((method === 'doctor' ? info.doctor : info.meds) * d.severity);
    if (!spend(cost)) return;
    var cured = false;
    if (method === 'doctor') {
        d.severity--;
        cured = d.severity <= 0;
        log('🩺 Врач помог с «' + info.name + '»' + (cured ? ' — ты полностью вылечился(ась)!' : ' — состояние улучшилось.'));
    } else {
        if (Math.random() < 0.65) {
            d.severity--;
            cured = d.severity <= 0;
            log('💊 Лекарства помогли с «' + info.name + '»' + (cured ? ' — ты полностью вылечился(ась)!' : ' — стало немного легче.'));
        } else {
            log('💊 Лекарства от «' + info.name + '» почти не помогли — стоит обратиться к врачу.');
            change('happy', -2);
        }
    }
    if (cured) {
        p.diseases = p.diseases.filter(function (x) { return x.code !== code; });
        change('happy', 8);
    }
    p.actions++;
    render();
    showTab();
}

// Собрать события-последствия, срок которых наступил в этом году.
function scheduledEvents() {
    if (!p.scheduled || !p.scheduled.length) return [];
    var due = p.scheduled.filter(function (x) { return x.year <= p.age; });
    p.scheduled = p.scheduled.filter(function (x) { return x.year > p.age; });
    var out = [];
    due.forEach(function (entry) {
        var ev = resolveScheduled(entry);
        if (ev) out.push(ev);
    });
    return out;
}

// Превратить отложенное последствие в событие с выбором.
function resolveScheduled(entry) {
    var r = entry.person;
    if (entry.tag === 'friendRescue') {
        if (!r || r.dead) return null;
        return {
            t: '🤝 Старый друг помнит добро',
            d: 'Пять лет назад ты выручил(а) ' + r.name + ' в трудную минуту. Сегодня ' + r.name + ' решил(а) отблагодарить тебя.',
            c: [
                ['Принять благодарность', function () { var g = localCost(800); p.money += g; p.earned += g; r.closeness = clamp(r.closeness + 10); change('happy', 8); }, 'Друг отблагодарил тебя деньгами и тёплыми словами.'],
                ['Отказаться — друзья помогают бескорыстно', function () { r.closeness = clamp(r.closeness + 16); change('happy', 10); }, r.name + ' был(а) тронут(а) твоим бескорыстием — дружба стала крепче.']
            ]
        };
    }
    if (entry.tag === 'friendOffended') {
        if (!r || r.dead) return null;
        return {
            t: '😔 Старая обида не забыта',
            d: 'Помня прошлую ссору, ' + r.name + ' держится от тебя на расстоянии и неохотно идёт на контакт.',
            c: [
                ['Попробовать помириться', function () { if (Math.random() < 0.5) { r.closeness = clamp(r.closeness + 20); change('happy', 6); } else { r.closeness = clamp(r.closeness - 8); change('happy', -4); } }, 'Ты попытался(ась) наладить отношения с ' + r.name + '.'],
                ['Оставить как есть', function () { r.closeness = clamp(r.closeness - 10); change('happy', -3); }, 'Обида так и осталась между вами.']
            ]
        };
    }
    if (entry.tag === 'goodAdvice') {
        if (!r || r.dead) return null;
        return {
            t: '🎉 Совет принёс плоды',
            d: 'Когда-то ты дал(а) ' + r.name + ' хороший совет, и теперь это помогло ему(ей) добиться успеха в жизни.',
            c: [
                ['Искренне порадоваться', function () { r.closeness = clamp(r.closeness + 12); change('happy', 10); var g = localCost(500); p.money += g; p.earned += g; }, r.name + ' поблагодарил(а) тебя и подарил(а) подарок в знак признательности.'],
                ['Скромно принять похвалу', function () { r.closeness = clamp(r.closeness + 8); change('happy', 6); }, 'Приятно сознавать, что твой совет помог близкому человеку.']
            ]
        };
    }
    return null;
}

// Инициатива близких: друзья, партнёр или дети зовут куда-то, а родители — в семейную поездку.
function familyInitiativeEvent() {
    var people = (p.relationships || []).filter(function (x) { return !x.dead; });
    if (!people.length) return null;
    if (Math.random() > 0.6) return null;
    var parents = people.filter(function (x) { return x.status === 'Родитель'; });
    var kids = people.filter(function (x) { return x.status === 'Ребёнок' && x.age >= 5; });
    var partner = currentPartner();
    var friends = people.filter(function (x) { return x.status === 'Друг'; });
    var kinds = [];
    if (p.age >= 8 && p.age <= 40 && parents.length) kinds.push('parentTrip');
    if (kids.length) kinds.push('kidOuting');
    if (partner) kinds.push('partnerOuting');
    if (friends.length) kinds.push('friendOuting');
    if (!kinds.length) return null;
    var kind = rnd(kinds);
    if (kind === 'parentTrip') {
        var cost = localCost(1200);
        return {
            t: '🧳 Родители зовут в путешествие',
            d: 'Родители предлагают вместе поехать в семейное путешествие. Поездка обойдётся примерно в ' + fmt(cost) + '.',
            c: [
                ['Согласиться и поехать', function () {
                    if (p.money >= cost) { spend(cost); change('happy', 16); change('energy', 6); parents.forEach(function (x) { x.closeness = clamp(x.closeness + 10); }); }
                    else { change('happy', -4); }
                }, 'Семейное путешествие сплотило вас и подарило много впечатлений.'],
                ['Отказаться', function () { parents.forEach(function (x) { x.closeness = clamp(x.closeness - 8); }); change('happy', -3); }, 'Родители расстроились, что ты не поехал(а) с ними.']
            ]
        };
    }
    if (kind === 'kidOuting') {
        var child = rnd(kids);
        return {
            t: '🧸 ' + child.name + ' зовёт погулять',
            d: 'Твой ребёнок ' + child.name + ' очень хочет провести с тобой день — сходить куда-нибудь вместе.',
            c: [
                ['Провести день с ребёнком', function () { child.closeness = clamp(child.closeness + 12); child.happiness = clamp((child.happiness || 70) + 10); change('happy', 8); change('energy', -4); }, 'Вы отлично провели время вместе с ' + child.name + '.'],
                ['Отложить на потом', function () { child.closeness = clamp(child.closeness - 8); child.happiness = clamp((child.happiness || 70) - 6); change('happy', -3); }, child.name + ' немного расстроился(ась).']
            ]
        };
    }
    if (kind === 'partnerOuting') {
        return {
            t: '💞 ' + partner.name + ' зовёт на свидание',
            d: partner.name + ' предлагает устроить совместный вечер. Как поступишь?',
            c: [
                ['Согласиться и устроить романтику', function () { if (p.money >= localCost(400)) spend(localCost(400)); partner.closeness = clamp(partner.closeness + 12); change('happy', 10); }, 'Вечер прошёл прекрасно, вы стали ещё ближе.'],
                ['Отказаться из-за дел', function () { partner.closeness = clamp(partner.closeness - 10); change('happy', -3); }, partner.name + ' расстроился(ась), что ты нашёл(ла) время на всё, кроме него(неё).']
            ]
        };
    }
    var friend = rnd(friends);
    return {
        t: '☕ ' + friend.name + ' зовёт погулять',
        d: friend.name + ' предлагает сходить вместе в кино или кафе.',
        c: [
            ['Согласиться', function () { if (p.money >= localCost(250)) spend(localCost(250)); friend.closeness = clamp(friend.closeness + 10); change('happy', 7); }, 'Вы весело провели время с ' + friend.name + '.'],
            ['Отказаться', function () { friend.closeness = clamp(friend.closeness - 7); change('happy', -2); }, friend.name + ' немного расстроился(ась).']
        ]
    };
}

// === Векторные иллюстрации автомобилей ===
// SVG-рендер кузова сбоку: силуэт зависит от body (sedan/hatch/suv/sport/retro/electric),
// цвет — от paint, диски и фары рисуются автоматически.

// Осветлить/затемнить hex-цвет на amt (-255..255).
function shadeColor(hex, amt) {
    var n = parseInt(hex.replace('#', ''), 16);
    var r = Math.max(0, Math.min(255, (n >> 16) + amt));
    var g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    var b = Math.max(0, Math.min(255, (n & 255) + amt));
    return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

// Силуэты кузовов (вид сбоку, viewBox 0 0 220 96, колёса cx 62/158, cy 82).
var CAR_BODIES = {
    sedan: {
        body: 'M14 66 C14 60 18 56 26 55 L44 52 C56 38 78 32 108 32 L152 34 C176 36 192 44 200 56 L206 62 C208 65 207 68 204 69 L198 72 L22 72 C17 72 14 70 14 66 Z',
        glass: 'M58 50 L80 38 L118 38 L140 45 L150 51 Z'
    },
    hatch: {
        body: 'M16 66 C16 60 20 56 28 55 L46 51 C58 37 80 31 110 31 L150 34 C172 37 186 46 194 57 L200 63 C202 66 201 69 198 70 L192 72 L24 72 C19 72 16 70 16 66 Z',
        glass: 'M60 48 L82 37 L116 37 L136 43 L146 49 Z'
    },
    suv: {
        body: 'M12 70 L14 44 C15 38 20 34 28 33 L60 31 C80 30 110 30 140 32 C168 34 186 40 194 50 L202 60 C204 63 203 68 200 70 Z',
        glass: 'M64 46 L86 36 L114 36 L132 42 L142 47 Z'
    },
    sport: {
        body: 'M10 64 C10 58 16 54 30 52 C60 44 100 38 140 38 C168 38 186 44 196 52 L204 58 C206 61 205 64 202 65 L196 68 L18 68 C13 68 10 67 10 64 Z',
        glass: 'M78 46 L100 40 L132 40 L148 46 Z',
        spoiler: true
    },
    retro: {
        body: 'M20 66 C20 58 26 54 38 53 C52 36 80 30 112 30 C140 30 162 36 176 46 C188 52 196 58 200 64 L202 68 L26 68 C22 68 20 67 20 66 Z',
        glass: 'M64 48 L84 38 L114 38 L132 44 L140 49 Z'
    },
    electric: {
        body: 'M14 66 C14 60 20 56 30 55 L48 51 C62 37 86 31 116 31 L156 34 C178 37 192 46 200 57 L204 62 C205 65 204 68 201 69 L196 71 L22 71 C17 71 14 69 14 66 Z',
        glass: 'M66 47 L88 37 L118 37 L138 43 L148 49 Z'
    }
};

// carSVG(car, width) — inline-SVG карточка автомобиля. car: {body, paint}.
function carSVG(car, width) {
    var b = CAR_BODIES[(car && car.body) || 'sedan'] || CAR_BODIES.sedan;
    var paint = (car && car.paint) || '#7f8c8d';
    var dark = shadeColor(paint, -45);
    var light = shadeColor(paint, 30);
    var w = width || '100%';
    var svg = '<svg viewBox="0 0 220 96" width="' + w + '" height="auto" style="display:block" aria-hidden="true">';
    // тень под машиной
    svg += '<ellipse cx="110" cy="88" rx="92" ry="6" fill="rgba(0,0,0,.28)"/>';
    // кузов
    svg += '<path d="' + b.body + '" fill="' + paint + '" stroke="' + dark + '" stroke-width="2" stroke-linejoin="round"/>';
    // спойлер спорткара
    if (b.spoiler) svg += '<path d="M186 40 L204 34 L208 40 L192 46 Z" fill="' + dark + '"/>';
    // стёкла салона
    svg += '<path d="' + b.glass + '" fill="rgba(190,225,255,.9)" stroke="' + dark + '" stroke-width="1.5"/>';
    // линия-«пояс» кузова
    svg += '<path d="M20 62 L196 62" stroke="' + dark + '" stroke-width="1" opacity=".35"/>';
    // фары: передняя справа, задняя слева
    svg += '<ellipse cx="199" cy="57" rx="5" ry="3.4" fill="#ffe9a8" stroke="#c9a227" stroke-width="1"/>';
    svg += '<ellipse cx="21" cy="59" rx="4" ry="2.6" fill="#e74c3c" stroke="#a02c22" stroke-width="1"/>';
    // ручка двери
    svg += '<rect x="120" y="52" width="16" height="3.4" rx="1.7" fill="' + dark + '" opacity=".7"/>';
    // колёса: шина + диск +hub
    [[62, 82], [158, 82]].forEach(function (wc) {
        svg += '<circle cx="' + wc[0] + '" cy="' + wc[1] + '" r="13" fill="#1c1f26" stroke="#0c0e12" stroke-width="1.5"/>';
        svg += '<circle cx="' + wc[0] + '" cy="' + wc[1] + '" r="6.4" fill="' + light + '" stroke="' + dark + '" stroke-width="1.2"/>';
        svg += '<circle cx="' + wc[0] + '" cy="' + wc[1] + '" r="1.8" fill="' + dark + '"/>';
        // спицы диска
        svg += '<path d="M' + (wc[0] - 5) + ' ' + wc[1] + ' L' + (wc[0] + 5) + ' ' + wc[1] + ' M' + wc[0] + ' ' + (wc[1] - 5) + ' L' + wc[0] + ' ' + (wc[1] + 5) + '" stroke="' + dark + '" stroke-width="1" opacity=".6"/>';
    });
    svg += '</svg>';
    return svg;
}

// Перекраска личного автомобиля: случайный новый цвет из палитры за деньги.
function repaintCar() {
    if (!p.car) { notify('Сначала купи машину.'); return; }
    var cost = localCost(700);
    if (!spend(cost)) return;
    var cur = carPaints.indexOf(p.car.paint);
    var nextIdx = (cur + 1 + Math.floor(Math.random() * (carPaints.length - 1))) % carPaints.length;
    p.car.paint = carPaints[nextIdx];
    change('happy', 3);
    p.actions++;
    log('🎨 Ты перекрасил(а) ' + p.car.name + ' в новый цвет (' + p.car.paint + ').');
    render();
    showTab();
}

// Блок «Автошкола и транспорт» для вкладки «Отдых и имущество».
function transportScreen() {
    var h = '<hr><div class="section-title">🚗 Автошкола и транспорт</div>';
    if (p.age < 18) {
        return h + '<div class="action"><span class="small muted">Автошкола и покупка машины станут доступны с 18 лет.</span></div>';
    }
    if (!p.license) {
        h += '<div class="action"><div class="flex between center"><b>🎓 Водительские права</b><span class="pill">Нет прав</span></div>' +
            '<span class="small muted">Оплати автошколу и сдай экзамен по ПДД (5 случайных вопросов из банка, нужно 4 верных). Без прав купить машину нельзя. При провале можно пересдать за плату — билет будет новым.</span>' +
            '<button class="btn primary" data-transport="school" ' + (p.money < localCost(1500) ? 'disabled' : '') + '>🎓 Оплатить автошколу · ' + fmt(localCost(1500)) + '</button></div>';
        return h;
    }
    h += '<div class="action"><div class="flex between center"><b>🪪 Водительские права</b><span class="pill">Есть</span></div>' +
        (p.car
            ? '<div class="car-art" style="max-width:340px;margin:8px 0">' + carSVG(p.car) + '</div>' +
              '<span class="small muted">Текущая машина: <b>' + p.car.name + '</b> · цвет ' + p.car.paint + ' · расходы ' + fmt(localCost(p.car.upkeep)) + '/год</span>' +
              '<button class="btn" data-transport="repaint" style="margin-top:8px">🎨 Перекрасить · ' + fmt(localCost(700)) + '</button>'
            : '<span class="small muted">У тебя пока нет машины. Выбери автомобиль в салоне ниже.</span>') + '</div>';
    h += '<div class="action"><b>🏦 Условия банка для автокредита и ипотеки</b><span class="small muted">Нужны стабильная работа (стаж от 1 года), доход, из которого платежи составят не более половины, хорошая кредитная история и не более 3 активных кредитов. При просрочках банк отказывает с объяснением причины.</span></div>';
    h += '<div class="grid two" style="margin-top:9px">' + carShop.map(function (car, i) {
        var price = localCost(car.price);
        var owned = p.car && p.car.name === car.name;
        return '<div class="action"><div class="car-art">' + carSVG(car) + '</div><div class="flex between center" style="gap:8px"><b>' + car.name + '</b><span class="pill">' + car.cls + '</span></div>' +
            '<div class="money" style="font-weight:800">' + fmt(price) + '</div>' +
            '<div class="small muted">' + car.desc + '</div>' +
            '<div class="small muted">⛽ Расходы: ' + fmt(localCost(car.upkeep)) + '/год · 😊 +' + car.happy + ' · ✨ +' + car.looks + '%</div>' +
            '<button class="btn ' + (owned ? 'green' : '') + '" data-transport="car" data-car="' + i + '" ' + (owned ? 'disabled' : '') + '>' + (owned ? '🚗 Текущая машина' : '💵 Купить · ' + fmt(price)) + '</button>' +
            '<button class="btn" data-transport="carCredit" data-car="' + i + '" ' + (owned ? 'disabled' : '') + '>🏦 В кредит (взнос 25%)</button>' +
            '</div>';
    }).join('') + '</div>';
    return h;
}

// Блок «Конструктор путешествий» и кнопка «Покататься» для вкладки «Отдых и имущество».
function travelScreen() {
    var h = '<hr><div class="section-title">🧳 Конструктор путешествий</div>';
    if (p.age < 18) {
        return h + '<div class="action"><span class="small muted">Поездки и путешествия станут доступны с 18 лет.</span></div>';
    }
    if (p.license && p.car) {
        h += '<div class="action"><div class="flex between center" style="gap:8px"><div><b>🚗 Покататься по городу / за город</b><div class="small muted">' + fmt(localCost(150)) + ' на бензин · +7 счастья · -4 энергии · небольшой шанс дорожного события</div></div><button class="btn" data-action="drive">Поехать</button></div></div>';
    } else if (p.license) {
        h += '<div class="action"><span class="small muted">🚗 Кнопка «Покататься» появится, когда ты купишь машину в автосалоне выше.</span></div>';
    }
    h += '<div class="action"><div class="flex between center" style="gap:8px"><div><b>🧳 Спланировать путешествие</b><div class="small muted">Выбери направление (город внутри страны или другую страну), 3 / 7 / 14 дней, класс отдыха и транспорт: самолёт, поезд или своя машина.</div></div><button class="btn primary" data-action="trip">Спланировать</button></div></div>';
    return h;
}

// Поездка на своей машине «покататься»: повышает счастье, расходует бензин,
// с небольшим шансом случается случайное дорожное событие.
function driveAround() {
    if (!p.license || !p.car) { notify('Для поездок нужны водительские права и личный автомобиль.'); return; }
    if (!spend(localCost(150))) return;
    change('happy', 7);
    change('energy', -4);
    p.actions++;
    log('🚗 Ты прокатился(ась) по городу и за город на ' + p.car.name + '. Настроение улучшилось.');
    if (Math.random() < 0.22) {
        var ev = rnd(roadEvents);
        event(ev.t, ev.d, ev.c.map(toChoice));
    }
}

// Конструктор путешествий: направление, длительность, класс отдыха и транспорт.
function openTripPlanner() {
    if (p.age < 18) { notify('Путешествия станут доступны с 18 лет.'); return; }
    var from = currentCountry();
    $('modal').innerHTML = '<div style="font-size:22px;font-weight:900">🧳 Конструктор путешествий</div>' +
        '<p class="small muted" style="margin:8px 0 12px">Откуда: <b>' + from.flag + ' ' + p.city + ', ' + from.name + '</b><br>Баланс: <b class="money">' + fmt(p.money) + '</b> <span class="small muted">(' + fmtUSD(p.money) + ')</span></p>' +
        '<label class="small muted">Направление — страна</label>' +
        '<select id="tripCountry" class="btn" style="width:100%;margin:5px 0 11px">' + countryOptionsHTML(p.countryCode) + '</select>' +
        '<label class="small muted">Город</label>' +
        '<select id="tripCity" class="btn" style="width:100%;margin:5px 0 11px"></select>' +
        '<label class="small muted">Длительность</label>' +
        '<select id="tripDays" class="btn" style="width:100%;margin:5px 0 11px"><option value="3">3 дня</option><option value="7" selected>7 дней</option><option value="14">14 дней</option></select>' +
        '<label class="small muted">Класс отдыха</label>' +
        '<select id="tripClass" class="btn" style="width:100%;margin:5px 0 11px">' + tripClasses.map(function (c) { return '<option value="' + c.code + '">' + c.emoji + ' ' + c.name + '</option>'; }).join('') + '</select>' +
        '<label class="small muted">Транспорт</label>' +
        '<select id="tripTransport" class="btn" style="width:100%;margin:5px 0 11px"></select>' +
        '<label class="small muted">👥 Попутчики (необязательно)</label>' +
        '<div id="tripCompanions" class="small" style="margin:5px 0 11px"></div>' +
        '<div class="small muted" id="tripHint" style="margin-bottom:9px"></div>' +
        '<div class="flex gap" style="margin-top:6px"><button class="btn" id="cancelTrip" style="flex:1">Отмена</button><button class="btn primary" id="doTrip" style="flex:1">Поехать</button></div>';
    $('overlay').classList.remove('hidden');
    var fillCities = function () {
        var c = countries[+$('tripCountry').value];
        var keep;
        if (c.code === p.countryCode) {
            keep = c.cities.filter(function (x) { return x !== p.city; })[0] || p.city;
        } else {
            keep = c.cities[0];
        }
        $('tripCity').innerHTML = c.cities.map(function (city) {
            return '<option value="' + city + '"' + (city === keep ? ' selected' : '') + '>' + city + '</option>';
        }).join('');
    };
    var fillTransport = function () {
        var c = countries[+$('tripCountry').value];
        var internal = (c.code === p.countryCode);
        var land = landConnected(p.countryCode, c.code);
        var cur = $('tripTransport').value;
        var opts = [
            { code: 'plane', name: '✈️ Самолёт', ok: true },
            { code: 'train', name: '🚆 Поезд', ok: (internal || land) },
            { code: 'car', name: '🚗 На своей машине', ok: (internal || land) && !!p.license && !!p.car }
        ];
        $('tripTransport').innerHTML = opts.map(function (o) {
            return '<option value="' + o.code + '"' + (o.ok ? '' : ' disabled') + '>' + o.name + (o.ok ? '' : ' — недоступно') + '</option>';
        }).join('');
        var okCur = opts.some(function (o) { return o.code === cur && o.ok; });
        var firstOk = opts.filter(function (o) { return o.ok; })[0] || opts[0];
        $('tripTransport').value = okCur ? cur : firstOk.code;
    };
    var updateHint = function () {
        var c = countries[+$('tripCountry').value];
        var city = $('tripCity').value;
        var days = +$('tripDays').value;
        var cls = tripClasses.filter(function (x) { return x.code === $('tripClass').value; })[0] || tripClasses[0];
        var transport = $('tripTransport').value;
        var internal = (c.code === p.countryCode);
        if (internal && city === p.city) {
            $('tripHint').innerHTML = '🏙️ Ты уже живёшь в этом городе. Выбери другой город или другую страну.';
            return;
        }
        var compCount = $('tripCompanions').querySelectorAll('.trip-comp:checked').length;
        var cost = localCost(tripCostBase(internal, p.countryCode, c.code, days, cls.factor, transport, compCount));
        var happyGain = tripHappyGain(days, cls.factor) + (compCount ? 4 * compCount : 0);
        var energyGain = tripEnergyGain(days);
        var place = internal ? ('в ' + city + ', ' + c.name) : (c.flag + ' ' + (c.acc || c.where));
        var transportLabel = transport === 'plane' ? 'самолётом' : transport === 'train' ? 'поездом' : 'на своей машине';
        var leaveNote = p.job ? (p.lastVacationYear === p.age ? '<br>⚠️ Отпуск на этот год уже использован.' : '<br>🏖️ Поездка использует твой отпуск за этот год.') : '';
        var compNote = compCount ? '<br>👥 Попутчиков: ' + compCount + ' — стоимость выше, но близость с ними сильно вырастет' + (transport === 'car' ? ' (на своей машине дорожная часть не дорожает).' : '.') : '';
        $('tripHint').innerHTML = '🧳 Поездка ' + place + ' ' + transportLabel + ' на ' + days + ' дней, класс «' + cls.name + '».<br>Стоимость: <b class="money">' + fmt(cost) + '</b> <span class="muted">(' + fmtUSD(cost) + ')</span>.<br>Эффект: 😊 +' + happyGain + ' счастья · ⚡ +' + energyGain + ' энергии.' + compNote + leaveNote;
    };
    var fillCompanions = function () {
        var opts = companionOptions();
        $('tripCompanions').innerHTML = opts.length
            ? opts.map(function (o) {
                return '<label style="display:block;margin:4px 0;cursor:pointer"><input type="checkbox" class="trip-comp" value="' + o.idx + '" style="margin-right:7px">' + escapeHTML(o.label) + '</label>';
            }).join('')
            : '<span class="muted">Сейчас некого взять с собой.</span>';
    };
    $('tripCountry').onchange = function () { fillCities(); fillTransport(); updateHint(); };
    $('tripCity').onchange = updateHint;
    $('tripDays').onchange = updateHint;
    $('tripClass').onchange = updateHint;
    $('tripTransport').onchange = updateHint;
    $('tripCompanions').addEventListener('change', updateHint);
    fillCities();
    fillTransport();
    fillCompanions();
    updateHint();
    $('cancelTrip').onclick = function () { $('overlay').classList.add('hidden'); };
    $('doTrip').onclick = function () {
        var c = countries[+$('tripCountry').value];
        var city = $('tripCity').value;
        var compIdxs = [];
        $('tripCompanions').querySelectorAll('.trip-comp:checked').forEach(function (cb) { compIdxs.push(+cb.value); });
        doTrip(c.code, city, +$('tripDays').value, $('tripClass').value, $('tripTransport').value, compIdxs);
    };
}

// Совершить поездку: проверка транспорта и отпуска, попутчики, списание,
// восстановление, рост близости и событие.
function doTrip(toCode, city, days, clsCode, transport, compIdxs) {
    var from = currentCountry();
    var target = getCountry(toCode) || from;
    var internal = (target.code === from.code);
    if (internal && city === p.city) { notify('Ты уже находишься в этом городе.'); return; }
    var cls = tripClasses.filter(function (x) { return x.code === clsCode; })[0] || tripClasses[0];
    var land = landConnected(from.code, target.code);
    if (transport === 'car' && !(p.license && p.car && (internal || land))) { notify('На своей машине сюда не добраться: нужны права, автомобиль и сухопутная доступность страны.'); return; }
    if (transport === 'train' && !(internal || land)) { notify('Поездом сюда не добраться — между странами нет сухопутного сообщения.'); return; }
    if (p.job && p.lastVacationYear === p.age) { notify('Для поездки нужен отпуск, но ты уже брал(а) отпуск в этом году. Попробуй в следующем.'); return; }
    var companions = (compIdxs || []).map(function (i) { return p.relationships[i]; }).filter(function (r) { return r && !r.dead; });
    var compCount = companions.length;
    var cost = localCost(tripCostBase(internal, from.code, target.code, days, cls.factor, transport, compCount));
    if (!spend(cost)) return;
    if (p.job) p.lastVacationYear = p.age;
    var happyGain = tripHappyGain(days, cls.factor) + (compCount ? 4 * compCount : 0);
    var energyGain = tripEnergyGain(days);
    change('happy', happyGain);
    change('energy', energyGain);
    p.actions++;
    p.lastTripYear = p.age;
    // Общая поездка сильно сближает со всеми участниками.
    var compNames = companions.map(function (r) {
        r.closeness = clamp(r.closeness + 12);
        if ((r.status === 'Друг' || r.status === 'Лучший друг') && r.closeness > 80) r.status = 'Лучший друг';
        r.updated = p.age;
        return r.name;
    });
    var transportName = transport === 'plane' ? 'самолётом' : transport === 'train' ? 'поездом' : 'на своей машине';
    var place = internal ? ('в ' + city + ', ' + target.name) : (target.flag + ' ' + (target.acc || target.where));
    var compNote = compCount ? ' С тобой были: ' + compNames.join(', ') + ' — близость с ними выросла.' : '';
    log('🧳 Ты отправился(ась) в путешествие ' + transportName + ' ' + place + ' на ' + days + ' дней (класс «' + cls.name + '»). Стоимость: ' + fmt(cost) + '. Счастье +' + happyGain + ', энергия +' + energyGain + '.' + compNote);
    var ev = rnd(tripEvents);
    event(ev.t, ev.d, ev.c.map(toChoice));
    render();
    showTab();
}

// Блок действующих кредитов и ипотеки с кнопкой досрочного погашения.
function creditsScreen() {
    if (!p.credits || !p.credits.length) return '';
    var total = p.credits.reduce(function (s, c) { return s + c.remaining; }, 0);
    var h = '<hr><div class="section-title">💳 Кредиты и ипотека</div><p class="small muted" style="margin-bottom:9px">Остаток долга: <b class="money">' + fmt(total) + '</b>. Платежи списываются каждый год при нажатии «Прожить год».</p>';
    h += p.credits.map(function (c, i) {
        return '<div class="action"><div class="flex between center"><b>' + (c.type === 'house' ? '🏡' : '🚗') + ' ' + c.title + '</b><span class="pill">Осталось ' + c.yearsLeft + ' ' + yearsWord(c.yearsLeft) + '</span></div>' +
            '<div class="small muted">Остаток долга: <b class="money">' + fmt(c.remaining) + '</b> · платёж ' + fmt(c.payment) + '/год · ставка ' + Math.round(c.rate * 100) + '%</div>' +
            '<div class="statbar" style="margin-top:8px"><div class="fill int-fill" style="width:' + Math.round((c.totalYears - c.yearsLeft) / c.totalYears * 100) + '%"></div></div>' +
            '<button class="btn" data-credit="payoff" data-index="' + i + '" ' + (p.money < c.remaining ? 'disabled' : '') + '>💸 Погасить досрочно · ' + fmt(c.remaining) + '</button></div>';
    }).join('');
    return h;
}

// Покупка автомобиля за наличные или в кредит.
function buyCar(index, useCredit) {
    var car = carShop[index];
    if (!car) return;
    if (!p.license) { notify('Сначала получи водительские права в автошколе.'); return; }
    var price = localCost(car.price);
    if (useCredit) {
        var down = Math.round(price * 0.25);
        var principal = price - down;
        var rate = 0.12, years = 3;
        var payment = Math.round(annualPayment(principal, rate, years));
        var reason = creditDecision(payment);
        if (reason) { notify(reason); log('🏦 ' + reason); return; }
        if (p.money < down) { notify('Первый взнос по автокредиту составляет ' + fmt(down) + '.'); return; }
        spend(down);
        p.credits.push({ type: 'car', title: car.name, remaining: principal, rate: rate, yearsLeft: years, totalYears: years, payment: payment });
        log('🚗 Ты купил ' + car.name + ' в кредит. Первый взнос: ' + fmt(down) + ', платёж: ' + fmt(payment) + '/год.');
    } else {
        if (!spend(price)) return;
        log('🚗 Ты купил автомобиль ' + car.name + ' за ' + fmt(price) + '.');
    }
    p.car = car;
    p.appearance.attractiveness = clamp(p.appearance.attractiveness + car.looks);
    change('happy', car.happy);
    p.actions++;
    render();
    showTab();
}

// Покупка квартиры за наличные или в ипотеку.
function buyHouse(useCredit) {
    if (p.home === 'Собственная квартира') return;
    var price = houseCost();
    if (useCredit) {
        var down = Math.round(price * 0.2);
        var principal = price - down;
        var rate = 0.08, years = 15;
        var payment = Math.round(annualPayment(principal, rate, years));
        var reason = creditDecision(payment);
        if (reason) { notify(reason); log('🏦 ' + reason); return; }
        if (p.money < down) { notify('Первый взнос по ипотеке составляет ' + fmt(down) + '.'); return; }
        spend(down);
        p.credits.push({ type: 'house', title: 'Ипотека на квартиру', remaining: principal, rate: rate, yearsLeft: years, totalYears: years, payment: payment });
        log('🏡 Ты купил квартиру в ипотеку. Первый взнос: ' + fmt(down) + ', платёж: ' + fmt(payment) + '/год на ' + years + ' лет.');
    } else {
        if (!spend(price)) return;
        log('🏡 Поздравляем! Ты купил собственную квартиру за ' + fmt(price) + '.');
    }
    p.home = 'Собственная квартира';
    p.rent = 0;
    change('happy', 15);
    p.actions++;
    render();
    showTab();
}

// Досрочное погашение кредита.
function payOffCredit(index) {
    var c = p.credits[index];
    if (!c) return;
    if (p.money < c.remaining) { notify('Для досрочного погашения нужно ' + fmt(c.remaining) + '.'); return; }
    p.money -= c.remaining;
    p.spent += c.remaining;
    p.credits.splice(index, 1);
    p.creditScore = Math.min(100, p.creditScore + 10);
    change('happy', 6);
    p.actions++;
    log('💳 Ты досрочно погасил(а) кредит «' + c.title + '» на сумму ' + fmt(c.remaining) + '. Кредитный рейтинг улучшился.');
    render();
    showTab();
}

// Автошкола: оплата обучения и запуск мини-экзамена по ПДД.
function openDrivingSchool() {
    var cost = localCost(1500);
    if (p.money < cost) { notify('Автошкола стоит ' + fmt(cost) + '.'); return; }
    spend(cost);
    p.actions++;
    log('🎓 Ты записался в автошколу и оплатил обучение: ' + fmt(cost) + '.');
    startDrivingExam();
}

// Экзамен по ПДД: 5 случайных вопросов из банка drivingQuestions (их 18 —
// при пересдаче попадаются новые билеты). Нужно не менее 4 верных ответов.
function startDrivingExam() {
    var examSize = 5;
    var passMark = examSize - 1;
    var pool = drivingQuestions.slice();
    var questions = [];
    for (var i = 0; i < examSize && pool.length; i++) {
        questions.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    }
    var state = { i: 0, correct: 0, questions: questions };
    function renderQuestion() {
        if (state.i >= state.questions.length) { finish(); return; }
        var q = state.questions[state.i];
        $('modal').innerHTML = '<div class="small" style="color:#b5aaff;font-weight:800;letter-spacing:1px">ЭКЗАМЕН ПДД · ВОПРОС ' + (state.i + 1) + ' / ' + state.questions.length + '</div>' +
            '<div style="font-size:19px;font-weight:900;margin:9px 0">' + q.q + '</div>' +
            q.a.map(function (opt, oi) { return '<button class="event-choice" data-opt="' + oi + '">' + opt + '</button>'; }).join('');
        $('overlay').classList.remove('hidden');
        $('modal').querySelectorAll('[data-opt]').forEach(function (b) {
            b.onclick = function () {
                if (Number(b.dataset.opt) === q.correct) state.correct++;
                state.i++;
                renderQuestion();
            };
        });
    }
    function finish() {
        if (state.correct >= passMark) {
            p.license = true;
            change('int', 3);
            p.actions++;
            log('🪪 Ты сдал(а) экзамен по ПДД (' + state.correct + '/' + examSize + ') и получил(а) водительские права!');
            render();
            showTab();
            notify('🎉 Экзамен сдан! Тебе выданы водительские права (' + state.correct + '/' + examSize + '). Теперь можно купить машину в разделе «Автошкола и транспорт».');
        } else {
            log('📝 Ты провалил(а) экзамен по ПДД (' + state.correct + '/' + examSize + '). Можно пересдать за плату.');
            render();
            showTab();
            $('modal').innerHTML = '<div style="font-size:22px;font-weight:900">📝 Экзамен не сдан</div><p class="small muted" style="margin:9px 0 16px">Правильных ответов: ' + state.correct + ' из ' + examSize + '. Нужно минимум ' + passMark + '. При пересдаче будет новый билет — случайные 5 вопросов из банка. Пересдача стоит ' + fmt(localCost(700)) + '.</p>' +
                '<button class="btn primary" style="width:100%" id="retryExam" ' + (p.money < localCost(700) ? 'disabled' : '') + '>🔁 Пересдать · ' + fmt(localCost(700)) + '</button>' +
                '<button class="btn" style="width:100%;margin-top:8px" id="closeExam">Позже</button>';
            $('overlay').classList.remove('hidden');
            $('retryExam').onclick = function () {
                if (!spend(localCost(700))) return;
                p.actions++;
                startDrivingExam();
            };
            $('closeExam').onclick = function () { $('overlay').classList.add('hidden'); };
        }
    }
    renderQuestion();
}

function yearsWord(n) {
    if (n % 10 === 1 && n % 100 !== 11) return 'год';
    if (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) return 'года';
    return 'лет';
}

// Поступление на очередную ступень образования. Стоимость зависит от страны,
// бюджетное место доступно при высоком показателе «Ум».
function enrollProgram(kind, profile) {
    if (p.dead || p.study) return;
    if (kind === 'college') {
        if (eduLevelRank(p.eduLevel) >= 2) { notify('У тебя уже есть образование не ниже среднего специального.'); return; }
        var colYears = randomInt(2, 3);
        var colFee = localCost(1200);
        if (!spend(colFee)) return;
        p.study = { kind: 'college', profile: null, yearsLeft: colYears, total: colYears, facultyName: 'Колледж / техникум', budget: false };
        p.education = 'Студент колледжа';
        log('🏫 Ты поступил(а) в колледж (техникум). Учёба займёт ' + colYears + ' ' + yearsWord(colYears) + '.');
    } else if (kind === 'uni') {
        if (eduLevelRank(p.eduLevel) >= 3) { notify('Высшее образование уже получено.'); return; }
        var fac = faculties.find(function (f) { return f.code === profile; });
        if (!fac) return;
        var uniYears = randomInt(4, 5);
        var budget = p.int >= 70;
        var uniFee = budget ? 0 : localCost(6000);
        if (uniFee > 0) {
            var helpChance = Math.min(0.85, uniHelpChance[p.familyWealth || 'Средний'] + (p.parentCareerBonus || 0) * 0.05);
            if (Math.random() < helpChance) {
                var help = localCost(uniHelpAmount[p.familyWealth || 'Средний']);
                uniFee = Math.max(0, uniFee - help);
                log('👨‍👩‍👧 Родители помогли оплатить обучение: ' + fmt(help) + '.');
            }
        }
        if (!spend(uniFee)) return;
        p.study = { kind: 'uni', profile: profile, yearsLeft: uniYears, total: uniYears, facultyName: fac.name, budget: budget };
        p.education = 'Студент университета';
        log('🎓 Ты поступил(а) в университет на факультет «' + fac.name + '»' + (budget ? ' на бюджет.' : ' (платно).'));
    } else if (kind === 'phd') {
        if (eduLevelRank(p.eduLevel) < 3) { notify('Аспирантура доступна только после высшего образования.'); return; }
        if (p.int < 80) { notify('Для аспирантуры нужен «Ум» не ниже 80%.'); return; }
        var phdBudget = p.int >= 88;
        var phdFee = phdBudget ? 0 : localCost(4000);
        if (!spend(phdFee)) return;
        p.study = { kind: 'phd', profile: p.eduProfile, yearsLeft: 3, total: 3, facultyName: 'Аспирантура', budget: phdBudget };
        p.education = 'Аспирант';
        log('🔬 Ты поступил(а) в аспирантуру.');
    } else {
        return;
    }
    p.actions++;
    render();
    showTab();
}

function randomInt(min, max) {
    return min + Math.floor(Math.random() * (max - min + 1));
}

// Блок «Хобби и увлечения» для вкладки «Развитие»: карточки хобби с уровнем,
// прогрессом, профильной характеристикой и кнопками «Заняться» / «Конкурс».
function hobbiesBlock() {
    var cards = hobbies.map(function (h) {
        var st = hobbyState(h.code);
        var maxLvl = st.lvl >= hobbyLevels.length - 1;
        var need = hobbyProgressNeed(st.lvl);
        var pct = maxLvl ? 100 : Math.round(st.progress / need * 100);
        var practiceCost = localCost(h.cost);
        var canPractice = p.age >= 6 && p.energy >= h.energy && p.money >= practiceCost;
        var contestFee = localCost(300 + st.lvl * 150);
        var canContest = st.lvl >= 1 && p.money >= contestFee;
        return '<div class="action">' +
            '<div class="flex between center"><b>' + h.emoji + ' ' + h.name + '</b><span class="pill">' + hobbyLevelName(st.lvl) + '</span></div>' +
            '<div class="small muted">' + h.desc + '</div>' +
            '<div class="statbar"><div class="fill int-fill" style="width:' + pct + '%"></div></div>' +
            '<div class="small muted" style="margin-top:6px">' + (maxLvl ? 'Максимальный уровень · приносит доход' : 'Прогресс: ' + st.progress + '/' + need) + ' · ' + h.statLabel + ' +' + (3 + st.lvl) + ' · ' + fmt(practiceCost) + ' · −' + h.energy + ' энергии</div>' +
            '<div class="grid two" style="gap:6px;margin-top:8px">' +
            '<button class="btn" data-hobby="' + h.code + '" data-hobby-kind="practice" ' + (canPractice ? '' : 'disabled') + '>Заняться</button>' +
            '<button class="btn primary" data-hobby="' + h.code + '" data-hobby-kind="contest" ' + (canContest ? '' : 'disabled') + '>🏆 Конкурс</button>' +
            '</div></div>';
    }).join('');
    return '<hr><div class="section-title">🎯 Хобби и увлечения</div><p class="small muted" style="margin-bottom:12px">Занятия хобби повышают счастье, прокачивают профильные характеристики и помогают находить единомышленников. Достигнув уровня «Мастер», хобби начинает приносить доход, а конкурсы могут приносить призы.</p><div class="grid two">' + cards + '</div>';
}

// Вкладка «Развитие»: поэтапное образование и дополнительные навыки.
function studyScreen() {
    var skillCards = '<div class="grid two">' +
        '<div class="action"><div style="font-size:25px">🎓</div><b>Онлайн-курсы</b><span class="small muted">' + fmt(localCost(500)) + ' · +8 ума · −12 энергии</span><button class="btn primary" data-action="course" ' + (p.age < 7 || p.energy < 12 ? 'disabled' : '') + '>Записаться</button></div>' +
        '<div class="action"><div style="font-size:25px">📖</div><b>Читать книги</b><span class="small muted">' + fmt(localCost(100)) + ' · +4 ума · +2 счастья · −5 энергии</span><button class="btn" data-action="book" ' + (p.age < 7 || p.energy < 5 ? 'disabled' : '') + '>Читать</button></div>' +
        '<div class="action"><div style="font-size:25px">🏋️</div><b>Спортзал</b><span class="small muted">' + fmt(localCost(250)) + ' · +7 здоровья · −15 энергии</span><button class="btn" data-action="gym" ' + (p.age < 14 || p.energy < 15 ? 'disabled' : '') + '>Тренироваться</button></div>' +
        '</div>';
    var r = eduLevelRank(p.eduLevel);
    var eduBlock;
    if (p.study) {
        var s = p.study;
        var icon = s.kind === 'college' ? '🏫' : s.kind === 'uni' ? '🎓' : '🔬';
        eduBlock = '<div class="action"><div class="flex between center"><div><b>' + icon + ' ' + s.facultyName + '</b><div class="small muted">' + (s.budget ? 'Бюджетное место' : 'Платное обучение') + '</div></div><span class="pill">Осталось ' + s.yearsLeft + ' ' + yearsWord(s.yearsLeft) + '</span></div><div class="statbar" style="margin-top:10px"><div class="fill int-fill" style="width:' + Math.round((s.total - s.yearsLeft) / s.total * 100) + '%"></div></div><div class="small muted" style="margin-top:8px">Учёба идёт полным ходом. Каждый прожитый год приближает диплом — жми «Прожить год».</div></div>';
    } else if (p.age < 17) {
        eduBlock = '<div class="action"><div style="font-size:25px">🏫</div><b>Школа (автоматически)</b><div class="small muted">Ты учишься в школе до 17–18 лет. После школы откроется выбор: пойти работать, поступить в колледж или в университет.</div></div>';
    } else {
        var options = '';
        if (r < 1) {
            options += '<div class="action"><div style="font-size:25px">🏫</div><b>Школа</b><span class="small muted">Заверши школу, чтобы открыть дальнейшее образование.</span></div>';
        }
        if (r < 2) {
            options += '<div class="action"><div style="font-size:25px">🏫</div><b>Колледж / техникум</b><span class="small muted">2–3 года · ' + fmt(localCost(1200)) + ' · даёт среднее специальное образование</span><button class="btn primary" data-enroll="college">Поступить в колледж</button></div>';
        }
        if (r < 3) {
            var budgetOK = p.int >= 70;
            options += '<div class="action"><div style="font-size:25px">🎓</div><b>Университет</b><div class="small muted">4–5 лет · ' + (budgetOK ? 'по твоему «Уму» доступно бюджетное место (бесплатно)' : 'стоимость ' + fmt(localCost(6000)) + ' (бюджет — при «Уме» 70%+)') + '. Выбери факультет:</div><div class="grid two" style="margin-top:8px">' +
                faculties.map(function (f) {
                    return '<button class="btn" data-enroll="uni" data-faculty="' + f.code + '">' + f.emoji + ' ' + f.name + '</button>';
                }).join('') +
                '</div></div>';
        }
        if (r >= 3 && r < 4) {
            options += '<div class="action"><div style="font-size:25px">🔬</div><b>Аспирантура</b><span class="small muted">3 года · ' + (p.int >= 88 ? 'бесплатно (бюджет)' : fmt(localCost(4000))) + ' · требует «Ум» 80%+ → учёная степень</span><button class="btn primary" data-enroll="phd" ' + (p.int < 80 ? 'disabled' : '') + '>Поступить в аспирантуру</button></div>';
        }
        if (r >= 4) {
            options += '<div class="action"><div style="font-size:25px">🎉</div><b>Максимальное образование</b><span class="small muted">Ты уже защитил(а) учёную степень.</span></div>';
        }
        eduBlock = '<div class="grid two">' + options + '</div>';
    }
    var status = '<div class="action" style="margin-bottom:12px"><b>🎓 Текущий уровень образования</b><div class="small muted">' + escapeHTML(p.education) + (p.eduProfile && eduRank[p.eduLevel] >= 3 ? ' · ' + profileNames[p.eduProfile] : '') + '</div></div>';
    return '<div class="section-title">📚 Учёба и развитие</div><p class="small muted" style="margin-bottom:12px">Развивай навыки и получай образование. Без нужного диплома устроиться на квалифицированную работу нельзя.</p>' + status + eduBlock + '<hr><div class="section-title">🧠 Дополнительные навыки</div>' + skillCards + hobbiesBlock();
}

// Судьба родителей: развод, воссоединение или новый брак (с появлением отчима/мачехи
// и сводных братьев и сестёр). Событие выпадает нечасто и с паузами между случаями.
function parentLifeEvent() {
    if (p.age < 5) return null;
    if (p.age - (p.lastParentEventYear == null ? -99 : p.lastParentEventYear) < 5) return null;
    var people = p.relationships || [];
    var bioParents = people.filter(function (x) { return x.status === 'Родитель' && !x.dead; });
    var hasStepparent = people.some(function (x) { return (x.status === 'Отчим' || x.status === 'Мачеха') && !x.dead; });
    if (bioParents.length < 2 && p.parentsTogether) p.parentsTogether = false;

    // 1. Родители вместе — возможен развод.
    if (p.parentsTogether && bioParents.length >= 2) {
        if (Math.random() < 0.05) {
            p.lastParentEventYear = p.age;
            p.parentsTogether = false;
            return {
                t: '💔 Родители разводятся',
                d: 'Отношения твоих родителей дали трещину, и они решили развестись. Как ты на это отреагируешь?',
                c: [
                    ['Поддержать обоих', function () { change('happy', -6); }, 'Ты постарался сохранить хорошие отношения с обоими родителями, хотя это было тяжело.'],
                    ['Побыть с мамой', function () { var m = bioParents.filter(function (x) { return x.gender === 'Ж'; })[0]; if (m) m.closeness = clamp(m.closeness + 10); change('happy', -4); }, 'Ты решил побыть рядом с мамой в трудный момент.'],
                    ['Побыть с папой', function () { var f = bioParents.filter(function (x) { return x.gender === 'М'; })[0]; if (f) f.closeness = clamp(f.closeness + 10); change('happy', -4); }, 'Ты решил поддержать папу.']
                ]
            };
        }
        return null;
    }

    // 2. Разведённые родители могут снова сойтись (если не сойдутся — см. шаг 3).
    // Для родителей, которые изначально не были вместе (union 'single'), это не «воссоединение»,
    // а создание полноценной семьи — поэтому формулировки события отличаются.
    if (!p.parentsTogether && bioParents.length >= 2 && !hasStepparent) {
        if (Math.random() < 0.04) {
            p.lastParentEventYear = p.age;
            var neverTogether = p.parentUnion === 'single';
            p.parentsTogether = true;
            return {
                t: neverTogether ? '🏡 Родители начали жить вместе' : '💞 Родители снова вместе',
                d: neverTogether ? 'Твои родители решили создать полноценную семью и теперь живут вместе. Как ты к этому отнесёшься?' : 'Твои родители смогли помириться и решили снова жить вместе. Как ты к этому отнесёшься?',
                c: [
                    ['Очень рад(а)!', function () { change('happy', 12); }, 'Возвращение родителей вместе сделало тебя счастливее.'],
                    ['Отнестись спокойно', function () { change('happy', 4); }, 'Ты отнёсся к этому спокойно.']
                ]
            };
        }
    }

    // 3. Одинокий или разведённый родитель заводит новые отношения — появляется отчим/мачеха.
    if (!hasStepparent && bioParents.length >= 1 && Math.random() < 0.05) {
        var parent = rnd(bioParents);
        var stepGender = parent.gender === 'М' ? 'Ж' : 'М';
        var stepStatus = parent.gender === 'М' ? 'Мачеха' : 'Отчим';
        var c = currentCountry();
        var step = makeRelativePerson(c, rnd(c.surnames), stepGender, Math.max(20, parent.age + Math.floor(Math.random() * 7) - 3), stepStatus, 55);
        step.health = 70 + Math.floor(Math.random() * 30);
        // К кому из биологических родителей «присоединился» отчим / мачеха (для древа).
        step.partnerOf = parent;
        people.push(step);
        // У нового партнёра могут быть свои дети — сводные братья и сёстры героя.
        var stepKids = Math.floor(Math.random() * 3);
        for (var k = 0; k < stepKids; k++) {
            var skGender = Math.random() < 0.5 ? 'М' : 'Ж';
            var skAge = Math.max(0, p.age + Math.floor(Math.random() * 7) - 3);
            var sk = makeRelativePerson(c, rnd(c.surnames), skGender, skAge, skGender === 'М' ? 'Брат' : 'Сестра', 45);
            sk.sibling = true;
            sk.siblingRank = 'Сводный';
            people.push(sk);
        }
        p.lastParentEventYear = p.age;
        var stepLabel = stepStatus === 'Отчим' ? 'отчим' : 'мачеха';
        var kidsText = stepKids > 0 ? ' Вместе с новым членом семьи в доме появились сводные братья и сёстры.' : '';
        return {
            t: (parent.gender === 'М' ? '👨 ' : '👩 ') + 'У твоего родителя новые отношения',
            d: parent.name + ' встретил(а) нового партнёра и решил(а) жить вместе. В семье появится ' + stepLabel + '.',
            c: [
                ['Принять новую семью', function () { change('happy', 6); step.closeness = clamp(step.closeness + 15); }, 'Ты постарался принять перемены в семье.' + kidsText],
                ['Отнестись с осторожностью', function () { change('happy', -3); }, 'Тебе было непросто принять нового человека в семье.' + kidsText]
            ]
        };
    }
    return null;
}

function yearlyEvent() {
    var e;
    if (p.age === 7) {
        // Выбор школы: бесплатная государственная или элитная частная.
        // Частную оплачивают родители при достатке семьи «Средний»/«Высокий»;
        // при «Низком» достатке вариант недоступен.
        var privateFee = localCost(6000);
        var canPrivate = p.familyWealth !== 'Низкий';
        var schoolChoices = [
            { label: '🏫 Государственная школа — бесплатно', run: function () { p.schoolType = 'state'; p.education = 'Школьник'; change('happy', 5); }, result: 'Ты пошёл(ла) в обычную школу. Бесплатно, а одноклассники — из самых разных семей.' },
            { label: '💎 Элитная частная школа · ' + fmt(privateFee), disabled: !canPrivate, run: function () { p.schoolType = 'private'; p.education = 'Школьник (частная школа)'; change('int', 4); change('happy', 4); }, result: 'Родители оплатили элитную частную школу (' + fmt(privateFee) + '). Занятия intensive: «Ум» растёт быстрее, а одноклассники — из обеспеченных семей.' }
        ];
        if (!canPrivate) schoolChoices[1].label += ' — родители не потянут';
        event('🎒 Первый школьный день', 'Тебе 7 лет — пора в школу! Семья может позволить ' + (canPrivate ? 'обычную школу или элитную частную (её оплатят родители).' : 'только обычную государственную школу — на частную не хватает средств.'), schoolChoices);
        return;
    } else if (p.age === 18) {
        e = {
            t: '🎓 Школа позади!',
            d: 'Ты получил(а) среднее образование. Пора выбрать путь: сразу работать или продолжать учиться дальше.',
            c: [
                ['Сделать упор на учёбу', function () { change('int', 8); }, 'Ты решил(а) развивать знания — загляни во вкладку «Развитие», чтобы поступить в колледж или университет.'],
                ['Сразу начать работать', function () { change('happy', 5); }, 'Ты решил(а) поскорее начать карьеру.']
            ]
        };
    } else if (p.age === 25) {
        e = {
            t: '🌟 Важный жизненный этап',
            d: 'Ты уже взрослый человек. Пора задуматься о своих целях.',
            c: [
                ['Сосредоточиться на карьере', function () { change('int', 5); change('happy', 5); }, 'Ты решил строить карьеру.'],
                ['Больше внимания личной жизни', function () { change('happy', 15); }, 'Ты решил уделять больше времени себе и близким.']
            ]
        };
    } else {
        e = null;
    }
    // Специальные возрастные события идут отдельно, по одному.
    if (e) {
        event(e.t, e.d, e.c.map(toChoice));
        return;
    }
    // Обычный год: 1–2 ярких события (личные, с близкими, новости страны, судьба родителей).
    var pool = [rnd(events)];
    // Отложенные последствия прошлых решений, срок которых наступил в этом году:
    // они происходят всегда (не зависят от случайного выбора).
    var schedEvents = scheduledEvents();
    var parentEvent = parentLifeEvent();
    if (parentEvent) pool.push(parentEvent);
    // Инициатива близких: зовут погулять или в совместное путешествие.
    var fam = familyInitiativeEvent();
    if (fam) pool.push(fam);
    if (p.age >= 14) {
        var pe = personalEvents.filter(function (item) { return !item.cond || item.cond(); });
        if (pe.length) pool.push(rnd(pe));
        if ((p.relationships || []).length) pool.push(rnd(relationshipEvents));
        var news = countryNewsEvent();
        if (news) pool.push(news);
        var rel = relativeRequestEvent();
        if (rel) pool.push(rel);
    }
    var want = p.age >= 14 ? (Math.random() < 0.65 ? 2 : 1) : 1;
    var picked = [];
    while (picked.length < want && pool.length) {
        picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    }
    picked.forEach(function (item) {
        event(item.t, item.d, item.c.map(toChoice));
    });
    // Последствия прошлых выборов показываем всегда, даже если случайный выбор их «перебил».
    schedEvents.forEach(function (item) {
        event(item.t, item.d, item.c.map(toChoice));
    });
}

// Преобразовать пару [label, run, result] в объект выбора события.
function toChoice(x) {
    return { label: x[0], run: x[1], result: x[2] };
}

// Новость страны проживания: экономический бум, кризис, реформы или праздник.
// Бум и кризис на пару лет меняют зарплаты и цены (через общий масштаб цен).
function countryNewsEvent() {
    if (Math.random() > 0.55) return null;
    var c = currentCountry();
    var roll = Math.random();
    if (roll < 0.3) {
        return {
            t: '📈 Экономический бум ' + c.where,
            d: 'Экономика ' + c.where + ' на подъёме: растут и зарплаты, и цены. Как ты этим воспользуешься?',
            c: [
                ['Вложиться в карьеру и развитие', function () { setEconomyMood('boom', 3); change('happy', 8); change('int', 3); }, 'В годы подъёма ты решил вкладываться в себя.'],
                ['Просто пользоваться моментом', function () { setEconomyMood('boom', 2); change('happy', 5); }, 'Ты решил пожить в своё удовольствие, пока экономика растёт.']
            ]
        };
    }
    if (roll < 0.6) {
        return {
            t: '📉 Экономический кризис ' + c.where,
            d: 'Экономика ' + c.where + ' переживает кризис: цены растут, а зарплаты падают. Как поступишь?',
            c: [
                ['Экономить и держаться', function () { setEconomyMood('crisis', 3); change('happy', -4); change('energy', -3); }, 'Ты решил переждать кризис, экономя силы и деньги.'],
                ['Искать подработку', function () { setEconomyMood('crisis', 2); var a = localCost(600); p.money += a; p.earned += a; change('energy', -6); change('happy', 2); }, 'Ты нашёл дополнительный приработок, чтобы пережить трудные времена.']
            ]
        };
    }
    if (roll < 0.8) {
        return {
            t: '📜 Реформы ' + c.where,
            d: 'Власти объявили о важных реформах в образовании и экономике.',
            c: [
                ['Поддержать перемены', function () { change('int', 4); change('happy', 4); }, 'Ты с интересом отнёсся к переменам в стране.'],
                ['Отнестись скептически', function () { change('happy', -2); change('energy', 2); }, 'Ты решил не строить лишних ожиданий.']
            ]
        };
    }
    return {
        t: '🎉 Национальный праздник ' + c.where,
        d: 'Отмечают общенациональный праздник: города украшены, всюду гуляния.',
        c: [
            ['Отпраздновать с размахом', function () { if (p.money >= localCost(300)) spend(localCost(300)); change('happy', 12); change('energy', -4); }, 'Праздник подарил тебе много ярких эмоций.'],
            ['Отдохнуть дома', function () { change('energy', 6); change('happy', 3); }, 'Ты спокойно провёл праздничный день дома.']
        ]
    };
}

// Событие с близким человеком: он просит совета или денег в долг.
// От ответа игрока меняются судьба близкого, шкала близости и счастье.
function relativeRequestEvent() {
    var people = (p.relationships || []).filter(function (x) { return !x.dead; });
    if (!people.length) return null;
    var r = rnd(people);
    if (Math.random() < 0.5) {
        // Просит совета — от ответа зависит судьба близкого.
        var topics = [
            {
                q: 'стоит ли менять работу',
                yes: function () { r.profession = rnd(careerPools['Высшее'] || ['Специалист']); r.happiness = clamp((r.happiness || 70) + 8); },
                no: function () { r.happiness = clamp((r.happiness || 70) - 2); },
                yesText: r.name + ' сменил(а) работу и, кажется, доволен(а).',
                noText: r.name + ' решил(а) остаться на прежнем месте.'
            },
            {
                q: 'как поступить в ссоре с близким',
                yes: function () { r.happiness = clamp((r.happiness || 70) + 10); },
                no: function () { r.happiness = clamp((r.happiness || 70) - 4); },
                yesText: r.name + ' помирился(ась) благодаря твоему совету.',
                noText: r.name + ' остался(ась) при своём мнении.'
            },
            {
                q: 'куда пойти учиться',
                yes: function () { r.education = 'Высшее'; r.profession = 'Студент / специалист'; r.happiness = clamp((r.happiness || 70) + 8); },
                no: function () { r.education = 'Среднее специальное'; },
                yesText: r.name + ' поступил(а) туда, куда ты посоветовал(а).',
                noText: r.name + ' выбрал(а) другой путь.'
            }
        ];
        var topic = rnd(topics);
        return {
            t: '💬 ' + r.name + ' просит совета',
            d: r.name + ' (' + roleLabel(r) + ') не знает, ' + topic.q + '. Что посоветуешь?',
            c: [
                ['Поддержать и советовать действовать', function () { topic.yes(); r.closeness = clamp(r.closeness + 12); change('happy', 5); if (Math.random() < 0.6) scheduleFuture(5, 'goodAdvice', r); }, topic.yesText],
                ['Посоветовать не торопиться', function () { topic.no(); r.closeness = clamp(r.closeness + 5); change('happy', 1); }, topic.noText]
            ]
        };
    }
    // Просит в долг.
    var amount = localCost(300 + Math.floor(Math.random() * 700));
    return {
        t: '💸 ' + r.name + ' просит в долг',
        d: r.name + ' (' + roleLabel(r) + ') оказался(ась) в трудной ситуации и просит в долг ' + fmt(amount) + '.',
        c: [
            ['Дать в долг', function () {
                if (p.money >= amount) { p.money -= amount; p.spent += amount; r.closeness = clamp(r.closeness + 15); r.happiness = clamp((r.happiness || 70) + 8); change('happy', 4); }
                else { change('happy', -4); }
            }, 'Ты откликнулся(ась) на просьбу близкого.'],
            ['Отказать', function () { r.closeness = clamp(r.closeness - 12); change('happy', -3); }, 'Ты не смог(ла) помочь деньгами, и близость немного пострадала.']
        ]
    };
}

function escapeHTML(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
}

// Краткая роль сиблинга для текста (например, «старший брат»).
function siblingRoleShort(r) {
    if (r.siblingRank === 'Близнец') return r.gender === 'М' ? 'близнец' : 'близняшка';
    if (r.siblingRank === 'Сводный') return r.gender === 'М' ? 'сводный брат' : 'сводная сестра';
    if (r.siblingRank === 'Старший') return r.gender === 'М' ? 'старший брат' : 'старшая сестра';
    return r.gender === 'М' ? 'младший брат' : 'младшая сестра';
}

// Роль персонажа для карточки семейного древа.
function treeRole(r) {
    if (ELDER_STATUSES.indexOf(r.status) !== -1 || KIN_STATUSES.indexOf(r.status) !== -1) return r.status;
    if (r.status === 'Родитель') return r.gender === 'М' ? 'Отец' : 'Мать';
    if (r.status === 'Отчим') return 'Отчим';
    if (r.status === 'Мачеха') return 'Мачеха';
    if (r.sibling) {
        if (r.siblingRank === 'Близнец') return r.gender === 'М' ? 'Близнец' : 'Близняшка';
        if (r.siblingRank === 'Сводный') return r.gender === 'М' ? 'Сводный брат' : 'Сводная сестра';
        if (r.siblingRank === 'Старший') return r.gender === 'М' ? 'Старший брат' : 'Старшая сестра';
        return r.gender === 'М' ? 'Младший брат' : 'Младшая сестра';
    }
    if (r.status === 'Супруг') return r.gender === 'М' ? 'Супруг' : 'Супруга';
    if (r.status === 'Партнёр') return r.gender === 'М' ? 'Парень' : 'Девушка';
    if (r.status === 'Ребёнок') return r.gender === 'М' ? 'Сын' : 'Дочь';
    if (r.status === 'Лучший друг') return r.gender === 'М' ? 'Лучший друг' : 'Лучшая подруга';
    if (r.status === 'Друг') return r.gender === 'М' ? 'Друг' : 'Подруга';
    if (r.status === 'Интрижка') return r.gender === 'М' ? 'Любовник' : 'Любовница';
    if (r.status === 'Бывший') return exLabel(r);
    return r.status;
}

// Точная подпись роли по полу: «Мать»/«Отец» вместо «Родитель», «Парень»/«Девушка» и т. д.
function roleLabel(r) {
    if (ELDER_STATUSES.indexOf(r.status) !== -1 || KIN_STATUSES.indexOf(r.status) !== -1) return r.status;
    if (r.status === 'Родитель') return r.gender === 'М' ? 'Отец' : 'Мать';
    if (r.status === 'Отчим') return 'Отчим';
    if (r.status === 'Мачеха') return 'Мачеха';
    if (r.sibling) return r.gender === 'М' ? 'Брат' : 'Сестра';
    if (r.status === 'Супруг') return r.gender === 'М' ? 'Супруг' : 'Супруга';
    if (r.status === 'Партнёр') return r.gender === 'М' ? 'Парень' : 'Девушка';
    if (r.status === 'Ребёнок') return r.gender === 'М' ? 'Сын' : 'Дочь';
    if (r.status === 'Лучший друг') return r.gender === 'М' ? 'Лучший друг' : 'Лучшая подруга';
    if (r.status === 'Друг') return r.gender === 'М' ? 'Друг' : 'Подруга';
    if (r.status === 'Интрижка') return r.gender === 'М' ? 'Любовник' : 'Любовница';
    if (r.status === 'Бывший') return exLabel(r);
    return r.status;
}

// Родственник: имя по культуре страны, общая родовая фамилия.
function makeRelativePerson(country, surnameBase, gender, age, status, closeness) {
    var profile = careerProfile(age);
    return {
        name: firstNameFor(gender, country) + ' ' + surnameForInCountry(surnameBase, gender, country),
        status: status,
        gender: gender,
        age: age,
        appearance: makeAppearance(gender, null, country),
        closeness: closeness == null ? 65 : closeness,
        profession: profile.profession,
        education: profile.education
    };
}

// Профессия / статус для карточки древа.
function treeStatusLabel(person) {
    if (person.age != null && person.age < 7) return 'Дошкольник';
    if (person.age != null && person.age < 18) return 'Школьник';
    return person.profession || personLifeStage(person);
}

// Карточка-узел в семейном древе (мини-аватар, имя, возраст, роль, статус, отметка смерти).
function treeCard(person, isHero) {
    if (!isHero) ensurePersonProfile(person);
    var dead = !!person.dead;
    var age = person.age != null ? person.age : '—';
    var cls = 'tree-node' + (isHero ? ' hero' : '') + (dead ? ' dead' : '');
    var role = isHero ? 'Ты · главный герой' : treeRole(person);
    return '<div class="' + cls + '">' +
        avatarHTML(person.appearance, true, person.happiness || p.happy, person.age != null ? person.age : 25, person.name) +
        '<div class="tree-name">' + escapeHTML(person.name) + '</div>' +
        '<div class="tree-role">' + escapeHTML(role) + '</div>' +
        '<div class="tree-age">🎂 ' + age + ' лет</div>' +
        '<div class="tree-job">' + escapeHTML(treeStatusLabel(person)) + '</div>' +
        (dead ? '<div class="tree-dead">🕊️ Умер(ла) в ' + (person.deadAge != null ? person.deadAge : person.age) + ' лет' + (person.deathCause ? ' · ' + person.deathCause : '') + '</div>' : '') +
        '</div>';
}

function treeHeroCard() {
    return treeCard({
        name: p.name,
        status: 'Герой',
        gender: p.appearance.gender,
        age: p.age,
        appearance: p.appearance,
        happiness: p.happy,
        profession: p.job || (p.age < 7 ? 'Дошкольник' : p.age < 18 ? 'Школьник' : 'Без работы')
    }, true);
}

// Интерактивное семейное древо: три уровня поколений.
function familyTreeHTML() {
    var people = p.relationships || [];
    var siblings = people.filter(function (x) { return x.sibling; });
    var partner = people.filter(function (x) { return x.status === 'Супруг' || x.status === 'Партнёр'; })[0] || null;
    var children = people.filter(function (x) { return x.status === 'Ребёнок'; });
    var older = siblings.filter(function (x) { return x.siblingRank !== 'Младший'; });
    var younger = siblings.filter(function (x) { return x.siblingRank === 'Младший'; });

    // Старшее поколение: биологические родители. Отчим / мачеха не считаются родными
    // по крови — они располагаются рядом со своим партнёром (матерью или отцом)
    // и соединяются пунктирной линией.
    var bioParents = people.filter(function (x) { return x.status === 'Родитель'; });
    var stepParents = people.filter(function (x) { return x.status === 'Отчим' || x.status === 'Мачеха'; });
    var attachedSteps = [];
    var level1 = [];
    bioParents.forEach(function (bp) {
        var steps = stepParents.filter(function (s) { return s.partnerOf === bp; });
        steps.forEach(function (s) { attachedSteps.push(s); });
        if (!steps.length) { level1.push(treeCard(bp)); return; }
        level1.push('<div class="tree-couple">' + treeCard(bp) + '<div class="tree-step-link">не родной</div>' + steps.map(function (s) { return treeCard(s); }).join('') + '</div>');
    });
    // Отчим / мачеха без явной привязки (например, из старого состояния) — просто рядом.
    stepParents.forEach(function (s) { if (attachedSteps.indexOf(s) === -1) level1.push(treeCard(s)); });
    if (partner && partner.parents) level1 = level1.concat(partner.parents.map(function (x) { return treeCard(x); }));

    // Поколение героя: братья и сёстры вместе с их супругами (невестками и зятьями),
    // сам герой, партнёр героя.
    function siblingBlock(x) {
        var html = treeCard(x);
        var sp = (x.partnerName && people.filter(function (y) { return y.name === x.partnerName && !y.dead; })[0]) ||
            people.filter(function (y) { return y.kinOf === x.name && KIN_STATUSES.indexOf(y.status) !== -1 && !y.dead && (y.status === 'Невестка' || y.status === 'Зять'); })[0];
        if (sp) html += treeCard(sp);
        return html;
    }
    var level2 = older.map(siblingBlock);
    level2.push(treeHeroCard());
    level2 = level2.concat(younger.map(siblingBlock));
    if (partner) level2.push(treeCard(partner));

    // Младшее поколение: дети героя + племянники и племянницы (дети братьев и сестёр).
    var nephews = people.filter(function (x) { return x.status === 'Племянник' || x.status === 'Племянница'; });
    var level3 = children.map(function (x) { return treeCard(x); }).concat(nephews.map(function (x) { return treeCard(x); }));

    return '<div class="tree">' +
        '<div class="tree-level"><div class="tree-level-title">👴 Старшее поколение</div><div class="tree-row">' + level1.join('') + '</div></div>' +
        '<div class="tree-connector"></div>' +
        '<div class="tree-level"><div class="tree-level-title">🧑 Поколение героя</div><div class="tree-row">' + level2.join('') + '</div></div>' +
        '<div class="tree-connector"></div>' +
        '<div class="tree-level"><div class="tree-level-title">👶 Младшее поколение</div><div class="tree-row">' + (level3.length ? level3.join('') : '<div class="tree-empty small muted">Пока нет детей.</div>') + '</div></div>' +
        '</div>';
}

// Есть ли у героя уже партнёр или супруг (жёсткий запрет на двоежёнство / двумужество).
function hasPartnerOrSpouse() {
    return (p.relationships || []).some(function (x) {
        return !x.dead && (x.status === 'Супруг' || x.status === 'Партнёр');
    });
}

// Друг в любом статусе дружбы: обычный («Друг») или лучший («Лучший друг»).
function isFriend(r) {
    return r.status === 'Друг' || r.status === 'Лучший друг';
}

// Категория персонажа для фильтра списка: семья или друзья и знакомые.
function relationCategory(r) {
    if (r.sibling) return 'family';
    return ['Родитель', 'Отчим', 'Мачеха', 'Супруг', 'Партнёр', 'Ребёнок'].concat(ELDER_STATUSES, KIN_STATUSES).indexOf(r.status) !== -1 ? 'family' : 'friends';
}

// === Отказы, бывшие партнёры и контекстные знакомства ===

// Подпись для бывшего партнёра / супруга: зависит от пола и типа былых отношений.
function exLabel(r) {
    if (r.exType === 'Супруг') return r.gender === 'М' ? 'Бывший супруг' : 'Бывшая супруга';
    return r.gender === 'М' ? 'Бывший парень' : 'Бывшая девушка';
}

// Модальное окно отказа: персонаж говорит «нет» и называет конкретную причину.
function refusalModal(title, reasonHtml) {
    event(title, reasonHtml, [{ label: 'Понятно', run: function () {}, result: '' }]);
}

// То же, но событие встаёт в начало очереди — для вызова внутри обработчика выбора события.
function refusalModalFront(title, reasonHtml) {
    eventFront(title, reasonHtml, [{ label: 'Понятно', run: function () {}, result: '' }]);
}

// Взвешенный выбор причины отказа из списка {w, text}.
function pickWeighted(list) {
    var total = list.reduce(function (s, x) { return s + x.w; }, 0);
    var roll = Math.random() * total;
    for (var i = 0; i < list.length; i++) {
        roll -= list[i].w;
        if (roll <= 0) return list[i].text;
    }
    return list[list.length - 1].text;
}

// Бросок на отказ: с вероятностью baseChance персонаж отказывает и называет причину.
// reasons — массив {w, text}; r — тот, кто отказывает. Возвращает true при отказе.
function refusalRoll(r, reasons, baseChance, front) {
    if (!reasons.length || Math.random() >= baseChance) return false;
    var text = pickWeighted(reasons);
    (front ? refusalModalFront : refusalModal)('💔 Отказ', '<b>' + escapeHTML(r.name) + '</b> отказал(а):<br><br>' + text);
    return true;
}

// Типичные поводы для отказа в романтическом шаге (свидание, брак, лучшая дружба).
function softRefusalReasons(r) {
    var reasons = [];
    var mood = r.happiness == null ? 70 : r.happiness;
    var him = r.gender === 'М';
    if (r.closeness < 75) reasons.push({ w: 3, text: '«Слишком мало знакомы — между нами ещё не та близость». Близость сейчас всего ' + r.closeness + '%.' });
    if (mood < 40) reasons.push({ w: 3, text: '«У меня сейчас плохое настроение — не до романтики». Похоже, ' + (him ? 'он' : 'она') + ' не в духе.' });
    if ((r.age != null && r.age < 20) || p.age < 20) reasons.push({ w: 2, text: '«Не готов(а) к серьёзным отношениям — слишком рано для меня».' });
    if (p.appearance.attractiveness < (r.appearance.attractiveness || 50) - 15) reasons.push({ w: 1, text: '«Ты мне, конечно, симпатичен(на), но внешне не впечатляешь».' });
    reasons.push({ w: 1, text: '«Сейчас не время — я ищу что-то другое».' });
    return reasons;
}

// Учится ли герой сейчас: школа (7–17 лет) или колледж / вуз / аспирантура (p.study).
// Используется для контекстного поиска друзей — нельзя завести друга «из школы»,
// если персонаж там не учится.
function heroStudyInfo() {
    if (p.age >= 7 && p.age <= 17) return { ok: true, kind: 'school', place: 'школе', minAge: 6, maxAge: 18 };
    if (p.study) {
        var place = p.study.kind === 'uni' ? 'университете' : p.study.kind === 'phd' ? 'аспирантуре' : 'колледже';
        return { ok: true, kind: 'study', place: place, minAge: 17, maxAge: 30 };
    }
    return { ok: false };
}

// Счётчик использований вредных привычек (в старых сохранениях может отсутствовать).
function vices() {
    if (!p.vices) p.vices = { alcohol: 0, drugs: 0 };
    return p.vices;
}

// Фертильность (0–100): зависит от возраста и здоровья. После 50 лет резко падает.
function fertilityFor(age, health) {
    if (age == null || age < 16) return 0;
    var ageFactor;
    if (age <= 30) ageFactor = 1;
    else if (age <= 35) ageFactor = 0.85;
    else if (age <= 40) ageFactor = 0.6;
    else if (age <= 45) ageFactor = 0.35;
    else if (age <= 50) ageFactor = 0.15;
    else ageFactor = 0.02;
    if (age < 20) ageFactor *= 0.55;
    var healthFactor = clamp((health == null ? 80 : health) / 100, 0.1, 1);
    return clamp(Math.round(ageFactor * healthFactor * 100), 0, 100);
}

// Оценка удовлетворённости обоих партнёров после близости (0–100):
// у героя учитываются близость, энергия и настроение, у партнёра — близость и настроение.
function loveSatisfaction(r) {
    var you = clamp(Math.round(r.closeness * 0.45 + p.energy * 0.30 + p.happy * 0.25) + Math.floor(Math.random() * 11) - 5);
    var them = clamp(Math.round(r.closeness * 0.55 + (r.happiness || 70) * 0.45) + Math.floor(Math.random() * 11) - 5);
    return { you: you, them: them };
}

// Полоска шкалы для окна близости.
function satBar(label, val) {
    var color = val >= 70 ? '#52c9a1' : val >= 40 ? '#eebd55' : '#ef657b';
    return '<div class="flex between small muted" style="margin-top:9px"><span>' + label + '</span><b>' + val + '%</b></div>' +
        '<div class="statbar"><div class="fill" style="width:' + val + '%;background:' + color + '"></div></div>';
}

// Женщина в паре — потенциальная мать ребёнка (партнёры противоположного пола).
function pregnantPartner(r) {
    if (p.appearance.gender === 'Ж') return { isHero: true, name: p.name, age: p.age, health: p.health };
    if (r.appearance && r.appearance.gender === 'Ж') return { isHero: false, name: r.name, age: r.age, health: r.health };
    return null;
}

// Баннер «🤰 Беременность!» — показывается после зачатия (вручную или случайно).
function pregnancyBanner(motherName, partnerName) {
    return {
        t: '🤰 Беременность!',
        d: 'Ура! ' + motherName + ' ждёт ребёнка' + (partnerName ? ' — ' + partnerName + ' скоро станет родителем(ями)' : '') + '. Впереди новые хлопоты, но и великая радость!',
        c: [{ label: '🎉 Обрадоваться', run: function () { change('happy', 12); }, result: '' }]
    };
}

// Поставить баннер беременности в очередь событий.
function showPregnancy(motherName, partnerName) {
    var b = pregnancyBanner(motherName, partnerName);
    event(b.t, b.d, b.c);
}

// Случайное зачатие за прожитый год: работает только при постоянных отношениях
// и отсутствии контрацепции (спираль или запас таблеток). Шанс зависит от фертильности.
function randomConceptionCheck() {
    var partner = currentPartner();
    if (!partner || p.birthYear === p.age) return;
    if (p.age < 16 || (partner.age != null && partner.age < 16)) return;
    if (p.spiral || p.pills > 0) return;
    if (p.age > 50 || (partner.age != null && partner.age > 50) || p.health < 50) return;
    var mother = pregnantPartner(partner);
    if (!mother) return;
    var fert = (fertilityFor(mother.age, mother.health) + fertilityFor(p.appearance.gender === 'Ж' ? partner.age : p.age, p.appearance.gender === 'Ж' ? partner.health : p.health)) / 200;
    if (Math.random() < 0.30 * fert) {
        conceiveChild(partner);
        showPregnancy(mother.name, p.appearance.gender === 'Ж' ? partner.name : null);
    }
}

// Разоблачение тайной связи: скандал с официальным партнёром.
// Возможны развод и рождение внебрачного ребёнка — итог решает игрок.
function affairDiscoveryEvent(r) {
    var partner = currentPartner();
    var partnerName = partner ? partner.name : 'Твой партнёр';
    var mother = pregnantPartner(r);
    var canChild = !!partner && !!mother && p.birthYear !== p.age && p.age <= 50 &&
        fertilityFor(mother.age, mother.health) > 15 && Math.random() < 0.35;
    var willDivorce = !!partner && Math.random() < 0.4;
    return {
        t: '🌪️ Тебя разоблачили!',
        d: partnerName + ' узнал(а) о твоей тайной связи с ' + r.name + '. Романтика закончилась грандиозным скандалом — как поступишь?',
        c: [
            ['💔 Признаться и объясниться', function () {
                if (partner) {
                    partner.closeness = clamp(partner.closeness - 50);
                    partner.happiness = clamp((partner.happiness || 70) - 30);
                    if (willDivorce || partner.closeness < 25) {
                        partner.exType = partner.status;
                        partner.status = 'Бывший';
                        log('💔 ' + partnerName + ' подал(а) на развод — отношения разрушены. Теперь он(а) в списке «Бывших».');
                    }
                }
                r.status = 'Друг';
                r.closeness = clamp(r.closeness - 35);
                r.affairHeat = 0;
                r.flirtHeat = 0;
                change('happy', -20);
                if (canChild) { log('🤰 Из измены родился ребёнок — тайна стала публичной.'); conceiveChild(r); }
            }, 'Признание всё разрушило. Отношения едва ли восстановятся.'],
            ['🤐 Отрицать и скрывать', function () {
                if (partner) {
                    partner.closeness = clamp(partner.closeness - 25);
                    partner.happiness = clamp((partner.happiness || 70) - 18);
                }
                r.affairHeat = 0;
                change('happy', -12);
            }, 'Ты отрицаешь всё, но доверие подорвано навсегда.']
        ]
    };
}

// Ежегодная проверка тайных связей: растёт «градус подозрений», возможна разоблачка.
// Если официальных отношений больше нет — тайный партнёр становится открытым.
function checkAffairs() {
    var partner = currentPartner();
    (p.relationships || []).forEach(function (r) {
        if (r.dead || r.status !== 'Интрижка') return;
        if (!partner) {
            r.status = 'Партнёр';
            r.affairHeat = 0;
            r.closeness = clamp(r.closeness + 10);
            change('happy', 8);
            log('❤️ Твоя тайная связь с ' + r.name + ' стала открытой — теперь вы партнёры!');
            return;
        }
        r.affairHeat = Math.min(10, (r.affairHeat || 0) + 1);
        var chance = Math.min(0.55, 0.06 + r.affairHeat * 0.045);
        if (Math.random() < chance) {
            r.affairHeat = 0;
            var ev = affairDiscoveryEvent(r);
            event(ev.t, ev.d, ev.c.map(toChoice));
        }
    });
}

// === Похороны ===

// Поставить событие в начало очереди (покажется сразу после текущего окна).
function eventFront(title, description, choices) {
    eventQueue.unshift({ title: title, description: description, choices: choices });
}

// Конкретная причина смерти: у пожилых чаще «старость», у молодых — несчастные случаи и болезни.
function deathCause(person) {
    var table = person.age >= 70 ? deathCausesOld : deathCausesYoung;
    var total = table.reduce(function (s, x) { return s + x[1]; }, 0);
    var roll = Math.random() * total;
    for (var i = 0; i < table.length; i++) {
        roll -= table[i][1];
        if (roll <= 0) return table[i][0];
    }
    return table[table.length - 1][0];
}

// Близость со всей семьёй меняется после решения о похоронах.
function familyClosenessBoost(delta) {
    (p.relationships || []).forEach(function (r) {
        if (r.dead) return;
        if (r.sibling || ['Родитель', 'Отчим', 'Мачеха', 'Ребёнок', 'Супруг', 'Партнёр'].concat(ELDER_STATUSES, KIN_STATUSES).indexOf(r.status) !== -1) {
            r.closeness = clamp(r.closeness + delta);
        }
    });
}

// Последняя воля покойного: кремация, традиционное захоронение или просьба
// развеять прах. Определяется в момент смерти и проверяется на похоронах.
function rollLastWish(person) {
    var n = person.name;
    var opts = [
        { w: 40, type: 'cremation', text: 'Перед смертью ' + n + ' сказал(а): «Прошу кремировать меня — в земле лежать не хочу».' },
        { w: 30, type: 'burial', text: n + ' завещал(а): «Похороните меня по-человечески, рядом с родными, в земле».' },
        { w: 30, type: 'scatter', text: n + ' просил(а): «Развейте мой прах над морем — я всю жизнь любил(а) воду».' }
    ];
    var total = opts.reduce(function (s, x) { return s + x.w; }, 0);
    var roll = Math.random() * total;
    for (var i = 0; i < opts.length; i++) {
        roll -= opts[i].w;
        if (roll <= 0) return { type: opts[i].type, text: opts[i].text };
    }
    return { type: 'burial', text: opts[1].text };
}

// Исполнена ли последняя воля покойного при выбранном способе погребения.
// «Развеять прах» исполняется кремацией с последующим развеиванием.
function wishComplied(person, typeKey) {
    var wish = person.lastWish;
    if (!wish) return true;
    if (wish.type === 'scatter') return typeKey === 'cremation';
    return wish.type === typeKey;
}

// Первое окно после смерти: выбор способа погребения + последняя воля покойного.
function funeralEvent(person, cause) {
    event('🕯️ ' + person.name + ' ушёл(ла) из жизни',
        person.name + ' (' + roleLabel(person) + ') скончался(ась) в возрасте ' + person.age + ' лет. Причина смерти: ' + cause + '.' +
        (person.lastWish ? '<br><br>📜 Последняя воля: ' + person.lastWish.text : '') +
        '<br><br>Как поступить с похоронами?',
        [
            { label: '⚰️ Традиционное захоронение', run: function () { funeralTypeChosen(person, 'burial'); }, result: '' },
            { label: (person.lastWish && person.lastWish.type === 'scatter') ? '🔥 Кремировать и развеять прах' : '🔥 Кремировать', run: function () { funeralTypeChosen(person, 'cremation'); }, result: '' },
            { label: '🚫 Отказаться от организации', run: function () { funeralRefused(person); }, result: '' }
        ]);
}

// Второе окно: выбор уровня церемонии (цены зависят от страны).
function funeralTypeChosen(person, typeKey) {
    var ft = funeralTypes[typeKey];
    eventFront('🕯️ Церемония прощания',
        'Способ погребения: ' + ft.emoji + ' ' + ft.name + '. Выбери уровень церемонии — цены в ' + currentCountry().currency.code + ':',
        funeralLevels.map(function (l) {
            return {
                label: l.name + ' церемония · ' + fmt(localCost(ft.levels[l.code])),
                run: function () { funeralHeld(person, typeKey, l.code); },
                result: ''
            };
        }).concat([
            { label: '🚫 Отказаться', run: function () { funeralRefused(person); }, result: '' }
        ]));
}

// Провести похороны: списать стоимость (с падением до скромного уровня при нехватке денег).
function funeralHeld(person, typeKey, levelCode) {
    var ft = funeralTypes[typeKey];
    var lvl = funeralLevels.filter(function (x) { return x.code === levelCode; })[0];
    var cost = localCost(ft.levels[levelCode]);
    var actual = cost;
    if (!spend(cost)) {
        var modest = localCost(ft.levels.modest);
        if (spend(modest)) {
            actual = modest;
            lvl = funeralLevels.filter(function (x) { return x.code === 'modest'; })[0];
            log('💸 Не хватило денег на пышную церемонию — похороны получились скромными.');
        } else {
            actual = 0;
            log('💸 Денег на похороны не хватило — помогли родные и друзья.');
        }
    }
    var complied = wishComplied(person, typeKey);
    familyClosenessBoost(complied ? 10 : 3);
    change('happy', complied ? 8 : -2);
    log('🕯️ Похороны ' + person.name + ' (' + ft.name.toLowerCase() + ', ' + lvl.name.toLowerCase() + ' церемония' + (actual ? ', ' + fmt(actual) : '') + ') прошли.' +
        (person.lastWish ? (complied ? ' Ты исполнил(а) последнюю волю покойного — семья оценила.' : ' Ты не исполнил(а) последнюю волю ' + person.name + ' — родные осуждают тебя.') : ' Родные оценили твои старания.'));
    inheritanceEvent(person);
}

// Окно оглашения завещания: доля наследства зависит от близости с покойным.
// При плохих отношениях герой получает символическую долю или ничего.
function inheritanceEvent(person) {
    var estateBase = { 'Низкий': localCost(12000), 'Средний': localCost(50000), 'Высокий': localCost(200000) }[person.wealth || 'Средний'] || localCost(50000);
    var estate = Math.round(estateBase * (0.7 + Math.random() * 0.6));
    var share = person.closeness >= 75 ? 0.5 : person.closeness >= 50 ? 0.3 : person.closeness >= 25 ? 0.15 : 0.05;
    var amount = Math.round(estate * share);
    if (amount < 100) {
        log('📜 Завещание ' + person.name + ' оглашено: из-за далёких отношений тебе не досталось ничего.');
        return;
    }
    event('📜 Завещание и наследство',
        'После похорон оглашено завещание ' + person.name + '.<br><br>Состояние покойного оценивается примерно в <b class="money">' + fmt(estate) + '</b>. Твоя доля (близость ' + person.closeness + '%): <b class="money">' + fmt(amount) + '</b> (' + Math.round(share * 100) + '%).',
        [
            { label: '💰 Принять наследство', run: function () {
                p.money += amount;
                p.earned += amount;
                change('happy', 10);
                log('💰 Ты получил(а) наследство от ' + person.name + ': + ' + fmt(amount) + '.');
            }, result: '' },
            { label: '🙏 Отказаться', run: function () {
                change('happy', -5);
                log('🙏 Ты отказался(ась) от наследства ' + person.name + ' — состояние достанется другим родственникам.');
            }, result: 'Ты оставил(а) наследство другим родственникам.' }
        ]);
}

// Отказ от организации похорон: семья в обиде, счастье падает.
function funeralRefused(person) {
    familyClosenessBoost(-12);
    change('happy', -10);
    log('🚫 Ты отказался(ась) организовывать похороны ' + person.name + '. Родные в недоумении и обиде.');
    inheritanceEvent(person);
}

// Рождение ребёнка (или двойни за одну беременность). Ребёнок наследует черты обоих родителей.
// За один игровой год может родиться только один ребёнок — повторную беременность
// в том же году блокирует проверка p.birthYear.
function conceiveChild(r) {
    var people = p.relationships;
    var kidCount = people.filter(function (x) { return x.status === 'Ребёнок'; }).length;
    var partnerAppearance = r.appearance || p.appearance;
    var kidsCountry = currentCountry();
    var familyBase = kidsCountry.surnames.find(function (base) {
        return p.name.indexOf(surnameForInCountry(base, 'М', kidsCountry)) !== -1 || p.name.indexOf(surnameForInCountry(base, 'Ж', kidsCountry)) !== -1;
    }) || kidsCountry.surnames.find(function (base) {
        return r.name.indexOf(surnameForInCountry(base, 'М', kidsCountry)) !== -1 || r.name.indexOf(surnameForInCountry(base, 'Ж', kidsCountry)) !== -1;
    }) || rnd(kidsCountry.surnames);
    // Небольшой шанс на рождение двойни за одну беременность.
    var isTwinBirth = Math.random() < 0.12 && kidCount <= 3;
    var twinLook = null;
    var bornNames = [];
    var births = isTwinBirth ? 2 : 1;
    for (var ci = 0; ci < births; ci++) {
        var childGender = Math.random() < 0.5 ? 'М' : 'Ж';
        var childAppearance = makeAppearance(childGender, {
            hairColor: Math.random() < 0.5 ? p.appearance.hairColor : partnerAppearance.hairColor,
            eyeColor: Math.random() < 0.5 ? p.appearance.eyeColor : partnerAppearance.eyeColor
        }, kidsCountry);
        childAppearance.skin = Math.random() < 0.5 ? p.appearance.skin : partnerAppearance.skin;
        if (isTwinBirth && twinLook) {
            childAppearance.hairColor = twinLook.hairColor;
            childAppearance.eyeColor = twinLook.eyeColor;
            childAppearance.skin = twinLook.skin;
            childAppearance.hairStyle = twinLook.hairStyle;
        }
        childAppearance.attractiveness = clamp(Math.round((p.appearance.attractiveness + (partnerAppearance.attractiveness || 50)) / 2) + (Math.floor(Math.random() * 11) - 5));
        if (!twinLook) twinLook = childAppearance;
        var childName = firstNameFor(childGender, kidsCountry) + ' ' + surnameForInCountry(familyBase, childGender, kidsCountry);
        people.push({
            name: childName,
            status: 'Ребёнок',
            gender: childGender,
            age: 0,
            education: 'Дошкольник',
            profession: 'Пока не работает',
            happiness: 85,
            appearance: childAppearance,
            closeness: 85
        });
        bornNames.push(childName);
    }
    p.birthYear = p.age;
    change('happy', isTwinBirth ? 18 : 12);
    p.actions++;
    log(isTwinBirth ? '👶👶 В твоей семье родилась двойня: ' + bornNames.join(' и ') + '!' : '👶 В твоей семье появился ребёнок — ' + bornNames[0] + '! Это новый важный этап жизни.');
    notify(isTwinBirth ? '👶👶 Родилась двойня!' : '👶 Родился ребёнок!');
}

// «Заняться любовью»: близость растёт всегда, а беременность рассчитывается
// от фертильности обоих партнёров и выбранного способа защиты.
// Возвращает { conceived, mother, partner } — нужно для окна «Беременность!».
function doLove(r, method) {
    r.closeness = clamp(r.closeness + 6);
    change('happy', 6);
    p.actions++;
    var bornThisYear = (p.birthYear === p.age);
    var canChild = p.age >= 16 && p.age <= 50 && (r.age == null || (r.age >= 16 && r.age <= 50)) && p.health >= 50;
    var methodLabel = method === 'none' ? 'без контрацепции' : method === 'condom' ? 'с презервативом' : 'с противозачаточными таблетками';
    if (method === 'pills' && p.pills > 0) p.pills--;
    if (bornThisYear) {
        log('❤️ Вы с ' + r.name + ' провели ночь вместе (' + methodLabel + '). В этом году у вас уже родился ребёнок — больше в этом году не будет.');
        return { conceived: false };
    }
    if (!canChild) {
        log('❤️ Вы с ' + r.name + ' провели ночь вместе (' + methodLabel + ').');
        return { conceived: false };
    }
    // Зачатие возможно, только если в паре есть женщина.
    var mother = pregnantPartner(r);
    if (!mother) {
        log('❤️ Вы с ' + r.name + ' провели ночь вместе (' + methodLabel + ').');
        return { conceived: false };
    }
    var heroFert = fertilityFor(p.age, p.health);
    var partnerFert = fertilityFor(r.age, r.health);
    var fertFactor = (heroFert + partnerFert) / 200; // общая фертильность пары, 0..1
    var base = 0.3; // базовый шанс зачать при полной фертильности
    var protection;
    if (method === 'none') {
        protection = 1;
    } else if (method === 'condom') {
        // Презерватив надёжен, но есть небольшой шанс (2–3%), что он порвётся — тогда защита как без него.
        protection = Math.random() < 0.025 ? 1 : 0.02;
    } else {
        protection = 0.02; // таблетки — высокая защита
    }
    var chance = base * fertFactor * protection;
    if (Math.random() < chance) {
        conceiveChild(r);
        return { conceived: true, mother: mother.name, partner: r.name };
    }
    log('❤️ Вы с ' + r.name + ' провели ночь вместе (' + methodLabel + '). Беременность не наступила.');
    return { conceived: false };
}

// Уникальный набор взаимодействий для каждого типа отношений.
function relationshipActionsFor(r, i) {
    // На расстоянии: живые встречи заменяются звонком и приездом в гости.
    if (isDistant(r)) {
        return '<button class="btn" data-rel-action="call" data-person="' + i + '">📞 Позвонить / видеозвонок</button>' +
            '<button class="btn" data-rel-action="gift" data-person="' + i + '">📦 Отправить подарок · ' + fmt(localCost(300)) + '</button>' +
            '<button class="btn primary" data-rel-action="visit" data-person="' + i + '">✈️ Прилететь в гости · билеты ' + fmt(visitTicketCost(r)) + '</button>';
    }
    var a = '<button class="btn" data-rel-action="talk" data-person="' + i + '">💬 Пообщаться</button>' +
        '<button class="btn" data-rel-action="gift" data-person="' + i + '">🎁 Подарок · ' + fmt(localCost(300)) + '</button>';
    if (r.status === 'Родитель') {
        a += '<button class="btn" data-rel-action="askMoney" data-person="' + i + '">💸 Попросить денег</button>' +
            '<button class="btn" data-rel-action="advice" data-person="' + i + '">🧠 Спросить совет</button>' +
            '<button class="btn" data-rel-action="helpHome" data-person="' + i + '">🏠 Помочь по дому</button>';
    } else if (r.sibling) {
        a += '<button class="btn" data-rel-action="support" data-person="' + i + '">🤝 Поддержать</button>' +
            '<button class="btn" data-rel-action="argue" data-person="' + i + '">💥 Поспорить</button>' +
            '<button class="btn" data-rel-action="helpOut" data-person="' + i + '">🆘 Попросить выручить</button>';
        if (p.age < 18 && r.age < 18) a += '<button class="btn" data-rel-action="play" data-person="' + i + '">🧸 Поиграть вместе</button>';
    } else if (r.status === 'Ребёнок') {
        // Действия с детьми зависят от возраста: чем старше ребёнок, тем больше возможностей.
        if (r.age <= 6) a += '<button class="btn" data-rel-action="readStory" data-person="' + i + '">📖 Почитать сказку</button>';
        if (r.age <= 12) a += '<button class="btn" data-rel-action="park" data-person="' + i + '">🏞️ Отвести в парк</button>';
        if (r.age >= 7 && r.age <= 17) {
            a += '<button class="btn" data-rel-action="homework" data-person="' + i + '">📚 Помочь с уроками</button>' +
                '<button class="btn" data-rel-action="club" data-person="' + i + '">🎨 Отдать на кружок</button>';
        }
        a += '<button class="btn" data-rel-action="heartTalk" data-person="' + i + '">💗 Поговорить по душам</button>';
        if (r.age >= 6) a += '<button class="btn" data-rel-action="pocketMoney" data-person="' + i + '">💵 Дать карманные</button>';
        if (r.age >= 7) a += '<button class="btn" data-rel-action="punish" data-person="' + i + '">😠 Наказать за проступок</button>';
        if (r.age >= 10) a += '<button class="btn" data-rel-action="tutor" data-person="' + i + '">📚 Нанять репетитора</button>';
        if (r.age >= 7 && r.age <= 17 && !r.schoolType) a += '<button class="btn" data-rel-action="privateSchool" data-person="' + i + '">💎 Частная школа · ' + fmt(localCost(4000)) + '</button>';
        if (r.age >= 16) a += '<button class="btn" data-rel-action="payStudy" data-person="' + i + '">🎓 Оплатить учёбу</button>';
        // Давление и принуждение: жёсткие методы повышают «Ум», но бьют по счастью ребёнка и близости.
        if (r.age >= 5 && r.age <= 17) a += '<button class="btn" data-rel-action="sendClub" data-person="' + i + '">🎨 Отправить на кружок</button>';
        if (r.age >= 7 && r.age <= 17) a += '<button class="btn" data-rel-action="pressStudy" data-person="' + i + '">📕 Надавить: учиться</button>';
        if (r.age >= 12 && r.age <= 17) a += '<button class="btn" data-rel-action="banCompany" data-person="' + i + '">' + (r.badCompany ? '🚫 Запретить плохую компанию' : '🚫 Контроль общения') + '</button>';
        if (r.age >= 15 && r.age <= 17 && !r.forcedStudy) a += '<button class="btn" data-rel-action="forceUni" data-person="' + i + '">🎓 Настоять на университете · ' + fmt(localCost(8000)) + '</button>';
    } else if (r.status === 'Интрижка') {
        // Тайная связь: встречи повышают близость, но и градус подозрений партнёра.
        a += '<button class="btn" data-rel-action="affairMeet" data-person="' + i + '">🤫 Встретиться тайком</button>' +
            '<button class="btn red" data-rel-action="affairEnd" data-person="' + i + '">💔 Прекратить связь</button>';
    } else if (r.status === 'Супруг' || r.status === 'Партнёр') {
        a += '<button class="btn" data-rel-action="romantic" data-person="' + i + '">🌹 Романтическое свидание</button>' +
            '<button class="btn" data-rel-action="vacation" data-person="' + i + '">🧳 Мини-отпуск</button>' +
            '<button class="btn" data-rel-action="fight" data-person="' + i + '">😤 Поссориться</button>' +
            '<button class="btn" data-rel-action="makeup" data-person="' + i + '">🤗 Помириться</button>';
        if (r.status === 'Партнёр') a += '<button class="btn primary" data-rel-action="marry" data-person="' + i + '">💍 Предложить пожениться</button>';
        if (p.age >= 16 && (r.age == null || r.age >= 16)) a += '<button class="btn primary" data-rel-action="love" data-person="' + i + '">❤️ Заняться любовью</button>';
        a += '<button class="btn red" data-rel-action="divorce" data-person="' + i + '">💔 ' + (r.status === 'Супруг' ? 'Развестись' : 'Расстаться') + '</button>';
    } else if (r.status === 'Бывший') {
        // Бывший партнёр / супруг: романтики нет, но пообщаться и встретиться можно.
        a += '<button class="btn" data-rel-action="hangout" data-person="' + i + '">☕ Встретиться</button>' +
            '<button class="btn" data-rel-action="news" data-person="' + i + '">📰 Обсудить новости</button>';
    } else if (isFriend(r)) {
        a += '<button class="btn" data-rel-action="hangout" data-person="' + i + '">☕ В кафе / потусить</button>' +
            '<button class="btn" data-rel-action="news" data-person="' + i + '">📰 Обсудить новости</button>';
        // Порекомендовать на работу можно только совершеннолетнему другу.
        if (r.age >= 18) a += '<button class="btn" data-rel-action="recommend" data-person="' + i + '">💼 Порекомендовать на работу</button>';
        // Повышение до «Лучший друг» доступно при очень высокой близости (свыше 80%).
        if (r.status === 'Друг' && r.closeness > 80) a += '<button class="btn primary" data-rel-action="bestFriend" data-person="' + i + '">⭐ Стать лучшими друзьями</button>';
        if (r.gender !== p.appearance.gender) {
            if (hasPartnerOrSpouse()) {
                a += '<button class="btn" disabled title="Сначала нужно развестись / расстаться">🔒 Предложить встречаться</button>';
                // Флирт с другом противоположного пола, пока ты в отношениях — путь к тайной связи.
                if (p.age >= 18 && r.age >= 18) a += '<button class="btn" data-rel-action="flirt" data-person="' + i + '">😏 Флирт</button>';
            } else {
                a += '<button class="btn primary" data-rel-action="date" data-person="' + i + '">❤️ Предложить встречаться</button>';
            }
        }
    }
    return a;
}

// Карточка персонажа в списке отношений (используется и для партнёра, и для остальных).
function relationCardHTML(r, i) {
    var dead = !!r.dead;
    var color = r.closeness >= 70 ? '#52c9a1' : r.closeness >= 40 ? '#eebd55' : '#ef657b';
    var actions = dead ? '' : relationshipActionsFor(r, i);
    ensurePersonProfile(r);
    var ageLabel = personLifeStage(r);
    // «Достаток семьи» показываем не только родителям, но и друзьям, партнёрам и супругам.
    var showWealth = ['Родитель', 'Отчим', 'Мачеха', 'Друг', 'Лучший друг', 'Партнёр', 'Супруг'].indexOf(r.status) !== -1;
    var roleTag = r.sibling ? ' <span class="pill">' + escapeHTML(treeRole(r)) + '</span>' : '';
    // Тайная связь помечается отдельным бейджем — партнёр не должен её заметить в списке.
    if (r.status === 'Интрижка') roleTag += ' <span class="pill" style="background:#813d50;border-color:#a54c61">🔒 Тайная связь</span>';
    var genderLabel = r.appearance.gender === 'М' ? 'Мужской' : 'Женский';
    // Фертильность показываем у партнёра / супруга — она влияет на шанс зачать ребёнка.
    var fertilityLine = (r.status === 'Партнёр' || r.status === 'Супруг' || r.status === 'Интрижка') ? '<div>🍼 Фертильность: <b>' + fertilityFor(r.age, r.health) + '%</b></div>' : '';
    // Пометки о ребёнке (плохая компания, наставление, кружок) и о родне сиблингов.
    var extraNotes = '';
    if (r.status === 'Ребёнок') {
        if (r.badCompany) extraNotes += '<div>⚠️ <b>Плохая компания</b> — стоит вмешаться</div>';
        if (r.forcedStudy) extraNotes += '<div>🎓 Наставление: <b>' + escapeHTML(r.forcedStudy) + '</b></div>';
        if (r.club) extraNotes += '<div>🎨 Кружок: <b>ходит</b></div>';
    }
    if (r.bornTo) extraNotes += '<div>🌱 Из семьи: <b>' + escapeHTML(r.bornTo) + '</b></div>';
    if (r.kinOf) extraNotes += '<div>💍 Супруг(а) ' + escapeHTML(r.kinOf) + '</div>';
    var profileInfo = '<div class="small muted" style="display:grid;gap:5px;margin:10px 0"><div>🎂 Возраст: <b>' + (r.age != null ? r.age : '—') + ' лет</b> · <b>' + escapeHTML(ageLabel) + '</b>' + roleTag + '</div><div>🎓 Образование: <b>' + escapeHTML(r.education || 'Не указано') + '</b></div><div>💼 Профессия: <b>' + escapeHTML(r.profession || 'Не указана') + '</b></div>' + (showWealth ? '<div>💰 Достаток семьи: <b>' + escapeHTML(r.wealth || (r.status === 'Родитель' ? (p.familyWealth || 'Средний') : 'Средний')) + '</b></div>' : '') + extraNotes + (dead ? '<div style="color:#ef9bb0">🕊️ Умер(ла) в ' + (r.deadAge != null ? r.deadAge : r.age) + ' лет</div>' : '') + '</div>';
    // «Привлекательность» отображается у всех персонажей без исключения.
    var looks = '<div class="appearance-meta small"><div>✨ Привлекательность: <b>' + (r.appearance.attractiveness || 0) + '%</b></div><div>Пол: <b>' + genderLabel + '</b> · Тон кожи: <span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + r.appearance.skin + ';vertical-align:middle"></span></div>' + fertilityLine + '<div>Причёска: ' + (r.appearance.hairStyle || '') + ' · Цвет волос: <span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + r.appearance.hairColor + ';vertical-align:middle"></span></div><div>Цвет глаз: <span style="display:inline-block;width:11px;height:11px;border-radius:50%;background:' + r.appearance.eyeColor + ';vertical-align:middle"></span> · Одежда: ' + (r.appearance.outfit || '') + '</div><div>Аксессуары: ' + (r.appearance.glasses ? 'очки' : 'нет очков') + ', ' + (r.appearance.hat ? 'головной убор' : 'без головного убора') + '</div></div>';
    var closenessBlock = dead ? '' : '<div class="flex between small muted"><span>Близость</span><b>' + r.closeness + '%</b></div><div class="statbar"><div class="fill" style="width:' + r.closeness + '%;background:' + color + '"></div></div>';
    return '<div class="action' + (dead ? ' is-dead' : '') + '"><div class="flex center" style="gap:10px">' + avatarHTML(r.appearance, true, r.happiness || p.happy, r.age != null ? r.age : (r.status === 'Ребёнок' ? 3 : 22), r.name) + '<div style="min-width:0;flex:1"><b>' + escapeHTML(r.name) + '</b> <button class="rename-btn" data-rename="' + i + '" title="Переименовать">✏️</button><div class="small muted">' + escapeHTML(roleLabel(r)) + distantPill(r) + '</div></div></div>' + profileInfo + looks + closenessBlock + (actions ? '<div class="grid two" style="margin-top:5px">' + actions + '</div>' : '') + '</div>';
}

// Блок категории близких с заголовком (порядок категорий задаёт вызывающий код).
// extra — дополнительный HTML под сеткой карточек (например, кнопки поиска друзей),
// empty — текст заглушки, когда в категории никого нет.
function relSection(title, entries, extra, empty) {
    var body = entries.length
        ? '<div class="grid two">' + entries.map(function (e) { return relationCardHTML(e.r, e.i); }).join('') + '</div>'
        : '<div class="action"><span class="small muted">' + (empty || 'Пока никого нет в этой категории.') + '</span></div>';
    return '<div class="rel-group"><div class="rel-group-title">' + title + '</div>' + body + (extra || '') + '</div>';
}

function relationshipScreen() {
    // Переключатель режимов: список близких или интерактивное семейное древо.
    var toggle = '<div class="rel-switch"><button class="btn ' + (relView === 'tree' ? '' : 'primary') + '" data-relview="list">👨‍👩‍👧‍👦 Список близких</button><button class="btn ' + (relView === 'tree' ? 'primary' : '') + '" data-relview="tree">🌳 Семейное древо</button></div>';
    if (relView === 'tree') {
        return '<div class="section-title">❤️ Отношения</div>' + toggle + '<p class="small muted" style="margin-bottom:13px">Визуальная схема твоей семьи по поколениям. Главный герой выделен рамкой, умершие родственники отмечены.</p>' + familyTreeHTML();
    }
    var people = p.relationships || [];
    // Партнёр / супруг выносится в отдельный верхний блок (отдельно от «Семьи» и «Друзей»).
    var partnerIdx = -1;
    for (var pi = 0; pi < people.length; pi++) {
        if (!people[pi].dead && (people[pi].status === 'Супруг' || people[pi].status === 'Партнёр')) { partnerIdx = pi; break; }
    }
    var partner = partnerIdx !== -1 ? people[partnerIdx] : null;
    var partnerSection;
    if (partner) {
        partnerSection = '<div class="rel-partner"><div class="rel-partner-title">❤️ Партнёр / Супруг(а)</div><div class="grid two">' + relationCardHTML(partner, partnerIdx) + '</div></div>';
    } else {
        partnerSection = '<div class="rel-partner"><div class="rel-partner-title">❤️ Партнёр / Супруг(а)</div><div class="action"><span class="small muted">Пока у тебя нет второй половинки. Знакомься, дружи и предлагай встречаться — как только вы сблизитесь, партнёр появится здесь.</span></div></div>';
    }
    // Жёсткий порядок категорий: партнёр / супруг(а) (блок выше) → дети → родители →
    // братья и сёстры → друзья. Раскладываем близких по корзинам в этом порядке.
    var childEntries = [];
    var parentEntries = [];
    var siblingEntries = [];
    var elderEntries = [];
    var kinEntries = [];
    var friendEntries = [];
    var exEntries = [];
    for (var oi = 0; oi < people.length; oi++) {
        if (oi === partnerIdx) continue;
        var oe = { r: people[oi], i: oi };
        var ost = people[oi].status;
        if (ost === 'Ребёнок') childEntries.push(oe);
        else if (ost === 'Родитель' || ost === 'Отчим' || ost === 'Мачеха') parentEntries.push(oe);
        else if (ELDER_STATUSES.indexOf(ost) !== -1) elderEntries.push(oe);
        else if (KIN_STATUSES.indexOf(ost) !== -1) kinEntries.push(oe);
        else if (people[oi].sibling) siblingEntries.push(oe);
        // Бывшие партнёры и супруги — в отдельную категорию (умершие тоже сюда).
        else if (ost === 'Бывший' || (people[oi].dead && (ost === 'Супруг' || ost === 'Партнёр'))) exEntries.push(oe);
        else friendEntries.push(oe);
    }
    var canMeet = p.age >= 15;
    var busy = hasPartnerOrSpouse();
    // Кнопка «Найти нового друга / подругу» с выбором круга знакомств.
    // Недоступные круги блокируются: «школа/вуз» — только если герой там учится,
    // «работа» — только если есть работа, «хобби» — только если есть увлечения.
    var schoolInfo = heroStudyInfo();
    var hobbyCount = p.hobbies ? Object.keys(p.hobbies).length : 0;
    var schoolBtn = schoolInfo.ok
        ? '<button class="btn" data-rel-create="friend" data-friend-scope="school">🎓 ' + (schoolInfo.kind === 'school' ? 'Школа' : 'Учёба') + '</button>'
        : '<button class="btn" disabled title="Сейчас ты нигде не учишься">🔒 Школа / учёба</button>';
    var workBtn = p.job
        ? '<button class="btn" data-rel-create="friend" data-friend-scope="work">💼 Работа</button>'
        : '<button class="btn" disabled title="Сначала устройся на работу">🔒 Работа</button>';
    var hobbyBtn = hobbyCount
        ? '<button class="btn" data-rel-create="friend" data-friend-scope="hobby">🎨 Хобби</button>'
        : '<button class="btn" disabled title="Сначала займись любым увлечением во вкладке «Развитие»">🔒 Хобби</button>';
    var friendFinder = canMeet
        ? '<div class="rel-friend-add"><div class="small muted" style="margin:8px 0 6px">Найти нового друга / подругу — выбери круг знакомств:</div>' +
          '<div class="flex wrap gap">' + schoolBtn + workBtn + hobbyBtn +
          '</div></div>'
        : '';
    var sections =
        relSection('👶 Дети', childEntries) +
        relSection('👪 Родители (и отчим / мачеха)', parentEntries) +
        relSection('👦👧 Братья и сёстры', siblingEntries) +
        (elderEntries.length ? relSection('👴 Бабушки, дедушки, дяди и тёти', elderEntries) : '') +
        (kinEntries.length ? relSection('👰 Семьи братьев и сестёр', kinEntries) : '') +
        relSection('🤝 Друзья', friendEntries, friendFinder) +
        relSection('<span class="ex-title">💔 Бывшие</span>', exEntries);
    var dateBlock = canMeet
        ? (busy
            ? '<div class="action" style="margin-top:12px"><div class="flex between center"><div><b>💗 Знакомства</b><div class="small muted">Пока ты в отношениях, новые свидания недоступны. Сначала нужно развестись / расстаться.</div></div><button class="btn" disabled>🔒 Пойти на свидание</button></div></div>'
            : '<div class="action" style="margin-top:12px"><div class="flex between center"><div><b>💗 Знакомства</b><div class="small muted">Найди вторую половинку — пригласи понравившегося человека на свидание.</div></div><button class="btn primary" data-rel-create="dateNew">💗 Пойти на свидание</button></div></div>')
        : '<div class="action" style="margin-top:12px"><b>🔒 Новые знакомства</b><span class="small muted">Поиск друзей и свидания появятся с 15 лет.</span></div>';
    // Если герой занят — доступна опция тайной связи на стороне (с 18 лет, не более одной).
    var hasAffair = people.some(function (x) { return x.status === 'Интрижка' && !x.dead; });
    var affairBlock = (canMeet && busy && p.age >= 18 && !hasAffair)
        ? '<div class="action" style="margin-top:12px"><div class="flex between center"><div><b>🕵️ Тайная связь</b><div class="small muted">Завести интрижку на стороне. Каждая встреча и каждый год повышают риск разоблачения — партнёр может узнать правду в любой момент.</div></div><button class="btn red" data-rel-create="affair">Завести интрижку</button></div></div>'
        : '';
    // Аптека: таблетки (на 1 применение) и спираль (постоянная контрацепция).
    var pharmacyBlock = p.age >= 16 ? '<div class="action" style="margin-top:12px"><div class="flex between center" style="flex-wrap:wrap;gap:8px"><div><b>💊 Аптека: контрацепция</b><div class="small muted">Таблетки — упаковка на 1 применение · ' + fmt(localCost(contraceptionCost)) + '. В запасе: <b>' + p.pills + '</b>.</div><div class="small muted" style="margin-top:5px">Спираль — постоянная защита · ' + fmt(localCost(spiralCost)) + (p.spiral ? ' · <b style="color:#52c9a1">установлена ✓</b>' : '') + '.</div></div><div class="flex gap"><button class="btn primary" data-rel-create="buyPills">Купить таблетки</button><button class="btn" data-rel-create="buySpiral" ' + (p.spiral ? 'disabled' : '') + '>Установить спираль</button></div></div></div>' : '';
    return '<div class="section-title">❤️ Отношения</div>' + toggle + '<p class="small muted" style="margin-bottom:13px">Поддерживай связь с близкими, заводи друзей и строй отношения. У каждого типа отношений свои действия, а близость меняется от твоих поступков.</p>' + partnerSection + sections + dateBlock + affairBlock + pharmacyBlock + '<div class="action" style="margin-top:12px"><div class="flex between center"><div><b>💸 Помощь семьи</b><div class="small muted">Попросить денег у родителей можно один раз в год. Шанс зависит от достатка семьи и близости.</div></div><button class="btn primary" data-rel-create="askMoney" ' + (p.age >= 90 ? 'disabled' : '') + '>Попросить денег</button></div><div class="small muted" style="margin-top:7px">Достаток семьи: <b>' + escapeHTML(p.familyWealth || 'Средний') + '</b></div></div><p class="small muted" style="margin-top:12px">Общение бесплатно, у каждого типа отношений свои действия. Одновременно можно иметь только одного партнёра или супруга. Романтические знакомства — только с противоположным полом. Дети появляются после действия «❤️ Заняться любовью»: шанс зависит от фертильности партнёров и способа защиты, и не чаще одного рождения в год. Интимная жизнь доступна с 16 лет. Персонажи могут отказать — и всегда называют причину. После расставания или развода партнёр переходит в категорию «💔 Бывшие».</p>';
}

// Случайный кандидат на роль тайного любовника(цы): противоположный пол,
// возраст близкий к герою, с внешностью и профессией.
function makeAffairCandidate(gender) {
    var age = Math.max(18, p.age + Math.floor(Math.random() * 9) - 4);
    var profile = careerProfile(age);
    return {
        name: firstNameFor(gender) + ' ' + randomSurname(gender),
        status: 'Интрижка',
        gender: gender,
        age: age,
        education: profile.education,
        profession: profile.profession,
        appearance: makeAppearance(gender),
        closeness: 55 + Math.floor(Math.random() * 21),
        wealth: rnd(wealthLevels),
        affairHeat: 1
    };
}

// Подпись-кандидат в окне выбора тайной связи: аватар, имя, возраст, профессия, источник.
function affairChoiceHTML(info, source) {
    return '<div style="display:flex;gap:10px;align-items:center">' +
        avatarHTML(info.appearance, true, info.happiness || 70, info.age, info.name) +
        '<div class="small" style="text-align:left;flex:1"><b>' + escapeHTML(info.name) + '</b><br>' +
        '🎂 ' + (info.age != null ? info.age : '—') + ' лет · ' + escapeHTML(info.profession || 'Безработный(ая)') + '<br>' +
        '<span class="muted">' + escapeHTML(source) + ' · ' + (info.appearance.gender === 'М' ? 'Мужчина' : 'Женщина') + '</span></div></div>';
}

// Начать тайную связь с выбранным кандидатом: проверяем, что слот ещё свободен,
// добавляем персонажа (если его ещё нет в списке) и показываем предупреждение.
function startAffair(person, source, existing) {
    if (peopleHasAffair()) { refusalModalFront('🕵️ Тайная связь', 'У тебя уже есть тайная связь.'); return; }
    if (!hasPartnerOrSpouse()) { refusalModalFront('🕵️ Тайная связь', 'Сначала нужны официальные отношения или брак.'); return; }
    if (!existing && (p.relationships || []).indexOf(person) === -1) p.relationships.push(person);
    if (person.status !== 'Интрижка') {
        person.status = 'Интрижка';
        person.affairHeat = 1;
    }
    p.actions++;
    var partner = currentPartner();
    var partnerName = partner ? partner.name : 'Твой партнёр';
    log('🕵️ Ты завёл(а) тайную связь с ' + person.name + ' (' + source + '). ' + partnerName + ' пока ничего не знает.');
    eventFront('🕵️ Связь началась', '<b>' + escapeHTML(person.name) + '</b> согласен(на) на тайные встречи. Каждая встреча и каждый год повышают риск разоблачения — ' + escapeHTML(partnerName) + ' может узнать правду в любой момент.',
        [{ label: 'Понятно, буду осторожен(на)', run: function () { }, result: '' }]);
}

function peopleHasAffair() {
    return (p.relationships || []).some(function (x) { return x.status === 'Интрижка' && !x.dead; });
}

// Эффект «настоять на университете»: фиксируем выбранное направление в карточке ребёнка.
function forceStudySet(r, label) {
    r.forcedStudy = label;
    r.int = clamp((r.int || 45) + 5);
    r.happiness = clamp((r.happiness || 70) - 15);
    r.closeness = clamp(r.closeness - 12);
    p.actions++;
    log('🎓 Ты настоял(а) на университете для ' + r.name + ' — направление «' + label + '». Ребёнок подавлен и отдалился.');
}

function relationshipAction(action, index, scope) {
    var people = p.relationships;
    if (action === 'buySpiral') {
        if (p.age < 16) { notify('Контрацепция доступна с 16 лет.'); return; }
        if (p.spiral) { notify('Спираль уже установлена — постоянная защита действует.'); return; }
        var spiralPrice = localCost(spiralCost);
        if (!spend(spiralPrice)) return;
        p.spiral = true;
        log('💊 Тебе установили спираль (' + fmt(spiralPrice) + '). Теперь действует постоянная контрацепция.');
        notify('Спираль установлена. Случайная беременность при «Прожить год» больше не грозит.');
        render();
        showTab();
        return;
    }
    if (action === 'affair') {
        if (p.age < 18) { notify('Тайные связи доступны с 18 лет.'); return; }
        if (!hasPartnerOrSpouse()) { notify('Сначала нужны официальные отношения или брак.'); return; }
        if (people.some(function (x) { return x.status === 'Интрижка' && !x.dead; })) { notify('У тебя уже есть тайная связь.'); return; }
        // Тайный партнёр — противоположный пол, возраст близкий к герою.
        // Игрок сам выбирает, с кем именно начать связь: из друзей,
        // коллег или случайных знакомых — с предпросмотром внешности.
        var loverGender = p.appearance.gender === 'М' ? 'Ж' : 'М';
        var candidates = [];
        // 1) Подходящие друзья противоположного пола.
        people.forEach(function (x) {
            if (x.dead || x.gender !== loverGender || x.sibling) return;
            if (['Супруг', 'Партнёр', 'Интрижка', 'Ребёнок', 'Родитель', 'Отчим', 'Мачеха'].indexOf(x.status) !== -1) return;
            if (x.age != null && x.age < 18) return;
            candidates.push({ source: 'Друг / знакомый', person: x, existing: true });
        });
        // 2) Коллеги по работе (случайные, если герой работает).
        if (p.job) {
            for (var ci = 0; ci < 2; ci++) candidates.push({ source: 'Коллега', person: makeAffairCandidate(loverGender), existing: false });
        }
        // 3) Случайные знакомые.
        for (var si = 0; si < 2; si++) candidates.push({ source: 'Случайный знакомый', person: makeAffairCandidate(loverGender), existing: false });
        if (!candidates.length) {
            refusalModal('🕵️ Тайная связь', 'Сейчас нет подходящих кандидатов для тайной связи — нужен человек противоположного пола не младше 18 лет.');
            return;
        }
        var choices = candidates.map(function (cand) {
            var info = cand.person;
            return {
                label: affairChoiceHTML(info, cand.source),
                run: function () { startAffair(info, cand.source, cand.existing); },
                result: ''
            };
        });
        choices.push({ label: 'Отказаться', run: function () { }, result: '' });
        event('🕵️ Тайная связь', 'Ты занят(а) — и тебе нужна тайная связь на стороне. С кем именно ты хочешь начать? Выбери кандидата:', choices);
        return;
    }
    if (action === 'buyPills') {
        if (p.age < 16) { notify('Противозачаточные таблетки доступны с 16 лет.'); return; }
        var pillCost = localCost(contraceptionCost);
        if (!spend(pillCost)) return;
        p.pills++;
        log('💊 Ты купил(а) упаковку противозачаточных таблеток (' + fmt(pillCost) + '). В запасе: ' + p.pills + '.');
        notify('Куплена упаковка противозачаточных. В запасе: ' + p.pills + '.');
        render();
        showTab();
        return;
    }
    if (action === 'askMoney') {
        if (p.lastParentMoneyYear === p.age) {
            notify('Ты уже просил финансовую помощь в этом году. Попробуй снова в следующем.');
            return;
        }
        p.lastParentMoneyYear = p.age;
        var parents = people.filter(function (x) { return x.status === 'Родитель'; });
        var closeness = parents.length ? parents.reduce(function (a, x) { return a + x.closeness; }, 0) / parents.length : 50;
        var wealthBonus = askMoneyChance[p.familyWealth || 'Средний'];
        var chance = Math.min(0.9, Math.max(0.08, wealthBonus + closeness / 250 + (p.parentCareerBonus || 0) * 0.04));
        if (Math.random() < chance) {
            var amount = localCost(askMoneyAmount[p.familyWealth || 'Средний']);
            p.money += amount;
            p.earned += amount;
            change('happy', 4);
            log('💸 Родители помогли тебе деньгами: +' + fmt(amount) + '.');
            notify('Родители согласились помочь и дали тебе ' + fmt(amount) + '.');
        } else {
            change('happy', -2);
            log('💬 Ты попросил у родителей денег, но они пока не смогли помочь.');
            // Конкретная причина отказа: финансы семьи, близость или обе причины сразу.
            var moneyReasons = [];
            if ((p.familyWealth || 'Средний') === 'Низкий') moneyReasons.push({ w: 3, text: '«У самого сейчас туго с деньгами — помогать нечем».' });
            if (closeness < 40) moneyReasons.push({ w: 2, text: '«Мы недостаточно близки — я не могу тебе так доверять».' });
            if ((p.familyWealth || 'Средний') === 'Высокий' && closeness < 55) moneyReasons.push({ w: 1, text: '«При всём достатке мне не нравится, что ты просишь деньги».' });
            moneyReasons.push({ w: 1, text: '«Сейчас не могу помочь — нет свободных денег».' });
            refusalModal('💸 Помощь семьи', '<b>' + escapeHTML(parents.length ? rnd(parents).name : 'Родитель') + '</b> отказал(а):<br><br>' + pickWeighted(moneyReasons) + '<br><br><span class="small muted">Попробуй укрепить отношения с родными или попросить снова в следующем году.</span>');
        }
        render();
        showTab();
        return;
    }
    if (action === 'friend') {
        if (p.age < 15) { refusalModal('👥 Знакомства', 'Новые знакомства станут доступны с 15 лет.'); return; }
        if (people.filter(function (x) { return isFriend(x); }).length >= 8) { refusalModal('👥 Знакомства', 'У тебя уже достаточно друзей — максимум 8.'); return; }
        var circle = scope === 'work' || scope === 'hobby' ? scope : 'school';
        var school = heroStudyInfo();
        var hobbyCount2 = p.hobbies ? Object.keys(p.hobbies).length : 0;
        // Контекстный поиск: нельзя завести друга из вуза/школы, если герой там не учится,
        // с работы — если нет работы, из хобби — если нет увлечений.
        if (circle === 'work' && !p.job) { refusalModal('👥 Знакомства', 'Чтобы заводить друзей на работе, сначала нужно устроиться на работу.'); return; }
        if (circle === 'hobby' && !hobbyCount2) { refusalModal('👥 Знакомства', 'Чтобы знакомиться на занятиях хобби, сначала займись любым увлечением во вкладке «Развитие».'); return; }
        if (circle === 'school' && !school.ok) { refusalModal('👥 Знакомства', 'Сейчас ты нигде не учишься — нет круга «школа / вуз», из которого можно завести друга.'); return; }
        var circleText = circle === 'work' ? 'на работе' : circle === 'hobby' ? 'на занятиях хобби' : 'в ' + school.place;
        var gender = Math.random() < 0.5 ? 'М' : 'Ж';
        var first = firstNameFor(gender);
        var last = randomSurname(gender);
        // Возраст друга соответствует кругу: одноклассники/одногруппники — близкого возраста,
        // коллеги и знакомые по хобби — из взрослого окружения.
        var friendAge;
        if (circle === 'school') {
            friendAge = Math.max(school.minAge, Math.min(school.maxAge, p.age + Math.floor(Math.random() * 7) - 3));
        } else {
            friendAge = Math.max(15, p.age + Math.floor(Math.random() * 9) - 4);
        }
        var friendProfile = careerProfile(friendAge);
        people.push({
            name: first + ' ' + last,
            status: 'Друг',
            gender: gender,
            age: friendAge,
            education: friendProfile.education,
            profession: friendProfile.profession,
            appearance: makeAppearance(gender),
            closeness: (circle === 'school' ? (p.schoolType === 'private' ? 62 : 50) : 42) + Math.floor(Math.random() * 21),
            wealth: rnd(wealthLevels)
        });
        log('👥 Ты познакомился с ' + first + ' ' + last + ' ' + circleText + '. Возможно, это начало крепкой дружбы.');
    } else if (action === 'dateNew') {
        if (p.age < 15) { notify('Свидания станут доступны с 15 лет.'); return; }
        if (people.some(function (x) { return !x.dead && (x.status === 'Партнёр' || x.status === 'Супруг'); })) { notify('Сначала нужно развестись / расстаться.'); return; }
        // Строгая гетеро-фильтрация: мужчина знакомится только с девушками, и наоборот.
        var candidateGender = p.appearance.gender === 'М' ? 'Ж' : 'М';
        var candidateName = firstNameFor(candidateGender);
        var candidateAge = Math.max(15, p.age + Math.floor(Math.random() * 7) - 3);
        var candidateProfile = careerProfile(candidateAge);
        var candidate = {
            name: candidateName + ' ' + randomSurname(candidateGender),
            status: 'Друг',
            gender: candidateGender,
            age: candidateAge,
            education: candidateProfile.education,
            profession: candidateProfile.profession,
            appearance: makeAppearance(candidateGender),
            closeness: 55 + Math.floor(Math.random() * 16),
            wealth: rnd(wealthLevels)
        };
        people.push(candidate);
        log('💗 Ты сходил на свидание с ' + candidate.name + '. Между вами появилась симпатия.');
        event('💗 Удачное свидание', 'Встреча прошла приятно. Вы хорошо провели время. Что дальше?', [
            { label: 'Предложить продолжить общение', run: function () {
                // Симпатия не гарантирована: кандидат может вежливо отказать.
                var declineReasons = [];
                if (candidate.closeness < 65) declineReasons.push({ w: 3, text: '«Ты мне понравился(ась), но мы пока слишком мало знакомы». Близость всего ' + candidate.closeness + '%.' });
                if ((candidate.happiness || 70) < 50) declineReasons.push({ w: 2, text: '«Сейчас я не готов(а) к отношениям — давай пока просто общаться».' });
                if (p.age < 18 || candidate.age < 18) declineReasons.push({ w: 1, text: '«Я ещё не готов(а) к серьёзным отношениям».' });
                declineReasons.push({ w: 1, text: '«Спасибо за приглашение, но я сейчас ищу другое».' });
                if (Math.random() < 0.3) {
                    candidate.closeness = clamp(candidate.closeness - 5);
                    refusalModalFront('💔 Отказ', '<b>' + escapeHTML(candidate.name) + '</b> отказал(а):<br><br>' + pickWeighted(declineReasons));
                } else {
                    candidate.closeness = clamp(candidate.closeness + 12);
                    change('happy', 8);
                    log('💗 ' + candidate.name + ' согласен(на) продолжить общение — симпатия взаимна.');
                }
            }, result: '' },
            { label: 'Остаться просто знакомыми', run: function () { candidate.closeness = clamp(candidate.closeness - 5); }, result: 'Вы решили не торопить события.' }
        ]);
        render();
        showTab();
        return;
    } else {
        var r = people[index];
        if (!r) return;
        if (action === 'talk') {
            var gain = 8 + Math.floor(Math.random() * 8);
            r.closeness = clamp(r.closeness + gain);
            change('happy', 3);
            p.actions++;
            log('💬 Ты пообщался с ' + r.name + '. Близость: +' + gain + '%.');
        } else if (action === 'gift') {
            if (!spend(localCost(300))) return;
            r.closeness = clamp(r.closeness + 18);
            change('happy', 4);
            p.actions++;
            log('🎁 Ты сделал подарок для ' + r.name + '. Близость заметно выросла.');
        } else if (action === 'call') {
            if (!isDistant(r)) return;
            var callGain = 6 + Math.floor(Math.random() * 6);
            r.closeness = clamp(r.closeness + callGain);
            change('happy', 2);
            p.actions++;
            log('📞 Ты созвонился(ась) с ' + r.name + ' по видеосвязи. Близость: +' + callGain + '%.');
        } else if (action === 'visit') {
            if (!isDistant(r)) return;
            var visitTickets = visitTicketCost(r);
            if (p.job && p.lastVacationYear === p.age) { notify('На эту поездку нужен отпуск, но ты уже брал(а) отпуск в этом году. Попробуй в следующем.'); return; }
            if (!spend(visitTickets)) return;
            if (p.job) p.lastVacationYear = p.age;
            r.closeness = clamp(r.closeness + 28);
            r.happiness = clamp((r.happiness || 70) + 10);
            change('happy', 10);
            change('energy', -8);
            p.actions++;
            log('✈️ Ты прилетел(а) в гости к ' + r.name + ' — провели время вместе! Билеты обошлись в ' + fmt(visitTickets) + '.');
        } else if (action === 'date') {
            if (!isFriend(r)) return;
            if (hasPartnerOrSpouse()) { refusalModal('❤️ Свидание', 'Ты уже в отношениях — сначала нужно развестись / расстаться.'); return; }
            if (r.gender === p.appearance.gender) { refusalModal('❤️ Свидание', 'Романтические отношения возможны только с человеком противоположного пола.'); return; }
            if (r.closeness < 60) { refusalModal('❤️ Свидание', '<b>' + escapeHTML(r.name) + '</b> отказал(а):<br><br>«Слишком мало знакомы — близость всего ' + r.closeness + '%, нужно не ниже 60%». Сначала укрепите дружбу.'); return; }
            // Даже при достаточной близости персонаж может отказать — с конкретной причиной.
            if (refusalRoll(r, softRefusalReasons(r), 0.35)) return;
            r.status = 'Партнёр';
            r.closeness = clamp(r.closeness + 10);
            change('happy', 15);
            p.actions++;
            log('❤️ Вы с ' + r.name + ' начали встречаться!');
        } else if (action === 'marry') {
            if (r.status !== 'Партнёр') return;
            // Жёсткий запрет на двоежёнство / двумужество: супруг(а) может быть только один.
            if (people.some(function (x, idx) { return idx !== index && !x.dead && (x.status === 'Супруг' || x.status === 'Партнёр'); })) {
                notify('Сначала нужно развестись / расстаться.'); return;
            }
            if (r.closeness < 70) { refusalModal('💍 Предложение руки и сердца', '<b>' + escapeHTML(r.name) + '</b> отказал(а):<br><br>«Для брака нужно больше близости — сейчас всего ' + r.closeness + '%, а нужно не ниже 70%».'); return; }
            // Брак — серьёзный шаг: персонаж может отказать из-за настроения,
            // неуверенности, недостатка времени или финансовых трудностей.
            var marryReasons = softRefusalReasons(r);
            marryReasons.push({ w: 2, text: '«Брак — слишком серьёзный шаг прямо сейчас, давай подождём».' });
            marryReasons.push({ w: 2, text: '«Я люблю тебя, но ещё не готов(а) к кольцам и общей жизни».' });
            if (p.money < localCost(3000)) marryReasons.push({ w: 2, text: '«У тебя сейчас туго с деньгами — не время для свадьбы».' });
            if (refusalRoll(r, marryReasons, 0.3)) return;
            r.status = 'Супруг';
            r.closeness = clamp(r.closeness + 12);
            // Родители супруга(и) — появятся в семейном древе.
            if (!r.parents) {
                var spCountry = currentCountry();
                var spBase = spCountry.surnames.find(function (base) {
                    return r.name.indexOf(surnameForInCountry(base, 'М', spCountry)) !== -1 || r.name.indexOf(surnameForInCountry(base, 'Ж', spCountry)) !== -1;
                }) || rnd(spCountry.surnames);
                r.parents = [
                    makeRelativePerson(spCountry, spBase, 'М', Math.max(20, r.age + 22 + Math.floor(Math.random() * 8)), 'Родитель', 60),
                    makeRelativePerson(spCountry, spBase, 'Ж', Math.max(20, r.age + 20 + Math.floor(Math.random() * 8)), 'Родитель', 60)
                ];
            }
            change('happy', 20);
            p.actions++;
            log('💍 Вы с ' + r.name + ' поженились!');
        } else if (action === 'love') {
            if (r.status !== 'Супруг' && r.status !== 'Партнёр') return;
            if (p.age < 16 || (r.age != null && r.age < 16)) { refusalModal('❤️ Близость', 'Интимная жизнь доступна с 16 лет — вы оба должны быть не младше.'); return; }
            // Партнёр может отказать: плохое настроение, холодность, усталость героя.
            var loveReasons = [];
            if ((r.happiness == null ? 70 : r.happiness) < 45) loveReasons.push({ w: 3, text: '«У меня сейчас нет настроения — плохое самочувствие и усталость».' });
            if (r.closeness < 40) loveReasons.push({ w: 2, text: '«Между нами сейчас холодок — сначала нужно пообщаться».' });
            if (p.energy < 25) loveReasons.push({ w: 2, text: '«Ты слишком устал(а) — я это чувствую».' });
            loveReasons.push({ w: 1, text: '«Сейчас не время — давай как-нибудь в другой раз».' });
            if (refusalRoll(r, loveReasons, 0.25)) return;
            var bornThisYear = (p.birthYear === p.age);
            // Обязательное модальное окно: художественное описание, шкалы
            // удовлетворённости обоих партнёров и выбор способа защиты.
            // После акта покажется окно завершения и, при зачатии, баннер беременности.
            var sat = loveSatisfaction(r);
            var loveDesc = rnd(loveScenes) +
                '<p class="small" style="margin-top:9px">' + escapeHTML(r.name) + (r.closeness >= 70 ? ' отвечает тебе взаимностью — близость между вами на высоте.' : ' слегка смущается, но не отказывает — между вами ещё есть что преодолевать.') + '</p>' +
                satBar('😊 Твоё удовлетворение', sat.you) +
                satBar('💗 Удовлетворение ' + r.name, sat.them) +
                '<p class="small muted" style="margin-top:10px">Фертильность: ты — ' + fertilityFor(p.age, p.health) + '%, ' + escapeHTML(r.name) + ' — ' + fertilityFor(r.age, r.health) + '%. Вероятность зачатия зависит от фертильности обоих и выбранного способа защиты.</p>' +
                (bornThisYear ? '<p class="small muted">В этом году у вас уже родился ребёнок — ещё одного в этом году не будет.</p>' : '');
            var loveDone = function (method, label) {
                return function () {
                    var res = doLove(r, method);
                    eventFront('🌙 Близость завершена', rnd(loveAfterScenes) + '<br><br><span class="small muted">Способ защиты: ' + label + '.</span>',
                        [{ label: 'Продолжить', run: function () { }, result: '' }]);
                    if (res.conceived) showPregnancy(res.mother, res.partner);
                };
            };
            var loveOptions = [
                { label: '🤍 Без контрацепции', run: loveDone('none', 'без контрацепции'), result: '' },
                { label: '🛡️ С презервативом (2–3% риск разрыва)', run: loveDone('condom', 'с презервативом'), result: '' },
                { label: '💊 Противозачаточные таблетки' + (p.pills > 0 ? ' (в запасе: ' + p.pills + ')' : ' — нет в запасе'), run: loveDone('pills', 'с противозачаточными таблетками'), result: '', disabled: p.pills <= 0 }
            ];
            event('❤️ Близость с ' + r.name, loveDesc, loveOptions);
            return;
        } else if (action === 'affairMeet') {
            if (r.status !== 'Интрижка') return;
            if (!spend(localCost(250))) return;
            r.affairHeat = Math.min(10, (r.affairHeat || 0) + 1);
            r.closeness = clamp(r.closeness + 10);
            r.happiness = clamp((r.happiness || 70) + 6);
            change('happy', 6);
            p.actions++;
            log('🤫 Ты тайно встретился(ась) с ' + r.name + '. Близость выросла, но риск разоблачения тоже.');
        } else if (action === 'affairEnd') {
            if (r.status !== 'Интрижка') return;
            r.status = 'Друг';
            r.affairHeat = 0;
            r.flirtHeat = 0;
            r.closeness = clamp(r.closeness - 15);
            change('happy', -4);
            p.actions++;
            log('💔 Ты прекратил(а) тайную связь с ' + r.name + '.');
        } else if (action === 'flirt') {
            if (!isFriend(r)) return;
            if (!hasPartnerOrSpouse()) { notify('Флирт на стороне имеет смысл, только когда ты в отношениях.'); return; }
            if (r.gender === p.appearance.gender) { notify('Романтический флирт возможен только с человеком противоположного пола.'); return; }
            if (r.age < 18 || p.age < 18) { notify('Романтические отношения доступны с 18 лет.'); return; }
            // Флирт может не встретить отклика — особенно при плохом настроении друга.
            if ((r.happiness == null ? 70 : r.happiness) < 40 && Math.random() < 0.5) {
                refusalModal('😏 Флирт', '<b>' + escapeHTML(r.name) + '</b> не заметил(а) твоих намёков:<br><br>«Я сейчас не в настроении для таких игр».');
                r.closeness = clamp(r.closeness - 3);
                change('happy', -2);
                p.actions++;
            } else {
            r.flirtHeat = (r.flirtHeat || 0) + 1;
            r.closeness = clamp(r.closeness + 8);
            r.happiness = clamp((r.happiness || 70) + 5);
            change('happy', 4);
            p.actions++;
            log('😏 Ты пофлиртовал(а) с ' + r.name + '. Намёки стали смелее.');
            // После нескольких флиртов связь может перерасти в тайную интрижку.
            if (r.flirtHeat >= 3 && !people.some(function (x) { return x.status === 'Интрижка' && !x.dead; }) && Math.random() < 0.4) {
                r.status = 'Интрижка';
                r.affairHeat = 1;
                log('🕵️ Тёплые отношения с ' + r.name + ' переросли в тайную связь! Партнёр ничего не знает.');
                notify('🕵️ Ты начал(а) тайную связь с ' + r.name + '! Она помечена «🔒 Тайная связь» в списке близких.');
            }
            }
        } else if (action === 'advice') {
            if (r.status !== 'Родитель') return;
            r.closeness = clamp(r.closeness + 10);
            change('happy', 6);
            p.actions++;
            log('🧠 ' + r.name + ' дал(а) тебе жизненный совет. Стало немного спокойнее на душе.');
        } else if (action === 'helpHome') {
            if (r.status !== 'Родитель') return;
            r.closeness = clamp(r.closeness + 12);
            change('happy', 4);
            change('health', -2);
            p.actions++;
            log('🏠 Ты помог(ла) ' + r.name + ' по дому. Родители это ценят.');
        } else if (action === 'play') {
            if (!r.sibling) return;
            r.closeness = clamp(r.closeness + 14);
            r.happiness = clamp((r.happiness || 70) + 8);
            change('happy', 7);
            p.actions++;
            log('🧸 Вы с ' + r.name + ' весело поиграли вместе!');
        } else if (action === 'support') {
            if (!r.sibling) return;
            r.closeness = clamp(r.closeness + 14);
            r.happiness = clamp((r.happiness || 70) + 8);
            change('happy', 4);
            p.actions++;
            log('🤝 Ты поддержал(а) ' + r.name + '. Ваша связь стала крепче.');
        } else if (action === 'argue') {
            if (!r.sibling) return;
            r.closeness = clamp(r.closeness - 12);
            r.happiness = clamp((r.happiness || 70) - 8);
            change('happy', -3);
            p.actions++;
            log('💥 Вы с ' + r.name + ' поспорили. Настроение немного испортилось.');
        } else if (action === 'helpOut') {
            if (!r.sibling) return;
            if (r.closeness >= 50) {
                r.closeness = clamp(r.closeness + 8);
                change('happy', 6);
                log('🆘 ' + r.name + ' выручил(а) тебя в трудную минуту!');
            } else {
                r.closeness = clamp(r.closeness - 4);
                change('happy', -4);
                log('🆘 Ты попросил(а) ' + r.name + ' о помощи, но получил(а) отказ.');
                refusalModal('🆘 Отказ в помощи', '<b>' + escapeHTML(r.name) + '</b> отказал(а):<br><br>' + pickWeighted([
                    { w: 2, text: '«Я сам(а) еле свожу концы с концами — не могу помочь».' },
                    { w: 1, text: '«Мы не настолько близки, чтобы я бросил(а) свои дела ради тебя».' },
                    { w: 1, text: '«Сейчас не до тебя — давай как-нибудь потом».' }
                ]));
            }
            p.actions++;
        } else if (action === 'readStory') {
            if (r.status !== 'Ребёнок') return;
            r.closeness = clamp(r.closeness + 10);
            r.happiness = clamp((r.happiness || 70) + 8);
            change('happy', 4);
            p.actions++;
            log('📖 Ты почитал(а) ' + r.name + ' сказку перед сном.');
        } else if (action === 'park') {
            if (r.status !== 'Ребёнок') return;
            r.closeness = clamp(r.closeness + 12);
            r.happiness = clamp((r.happiness || 70) + 8);
            change('happy', 6);
            change('energy', -3);
            p.actions++;
            log('🏞️ Ты отвёл(а) ' + r.name + ' в парк — было весело!');
        } else if (action === 'heartTalk') {
            if (r.status !== 'Ребёнок') return;
            r.closeness = clamp(r.closeness + 14);
            r.happiness = clamp((r.happiness || 70) + 6);
            change('happy', 5);
            p.actions++;
            log('💗 Ты поговорил(а) с ' + r.name + ' по душам.');
        } else if (action === 'punish') {
            if (r.status !== 'Ребёнок') return;
            r.closeness = clamp(r.closeness - 10);
            r.happiness = clamp((r.happiness || 70) - 12);
            change('happy', -2);
            p.actions++;
            log('😠 Ты наказал(а) ' + r.name + ' за проступок.');
        } else if (action === 'tutor') {
            if (r.status !== 'Ребёнок') return;
            if (!spend(localCost(1200))) return;
            r.closeness = clamp(r.closeness + 6);
            if (r.education === 'Дошкольник') r.education = 'Учится в школе';
            r.happiness = clamp((r.happiness || 70) + 4);
            change('happy', 3);
            p.actions++;
            log('📚 Ты нанял(а) ' + r.name + ' репетитора.');
        } else if (action === 'homework') {
            if (r.status !== 'Ребёнок') return;
            r.closeness = clamp(r.closeness + 10);
            if (r.education === 'Дошкольник') r.education = 'Учится в школе';
            r.happiness = clamp((r.happiness || 70) + 5);
            change('happy', 4);
            p.actions++;
            log('📚 Ты помог(ла) ' + r.name + ' с уроками.');
        } else if (action === 'club') {
            if (r.status !== 'Ребёнок') return;
            if (!spend(localCost(600))) return;
            r.closeness = clamp(r.closeness + 8);
            r.happiness = clamp((r.happiness || 70) + 6);
            change('happy', 3);
            p.actions++;
            log('🎨 Ты записал(а) ' + r.name + ' на кружок. Ребёнок доволен.');
        } else if (action === 'pocketMoney') {
            if (r.status !== 'Ребёнок') return;
            if (!spend(localCost(200))) return;
            r.closeness = clamp(r.closeness + 8);
            change('happy', 2);
            p.actions++;
            log('💵 Ты дал(а) ' + r.name + ' карманные деньги.');
        } else if (action === 'privateSchool') {
            // Игрок сам оплачивает ребёнку элитную частную школу.
            if (r.status !== 'Ребёнок') return;
            if (r.schoolType) return;
            if (r.age < 7 || r.age > 17) { notify('Частная школа доступна для детей от 7 до 17 лет.'); return; }
            if (!spend(localCost(4000))) return;
            r.schoolType = 'private';
            r.education = 'Учится в частной школе';
            r.closeness = clamp(r.closeness + 8);
            r.happiness = clamp((r.happiness || 70) + 10);
            change('happy', 3);
            p.actions++;
            log('💎 Ты оплатил(а) ' + r.name + ' элитную частную школу. Ребёнок учится в лучшей школе города.');
        } else if (action === 'payStudy') {
            if (r.status !== 'Ребёнок') return;
            if (!spend(localCost(1500))) return;
            r.closeness = clamp(r.closeness + 12);
            r.education = 'Высшее образование';
            r.profession = 'Студент / специалист';
            change('happy', 5);
            p.actions++;
            log('🎓 Ты оплатил(а) учёбу ' + r.name + '. Это вклад в будущее.');
        } else if (action === 'pressStudy') {
            // Жёсткое давление: «Ум» растёт, но ребёнок несчастен и отдаляется.
            if (r.status !== 'Ребёнок') return;
            r.int = clamp((r.int || 45) + 10);
            r.happiness = clamp((r.happiness || 70) - 12);
            r.closeness = clamp(r.closeness - 8);
            p.actions++;
            log('📕 Ты жёстко заставил(а) ' + r.name + ' усердно учиться. Способности ребёнка растут, но он(а) несчастен(на) и отдаляется.');
        } else if (action === 'forceUni') {
            // Настоять на конкретном университете/факультете: дорого, ребёнок подавлен.
            if (r.status !== 'Ребёнок') return;
            if (r.forcedStudy) return;
            if (r.age < 15 || r.age > 17) { notify('Настоять на университете можно для подростка 15–17 лет.'); return; }
            if (!spend(localCost(8000))) return;
            event('🎓 Настоять на университете', '<b>' + escapeHTML(r.name) + '</b> заканчивает школу. Ты решаешь его(е) судьбу и настаиваешь на конкретном направлении. Выбери факультет:', [
                { label: '⚕️ Медицина', run: function () { forceStudySet(r, 'Медицина'); }, result: '' },
                { label: '💻 IT и инженерия', run: function () { forceStudySet(r, 'IT и инженерия'); }, result: '' },
                { label: '📊 Экономика и право', run: function () { forceStudySet(r, 'Экономика и право'); }, result: '' },
                { label: '📖 Гуманитарный / педагогический', run: function () { forceStudySet(r, 'Гуманитарный / педагогический'); }, result: '' }
            ]);
        } else if (action === 'banCompany') {
            if (r.status !== 'Ребёнок') return;
            if (!r.badCompany) { notify('За ' + r.name + ' пока не замечено дурной компании.'); return; }
            r.badCompany = false;
            r.happiness = clamp((r.happiness || 70) + 10);
            r.closeness = clamp(r.closeness + 6);
            p.actions++;
            log('🚫 Ты запретил(а) ' + r.name + ' общаться с плохой компанией — ребёнок исправился.');
        } else if (action === 'sendClub') {
            // Бесплатная «кружковая» мера давления: дешевле репетитора, но без тепла.
            if (r.status !== 'Ребёнок') return;
            r.club = true;
            r.happiness = clamp((r.happiness || 70) + 4);
            r.closeness = clamp(r.closeness - 6);
            p.actions++;
            log('🎨 Ты отправил(а) ' + r.name + ' на кружок. Ребёнок ходит, но не в восторге от принуждения.');
        } else if (action === 'romantic') {
            if (r.status !== 'Супруг' && r.status !== 'Партнёр') return;
            if (!spend(localCost(400))) return;
            r.closeness = clamp(r.closeness + 14);
            change('happy', 10);
            p.actions++;
            log('🌹 Ты устроил(а) романтическое свидание с ' + r.name + '.');
        } else if (action === 'vacation') {
            if (r.status !== 'Супруг' && r.status !== 'Партнёр') return;
            if (!spend(localCost(2500))) return;
            r.closeness = clamp(r.closeness + 20);
            r.happiness = clamp((r.happiness || 70) + 10);
            change('happy', 16);
            change('health', 5);
            p.actions++;
            log('🧳 Вы с ' + r.name + ' съездили в мини-отпуск. Отношения стали крепче.');
        } else if (action === 'fight') {
            if (r.status !== 'Супруг' && r.status !== 'Партнёр') return;
            r.closeness = clamp(r.closeness - 15);
            r.happiness = clamp((r.happiness || 70) - 10);
            change('happy', -6);
            p.actions++;
            log('😤 Вы с ' + r.name + ' серьёзно поссорились.');
        } else if (action === 'makeup') {
            if (r.status !== 'Супруг' && r.status !== 'Партнёр') return;
            r.closeness = clamp(r.closeness + 12);
            r.happiness = clamp((r.happiness || 70) + 10);
            change('happy', 6);
            p.actions++;
            log('🤗 Вы с ' + r.name + ' помирились.');
        } else if (action === 'divorce') {
            if (r.status !== 'Супруг' && r.status !== 'Партнёр') return;
            var wasSpouse = r.status === 'Супруг';
            // После разрыва / развода бывший партнёр переходит в категорию «💔 Бывшие».
            r.exType = r.status;
            r.status = 'Бывший';
            r.closeness = clamp(r.closeness - 30);
            r.happiness = clamp((r.happiness || 70) - 20);
            change('happy', -12);
            p.actions++;
            log(wasSpouse ? '💔 Вы с ' + r.name + ' развелись — теперь он(а) в списке «Бывших».' : '💔 Вы с ' + r.name + ' расстались — теперь он(а) в списке «Бывших».');
        } else if (action === 'hangout') {
            if (!isFriend(r) && r.status !== 'Бывший') return;
            if (!spend(localCost(250))) return;
            r.closeness = clamp(r.closeness + 12);
            change('happy', 7);
            p.actions++;
            log('☕ Ты сходил(а) с ' + r.name + ' в кафе и хорошо провёл(а) время.');
        } else if (action === 'news') {
            if (!isFriend(r) && r.status !== 'Бывший') return;
            r.closeness = clamp(r.closeness + 6);
            change('happy', 3);
            p.actions++;
            log('📰 Вы с ' + r.name + ' обсудили последние новости.');
        } else if (action === 'recommend') {
            if (!isFriend(r)) return;
            if (r.age < 18) { notify('Рекомендовать на работу можно только совершеннолетних.'); return; }
            if (r.closeness >= 50 && Math.random() < 0.6) {
                r.closeness = clamp(r.closeness + 10);
                change('happy', 5);
                log('💼 Ты порекомендовал(а) ' + r.name + ' на работу — и это помогло!');
            } else {
                r.closeness = clamp(r.closeness + 3);
                log('💼 Ты дал(а) ' + r.name + ' рекомендацию.');
            }
            p.actions++;
        } else if (action === 'bestFriend') {
            if (r.status !== 'Друг') return;
            if (r.closeness <= 80) { refusalModal('⭐ Лучшие друзья', '<b>' + escapeHTML(r.name) + '</b> не готов(а) к такому шагу:<br><br>«Близость пока слишком мала (' + r.closeness + '%, нужно больше 80%) — для меня ты пока просто ' + (r.gender === 'М' ? 'друг' : 'подруга') + '».'); return; }
            // Дружба тоже может не выдержать «особого статуса» — возможен отказ.
            var bfReasons = [{ w: 2, text: '«Я ценю нашу дружбу, но не хочу её менять».' }];
            if ((r.happiness == null ? 70 : r.happiness) < 50) bfReasons.push({ w: 2, text: '«Сейчас не лучшее время для таких разговоров».' });
            bfReasons.push({ w: 1, text: '«Боюсь, что это испортит то, что у нас есть».' });
            if (refusalRoll(r, bfReasons, 0.2)) return;
            r.status = 'Лучший друг';
            r.closeness = clamp(r.closeness + 5);
            change('happy', 8);
            p.actions++;
            log('⭐ ' + r.name + ' — теперь ' + (r.gender === 'М' ? 'твой лучший друг' : 'твоя лучшая подруга') + '!');
        }
    }
    render();
    showTab();
}

function checkDeath() {
    if (p.health <= 0 || p.age >= 90) {
        p.dead = true;
        render();
        showFinal();
    }
}

// === Режим династии: продолжение игры за ребёнка после смерти героя ===

// Живые дети героя, за которых можно продолжить династию.
function dynastyChildren() {
    return (p.relationships || []).filter(function (x) { return x.status === 'Ребёнок' && !x.dead; });
}

// Оценка наследства героя: деньги + стоимость машины и квартиры.
function dynastyEstate() {
    var estate = Math.max(0, Math.round(p.money));
    if (p.car) estate += localCost((p.car && p.car.price) || 0);
    if (p.home === 'Собственная квартира') estate += houseCost();
    return estate;
}

// Уровень образования героя из «школьной» строки образования ребёнка.
function heroEduLabel(edu, age) {
    if (age < 18) return age < 7 ? 'Дошкольник' : 'Школьник';
    var e = edu || '';
    if (e.indexOf('Учёная') !== -1) return 'Учёная степень';
    if (e.indexOf('Высшее') !== -1) return 'Высшее образование';
    if (e.indexOf('специальное') !== -1) return 'Среднее специальное';
    return 'Среднее образование';
}

// Уровень образования героя (шкала eduLevels) из данных карточки ребёнка.
function eduLevelForChild(c) {
    if (c.age < 18) return 'Нет образования';
    var e = c.education || '';
    if (e.indexOf('Учёная') !== -1) return 'Учёная степень';
    if (e.indexOf('Высшее') !== -1) return 'Высшее образование';
    if (e.indexOf('специальное') !== -1) return 'Среднее специальное';
    return 'Среднее образование';
}

// Продолжить игру за выбранного ребёнка: он становится новым героем,
// а всё семейное древо, история и родня переходят к нему.
function continueAsChild(child) {
    var old = p;
    var people = old.relationships || [];
    var kids = dynastyChildren();
    var share = kids.length ? Math.floor(dynastyEstate() / kids.length) : 0;
    var newRels = [];
    people.forEach(function (x) {
        if (x === child) return;
        if (x.status === 'Ребёнок') {
            // Остальные дети героя становятся братьями и сёстрами нового героя.
            x.status = x.gender === 'М' ? 'Брат' : 'Сестра';
            x.sibling = true;
            x.siblingRank = (x.age || 0) > (child.age || 0) ? 'Старший' : 'Младший';
            newRels.push(x);
        } else if (x.status === 'Супруг' || x.status === 'Партнёр') {
            // Второй родитель нового героя — супруг(а) погибшего.
            if (!x.dead) { x.status = 'Родитель'; newRels.push(x); }
        } else if (x.status === 'Родитель' || x.status === 'Отчим' || x.status === 'Мачеха') {
            // Родители героя становятся бабушками и дедушками.
            x.status = x.gender === 'М' ? 'Дедушка' : 'Бабушка';
            newRels.push(x);
        } else if (x.sibling) {
            // Братья и сёстры героя становятся дядями и тётями.
            x.sibling = false;
            x.status = x.gender === 'М' ? 'Дядя' : 'Тётя';
            newRels.push(x);
        } else if (ELDER_STATUSES.indexOf(x.status) !== -1 || KIN_STATUSES.indexOf(x.status) !== -1) {
            // Дальняя родня и семьи братьев и сестёр сохраняются.
            newRels.push(x);
        }
        // Друзья, бывшие партнёры и прочие неблизкие люди погибшего героя не переходят.
    });
    var adult = child.age >= 18;
    p = {
        name: child.name,
        age: child.age,
        money: share,
        health: clamp(55 + Math.floor(Math.random() * 30)),
        happy: child.happiness != null ? child.happiness : 75,
        int: child.int != null ? child.int : 50 + Math.floor(Math.random() * 20),
        energy: 100,
        job: null,
        salary: 0,
        home: child.age < 18 ? 'С родителями' : 'Съёмная квартира',
        rent: child.age < 18 ? 0 : rentCost(),
        education: heroEduLabel(child.education, child.age),
        eduLevel: eduLevelForChild(child),
        eduProfile: child.eduProfile || null,
        study: null,
        schoolType: child.schoolType || 'none',
        jobStage: 0,
        jobYears: 0,
        promoFailYear: -99,
        experience: 0,
        earned: 0,
        spent: 0,
        actions: 0,
        dead: false,
        feed: old.feed.slice(),
        relationships: newRels,
        lastParentMoneyYear: -1,
        lastSiblingBirthYear: -99,
        visaRefusalAge: {},
        license: false,
        car: null,
        credits: [],
        creditScore: 60,
        creditBlocked: false,
        negYears: 0,
        pills: 0,
        spiral: false,
        vices: { alcohol: 0, drugs: 0 },
        birthYear: -99,
        parentsTogether: true,
        parentUnion: 'married',
        lastParentEventYear: -99,
        lastVacationYear: -99,
        lastTripYear: -99,
        hobbies: {},
        scheduled: old.scheduled ? old.scheduled.slice() : [],
        diseases: [],
        economyMod: 1,
        economyState: null,
        economyYears: 0,
        countryCode: old.countryCode,
        city: old.city,
        appearance: child.appearance,
        familyWealth: old.familyWealth || 'Средний',
        parentCareerBonus: 0,
        dynastyRoot: old.dynastyRoot || old.name
    };
    $('overlay').classList.add('hidden');
    log('👑 Династия продолжается! Теперь ты — ' + p.name + ', ' + p.age + ' лет. Ты наследник(ца) ' + old.name + ' и получаешь ' + fmt(share) + '. Семейное древо и история рода сохранены.');
    render();
    showTab();
    event('👑 Новая глава династии',
        'Ты продолжаешь жизнь как <b>' + escapeHTML(p.name) + '</b> — ' + p.age + ' лет, наследник(ца) ' + escapeHTML(old.name) + '.<br><br>Унаследовано: <b class="money">' + fmt(share) + '</b>.' +
        (p.age >= 18 ? '<br>Твои родители: ' + escapeHTML((newRels.filter(function (x) { return x.status === 'Родитель'; }).map(function (x) { return x.name; }).join(' и ')) || 'родители') + '.' : '') +
        '<br><br>Всё семейное древо и история семьи переходят к тебе — играй дальше!',
        [{ label: 'Поехали!', run: function () { }, result: '' }]);
}

function showFinal() {
    var kids = dynastyChildren();
    var estate = dynastyEstate();
    var share = kids.length ? Math.floor(estate / kids.length) : 0;
    var dynastyBlock = '';
    if (kids.length) {
        dynastyBlock = '<div class="section-title" style="margin-top:4px">👑 Продолжить династию</div>' +
            '<p class="small muted" style="margin-bottom:10px">Выбери наследника — игра продолжится от его лица с сохранением семейного древа и истории. Наследство каждого: ~<b class="money">' + fmt(share) + '</b>.</p>' +
            kids.map(function (c) {
                var prof = c.age >= 18 ? (c.profession || 'Без работы') : (c.age < 7 ? 'Дошкольник' : 'Школьник');
                return '<button class="btn dynasty-btn" data-dynasty="' + c.name + '">' +
                    avatarHTML(c.appearance, true, c.happiness || 80, c.age, c.name) +
                    '<span class="dynasty-info"><b>' + escapeHTML(c.name) + '</b><br>' +
                    '<span class="small muted">🎂 ' + c.age + ' лет · ' + escapeHTML(prof) + ' · 💰 ~' + fmt(share) + '</span></span>' +
                    '<span class="dynasty-crown">👑</span></button>';
            }).join('');
    }
    $('modal').innerHTML = '<div style="font-size:48px;text-align:center;margin-bottom:10px">🕊️</div><div style="font-size:24px;font-weight:900;text-align:center;margin-bottom:8px">История завершена</div><div class="small muted" style="text-align:center;margin-bottom:18px">' + p.name + ' прожил(а) ' + p.age + ' лет' + (p.dynastyRoot ? ' · основатель династии: ' + escapeHTML(p.dynastyRoot) : '') + '.</div><div class="grid two" style="margin-bottom:18px"><div class="action"><span class="small muted">Заработано</span><b class="money">' + fmt(p.earned) + '</b></div><div class="action"><span class="small muted">Состояние</span><b>' + fmt(p.money) + '</b></div><div class="action"><span class="small muted">Образование</span><b>' + p.education + '</b></div><div class="action"><span class="small muted">Профессия</span><b>' + (p.job || 'Не работал') + '</b></div><div class="action"><span class="small muted">Счастье</span><b>' + p.happy + '%</b></div><div class="action"><span class="small muted">Действий</span><b>' + p.actions + '</b></div></div>' + dynastyBlock + '<p class="small muted" style="text-align:center;margin-top:16px;margin-bottom:16px">Каждая жизнь уникальна. Попробуй другой путь и посмотри, как изменится твоя история.</p><button class="btn primary" style="width:100%" id="again">🌱 Начать новую жизнь</button>';
    $('overlay').classList.remove('hidden');
    $('modal').querySelectorAll('[data-dynasty]').forEach(function (b) {
        b.onclick = function () {
            var child = dynastyChildren().filter(function (c) { return c.name === b.dataset.dynasty; })[0];
            if (child) continueAsChild(child);
        };
    });
    $('again').onclick = function () {
        $('overlay').classList.add('hidden');
        birthSelect();
    };
}

function countryOptionsHTML(selectedCode) {
    return countries.map(function (c, i) {
        return '<option value="' + i + '"' + (c.code === selectedCode ? ' selected' : '') + '>' + c.flag + ' ' + c.name + '</option>';
    }).join('');
}

// Выбор страны и города рождения при старте новой жизни (+ кнопка «Случайная страна»).
function birthSelect() {
    $('modal').innerHTML = '<div style="font-size:22px;font-weight:900">🌍 Новая жизнь</div>' +
        '<p class="small muted" style="margin:8px 0 14px">Выбери страну и город, где родится твой герой, или доверься судьбе. От места рождения зависят имя, фамилия, внешность и уровень жизни.</p>' +
        '<label class="small muted">Страна рождения</label>' +
        '<select id="birthCountry" class="btn" style="width:100%;margin:5px 0 11px">' + countryOptionsHTML(countries[0].code) + '</select>' +
        '<label class="small muted">Город рождения</label>' +
        '<select id="birthCity" class="btn" style="width:100%;margin:5px 0 14px"></select>' +
        '<button class="btn primary" id="birthStart" style="width:100%">🌱 Родиться здесь</button>' +
        '<button class="btn" id="birthRandom" style="width:100%;margin-top:8px">🎲 Случайная страна</button>';
    $('overlay').classList.remove('hidden');
    var fillCities = function () {
        var c = countries[+$('birthCountry').value];
        $('birthCity').innerHTML = c.cities.map(function (city) {
            return '<option value="' + city + '">' + city + '</option>';
        }).join('');
    };
    $('birthCountry').onchange = fillCities;
    fillCities();
    $('birthStart').onclick = function () {
        var c = countries[+$('birthCountry').value];
        var city = $('birthCity').value;
        $('overlay').classList.add('hidden');
        pending = null;
        fresh(c.code, city);
    };
    $('birthRandom').onclick = function () {
        var c = rnd(countries);
        $('overlay').classList.add('hidden');
        pending = null;
        fresh(c.code, rnd(c.cities));
    };
}

// Тип визового режима при переезде из одной страны в другую.
function visaRule(fromCode, toCode) {
    // Беларусь и Россия — союзное государство, безвизовый режим.
    if ((fromCode === 'BY' && toCode === 'RU') || (fromCode === 'RU' && toCode === 'BY')) return 'free';
    // Внутри Шенгена (Польша, Германия, Италия) виза не нужна.
    if (schengenCountries.indexOf(fromCode) !== -1 && schengenCountries.indexOf(toCode) !== -1) return 'free';
    // США, Великобритания, Япония — сложные визы.
    if (hardVisaCountries.indexOf(toCode) !== -1) return 'hard';
    // В остальные страны — рабочая или учебная виза / ВНЖ.
    return 'work';
}

// Стоимость переезда между странами (ищется в обе стороны).
function moveCostBase(fromCode, toCode) {
    var a = migrationCosts[fromCode + '>' + toCode];
    if (a != null) return a;
    var b = migrationCosts[toCode + '>' + fromCode];
    if (b != null) return b;
    return 4000;
}

// Отображаемое образование по последнему полученному диплому.
function diplomaLabel() {
    var r = eduLevelRank(p.eduLevel);
    if (r >= 4) return 'Учёная степень';
    if (r >= 3) return 'Высшее образование';
    if (r >= 2) return 'Среднее специальное образование';
    if (r >= 1) return 'Среднее образование';
    return 'Нет образования';
}

// Предупреждение о потере работы и очной учёбы при переезде (дипломы сохраняются).
function moveLossWarningHTML() {
    var lost = [];
    if (p.job) lost.push('работу «' + p.job + '»');
    if (p.study) lost.push('очную учёбу (' + p.study.facultyName + ')');
    if (!lost.length) return '';
    return '<div class="action" style="border-color:#a54c61;margin-bottom:9px"><b>⚠️ Перед переездом учти</b><div class="small muted">В другом городе или стране нельзя работать и учиться очно, поэтому ты потеряешь ' + lost.join(' и ') + '. Уже полученные дипломы сохранятся.</div></div>';
}

// Сброс текущей работы и очной учёбы при переезде. Дипломы (p.eduLevel) остаются.
function resetJobAndStudy() {
    var lost = [];
    if (p.job) { lost.push('работу «' + p.job + '»'); p.job = null; p.salary = 0; }
    if (p.study) { lost.push('очную учёбу (' + p.study.facultyName + ')'); p.study = null; p.education = diplomaLabel(); }
    if (lost.length) log('📉 Из-за переезда ты потерял(а) ' + lost.join(' и ') + '. Полученные дипломы сохранились.');
    return lost.length > 0;
}

// Окно переезда: выбор нового города внутри страны или эмиграция в другую страну.
function openMoveSelect() {
    if (p.age < 18) { notify('Переезд станет доступен с 18 лет.'); return; }
    var from = currentCountry();
    $('modal').innerHTML = '<div style="font-size:22px;font-weight:900">✈️ Переезд</div>' +
        '<p class="small muted" style="margin:8px 0 12px">Текущее место: <b>' + from.flag + ' ' + p.city + ', ' + from.name + '</b><br>Баланс: <b class="money">' + fmt(p.money) + '</b> <span class="small muted">(' + fmtUSD(p.money) + ')</span> · Ум: <b>' + p.int + '%</b> · Образование: <b>' + escapeHTML(p.education) + '</b></p>' +
        '<label class="small muted">Страна</label>' +
        '<select id="moveCountry" class="btn" style="width:100%;margin:5px 0 11px">' + countryOptionsHTML(p.countryCode) + '</select>' +
        '<label class="small muted">Город</label>' +
        '<select id="moveCity" class="btn" style="width:100%;margin:5px 0 11px"></select>' +
        '<div id="moveVisaBox" class="hidden"><label class="small muted">Тип визы</label>' +
        '<select id="moveVisaType" class="btn" style="width:100%;margin:5px 0 11px"><option value="work">💼 Рабочая виза / ВНЖ</option><option value="study">🎓 Учебная виза</option></select></div>' +
        '<div class="small muted" id="moveHint" style="margin-bottom:9px"></div>' +
        moveLossWarningHTML() +
        '<div class="flex gap" style="margin-top:6px"><button class="btn" id="cancelMove" style="flex:1">Отмена</button><button class="btn primary" id="doMove" style="flex:1">Переехать</button></div>';
    $('overlay').classList.remove('hidden');
    var fillCities = function () {
        var c = countries[+$('moveCountry').value];
        var keep = (c.code === p.countryCode) ? p.city : c.cities[0];
        $('moveCity').innerHTML = c.cities.map(function (city) {
            return '<option value="' + city + '"' + (city === keep ? ' selected' : '') + '>' + city + '</option>';
        }).join('');
    };
    var updateHint = function () {
        var c = countries[+$('moveCountry').value];
        var visaBox = $('moveVisaBox');
        if (c.code === p.countryCode) {
            visaBox.classList.add('hidden');
            $('moveHint').innerHTML = '🚚 Переезд внутри страны стоит ' + fmt(localCost(600)) + ' <span class="muted">(' + fmtUSD(localCost(600)) + ')</span> и всегда проходит без отказов.';
            return;
        }
        var rule = visaRule(p.countryCode, c.code);
        var cost = localCost(moveCostBase(p.countryCode, c.code));
        var dest = c.flag + ' ' + (c.acc || c.name); // винительный падеж: «Переезд в Германию»
        if (rule === 'free') {
            visaBox.classList.add('hidden');
            $('moveHint').innerHTML = '🌍 <b>Безвизовый въезд · Переезд ' + dest + '</b><br>Нужно на билеты и первое время от <b>' + fmt(cost) + '</b> <span class="muted">(' + fmtUSD(cost) + ')</span>.<br>Баланс автоматически пересчитают в ' + c.currency.code + ' (' + c.currency.symbol + ').';
        } else if (rule === 'work') {
            visaBox.classList.remove('hidden');
            if ($('moveVisaType').value === 'study') {
                var budget = p.int >= 70;
                var tuition = budget ? 0 : localCost(6000);
                $('moveHint').innerHTML = '🌍 <b>Учебная виза · Переезд ' + dest + '</b><br>Ты поступаешь в местный вуз: нужны билеты и деньги на обучение — от <b>' + fmt(cost + tuition) + '</b> <span class="muted">(' + fmtUSD(cost + tuition) + ')</span>' + (budget ? ' (по твоему «Уму» обучение бесплатное)' : '') + '.<br>Баланс пересчитают в ' + c.currency.code + '.';
            } else {
                $('moveHint').innerHTML = '🌍 <b>Рабочая виза / ВНЖ · Переезд ' + dest + '</b><br>Нужны билеты от <b>' + fmt(cost) + '</b> <span class="muted">(' + fmtUSD(cost) + ')</span>, диплом колледжа/вуза и «Ум» от <b>60%</b>.<br>Баланс пересчитают в ' + c.currency.code + '.';
            }
        } else {
            visaBox.classList.add('hidden');
            var fee = localCost(2500);
            $('moveHint').innerHTML = '🌍 <b>Сложная виза · Переезд ' + dest + '</b><br>Билеты от <b>' + fmt(cost) + '</b> <span class="muted">(' + fmtUSD(cost) + ')</span> и консульский сбор <b>' + fmt(fee) + '</b> <span class="muted">(' + fmtUSD(fee) + ')</span> (не возвращается при отказе).<br>Строгая проверка ума и образования, есть шанс отказа. Повторная подача — через год.';
        }
    };
    $('moveCountry').onchange = function () { fillCities(); updateHint(); };
    $('moveVisaType').onchange = updateHint;
    fillCities();
    updateHint();
    $('cancelMove').onclick = function () { $('overlay').classList.add('hidden'); };
    $('doMove').onclick = function () {
        var c = countries[+$('moveCountry').value];
        var city = $('moveCity').value;
        var visaType = $('moveVisaType').value;
        $('overlay').classList.add('hidden');
        tryMove(c.code, city, visaType);
    };
}

function tryMove(targetCode, city, visaType) {
    var target = getCountry(targetCode) || currentCountry();
    var from = currentCountry();

    // Переезд внутри страны — недорого и без отказов.
    if (target.code === from.code) {
        if (city === p.city) { notify('Ты уже живёшь в этом городе.'); return; }
        var innerCost = localCost(600);
        if (p.money < innerCost) { notify('Не хватает денег на переезд. Нужно ' + fmt(innerCost) + '.'); return; }
        spend(innerCost);
        anchorRelativesToHome();
        p.city = city;
        p.actions++;
        log('✈️ Ты переехал(а) в город ' + city + ' ' + from.where + '. Стоимость переезда: ' + fmt(innerCost) + '.');
        resetJobAndStudy();
        notify('🚚 Переезд завершён! Теперь ты живёшь в ' + city + '.');
        afterMove();
        return;
    }

    var rule = visaRule(from.code, target.code);
    var moveCost = localCost(moveCostBase(from.code, target.code));

    // Безвизовый въезд (например, внутри ЕС или между Беларусью и Россией).
    if (rule === 'free') {
        if (p.money < moveCost) { notify('Чтобы переехать (' + target.flag + ' ' + target.name + '), нужно минимум ' + fmt(moveCost) + ' на билеты и первое время.'); return; }
        spend(moveCost);
        doEmigrate(from, target, city, 'безвизовый въезд');
        return;
    }

    // Рабочая или учебная виза / ВНЖ.
    if (rule === 'work') {
        if (visaType === 'study') {
            if (eduLevelRank(p.eduLevel) < 1) { notify('Для поступления в зарубежный вуз нужно хотя бы среднее образование.'); return; }
            var budget = p.int >= 70;
            var tuition = budget ? 0 : localCost(6000);
            if (p.money < moveCost + tuition) { notify('Для учебной визы (' + target.flag + ' ' + target.name + ') нужны билеты и деньги на обучение: минимум ' + fmt(moveCost + tuition) + '.'); return; }
            spend(moveCost + tuition);
            doEmigrate(from, target, city, 'учебная виза', 'study', budget);
        } else {
            if (eduLevelRank(p.eduLevel) < 2) { notify('Для рабочей визы (' + target.flag + ' ' + target.name + ') нужен диплом колледжа или вуза.'); return; }
            if (p.int < 60) { notify('Для рабочей визы (' + target.flag + ' ' + target.name + ') нужен «Ум» не ниже 60%.'); return; }
            if (p.money < moveCost) { notify('Чтобы переехать (' + target.flag + ' ' + target.name + '), нужно минимум ' + fmt(moveCost) + '.'); return; }
            spend(moveCost);
            doEmigrate(from, target, city, 'рабочая виза / ВНЖ');
        }
        return;
    }

    // Сложная виза: высокая стоимость, строгая проверка и шанс отказа.
    var cooldown = p.visaRefusalAge[target.code];
    if (cooldown != null && (p.age - cooldown) < 1) {
        notify('После отказа в визе (' + target.flag + ' ' + target.name + ') повторно подать документы можно только через год (с ' + (cooldown + 1) + ' лет).');
        return;
    }
    var consularFee = localCost(2500);
    if (p.money < moveCost + consularFee) { notify('Для визы (' + target.flag + ' ' + target.name + ') нужно минимум ' + fmt(moveCost + consularFee) + ' (билеты и консульский сбор ' + fmt(consularFee) + ').'); return; }
    // Строгая проверка: чем выше «Ум» и образование, тем выше шанс одобрения.
    var intNeed = 70;
    var eduOK = eduLevelRank(p.eduLevel) >= 2;
    var chance;
    if (p.int >= intNeed && eduOK) {
        chance = Math.min(0.85, 0.5 + (p.int - intNeed) / 100 + (eduLevelRank(p.eduLevel) >= 3 ? 0.15 : 0));
    } else {
        chance = Math.max(0.05, p.int / 400);
    }
    spend(consularFee);
    if (Math.random() >= chance) {
        p.visaRefusalAge[target.code] = p.age;
        change('happy', -6);
        log('🛂 Отказ в визе ' + target.flag + ' ' + target.name + '. Консульский сбор ' + fmt(consularFee) + ' не возвращён. Повторная подача — через год.');
        notify('🛂 К сожалению, в визе отказано. Консульский сбор ' + fmt(consularFee) + ' не возвращается. Повторно подать документы можно через год.');
        render();
        showTab();
        return;
    }
    spend(moveCost);
    doEmigrate(from, target, city, 'сложная виза (одобрена)');
}

// Эмиграция: конвертация баланса, сброс работы/учёбы и запись в ленте.
function doEmigrate(from, target, city, visaLabel, studyCourse, studyBudget) {
    var converted = convertMoney(p.money, from, target);
    anchorRelativesToHome();
    p.countryCode = target.code;
    p.city = city;
    p.money = converted;
    p.actions++;
    log('🌍 Ты эмигрировал(а) и теперь живёшь ' + target.where + ' (г. ' + city + ') по режиму: ' + visaLabel + '. Баланс пересчитан в ' + target.currency.code + ': ' + fmt(converted) + ' (' + fmtUSD(converted) + ').');
    resetJobAndStudy();
    if (studyCourse === 'study') {
        // Учебная виза: поступление в местный вуз.
        var fac = rnd(faculties);
        var uniYears = randomInt(4, 5);
        p.study = { kind: 'uni', profile: fac.code, yearsLeft: uniYears, total: uniYears, facultyName: fac.name, budget: !!studyBudget };
        p.education = 'Студент университета';
        log('🎓 Ты поступил(а) в университет ' + target.where + ' на факультет «' + fac.name + '» по учебной визе.');
    }
    notify('🌍 Добро пожаловать! Теперь ты живёшь ' + target.where + ' (г. ' + city + '). Деньги пересчитаны в ' + target.currency.code + ' (' + target.currency.symbol + '). Зарплаты и цены здесь теперь другие.');
    afterMove();
}

// После переезда зарплата и аренда пересчитываются под экономику новой страны.
function afterMove() {
    syncSalary();
    if (p.home === 'Съёмная квартира') p.rent = rentCost();
    render();
    showTab();
}

// === Жизнь extended-семьи: браки и дети братьев и сестёр, родня нового героя ===

// Родовая фамилия семьи, к которой принадлежит персонаж (по его имени).
function surnameBaseFor(name, country) {
    return (country.surnames || []).find(function (b) {
        return name.indexOf(surnameForInCountry(b, 'М', country)) !== -1 || name.indexOf(surnameForInCountry(b, 'Ж', country)) !== -1;
    }) || rnd(country.surnames);
}

// Персонаж «взрослой» родни (супруг(а) брата/сестры, племянник/племянница):
// общая фамилия, внешность с чертами семьи, возраст и профессия по возрасту.
function makeKinPerson(familyName, gender, age, status, opts) {
    opts = opts || {};
    var c = currentCountry();
    var profile = careerProfile(age);
    var base = surnameBaseFor(familyName, c);
    return {
        name: firstNameFor(gender, c) + ' ' + surnameForInCountry(base, gender, c),
        status: status,
        gender: gender,
        age: age,
        education: profile.education,
        profession: profile.profession,
        appearance: makeAppearance(gender, { hairColor: opts.hairColor, eyeColor: opts.eyeColor }, c),
        closeness: opts.closeness != null ? opts.closeness : 55 + Math.floor(Math.random() * 21),
        happiness: opts.happiness != null ? opts.happiness : 70,
        wealth: opts.wealth || rnd(wealthLevels)
    };
}

// Ежегодный тик личной жизни братьев и сестёр героя: поиск партнёра,
// брак, развод и рождение племянников/племянниц. Супруг(а) сиблинга хранится
// в общем списке отношений со статусом «Невестка»/«Зять» и связью kinOf → имя сиблинга
// (строковая связь — устойчива к сохранению/загрузке, в отличие от ссылок на объекты).
function siblingsLifeTick() {
    var people = p.relationships || [];
    people.forEach(function (sib) {
        if (!sib.sibling || sib.dead || sib.age < 18 || sib.age > 62) return;
        var wifeStatus = sib.gender === 'М' ? 'Невестка' : 'Зять';
        var exWifeStatus = sib.gender === 'М' ? 'Бывшая невестка' : 'Бывший зять';
        var sp = people.filter(function (x) { return x.kinOf === sib.name && x.status === wifeStatus && !x.dead; })[0] || null;
        // Развод: при очень низкой близости или редкой случайности брак распадается.
        if (sp && ((sp.closeness || 60) < 22 || Math.random() < 0.03)) {
            sp.status = exWifeStatus;
            sp.closeness = clamp((sp.closeness || 60) - 20);
            sp.happiness = clamp((sp.happiness || 70) - 15);
            sib.partnerCd = p.age + 3;
            log('💔 ' + sib.name + ' и ' + sp.name + ' развелись — для ' + siblingRoleShort(sib) + ' ' + sib.name + ' это тяжёлый период.');
            sp = null;
        }
        // Новая семья: если партнёра нет и кулдаун прошёл — появляется супруг(а).
        if (!sp && !sib.partnerCd && Math.random() < 0.16) {
            var g = sib.gender === 'М' ? 'Ж' : 'М';
            var cage = Math.max(18, sib.age + Math.floor(Math.random() * 9) - 4);
            var sp2 = makeKinPerson(sib.name, g, cage, wifeStatus, {
                hairColor: sib.appearance ? sib.appearance.hairColor : null,
                eyeColor: sib.appearance ? sib.appearance.eyeColor : null
            });
            sp2.kinOf = sib.name;
            people.push(sp2);
            log('💍 Твой ' + siblingRoleShort(sib) + ' ' + sib.name + (sib.gender === 'М' ? ' женился на ' : ' вышла замуж за ') + sp2.name + ' — у ' + sib.name + ' появилась своя семья.');
            sp = sp2;
        }
        // Рождение племянника / племянницы (не чаще одного ребёнка в год на сиблинга).
        if (sp && !sp.dead && sib.age <= 50 && sp.age <= 50 && sib.lastBirthAge !== p.age && Math.random() < 0.14) {
            var kg = Math.random() < 0.5 ? 'М' : 'Ж';
            var kstat = kg === 'М' ? 'Племянник' : 'Племянница';
            var kid = makeKinPerson(sib.name, kg, 0, kstat, {
                hairColor: sib.appearance ? sib.appearance.hairColor : null,
                eyeColor: sib.appearance ? sib.appearance.eyeColor : null,
                closeness: 80,
                happiness: 85
            });
            kid.bornTo = sib.name;
            people.push(kid);
            sib.lastBirthAge = p.age;
            log('👶 У ' + sib.name + ' родился(ась) ' + (kg === 'М' ? 'ребёнок' : 'ребёнок') + ' — ' + kid.name + ', твой ' + (kg === 'М' ? 'племянник' : 'племянница') + '!');
        }
    });
}

// Ежегодный тик детей героя: «плохая компания» у подростков и пометка совершеннолетия.
function heroChildrenTick() {
    (p.relationships || []).forEach(function (c) {
        if (c.status !== 'Ребёнок' || c.dead) return;
        if (c.age >= 10 && c.age <= 17 && !c.badCompany && Math.random() < 0.12) {
            c.badCompany = true;
            if (Math.random() < 0.5) log('⚠️ ' + c.name + ' попал(а) в дурную компанию — за ребёнком стоит присмотреть.');
        }
        if (c.badCompany && Math.random() < 0.2) {
            c.badCompany = false;
            c.happiness = clamp((c.happiness || 70) + 8);
            log('✅ ' + c.name + ' отошёл(ла) от плохой компании и взял(а) себя в руки.');
        }
        if (c.age === 18) log('🎓 ' + c.name + ' стал(а) совершеннолетним — ' + personLifeStage(c) + '.');
    });
}

function next() {
    if (p.dead || pending) return;
    if (p.age >= 90) { checkDeath(); return; }
    p.age++;
    p.actions++;
    // Отсчёт длительности экономического бума/кризиса: по истечении — возврат к норме.
    if (p.economyState) {
        p.economyYears--;
        if (p.economyYears <= 0) {
            p.economyState = null;
            p.economyMod = 1;
            if (p.job) syncSalary();
            log('📊 Экономика ' + currentCountry().where + ' вернулась в обычное русло.');
        }
    }
    (p.relationships || []).forEach(function (person) {
        if (typeof person.age === 'number') person.age++;
    });
    // Старение и смертность родственников и близких (для отметки в семейном древе).
    // Умершие в этом году собираются в deaths — для них в начале года показываются
    // события похорон с конкретной причиной смерти.
    var deaths = [];
    (p.relationships || []).forEach(function (person) {
        if (person.dead) return;
        var risk = 0;
        if (person.age >= 90) risk = 0.5;
        else if (person.age >= 80) risk = 0.25;
        else if (person.age >= 70) risk = 0.12;
        else if (person.age >= 60) risk = 0.05;
        if (risk && Math.random() < risk) {
            person.dead = true;
            person.deadAge = person.age;
            person.deathCause = deathCause(person);
            person.lastWish = rollLastWish(person);
            deaths.push(person);
            log('🕯️ Ушёл(ла) из жизни ' + person.name + ' в возрасте ' + person.age + ' лет. Причина: ' + person.deathCause + '.');
            change('happy', (person.status === 'Супруг' || person.status === 'Партнёр' || person.status === 'Родитель') ? -12 : -4);
        }
    });
    // События похорон ставятся в очередь первыми — до всех событий года.
    deaths.forEach(function (person) { funeralEvent(person, person.deathCause); });
    // Рождение младшего брата или сестры, пока родители молоды (с небольшим шансом раз в несколько лет).
    var mother = p.relationships.filter(function (x) { return x.status === 'Родитель' && x.gender === 'Ж' && !x.dead; })[0];
    var sibTotal = p.relationships.filter(function (x) { return x.sibling; }).length;
    if (mother && mother.age <= 44 && sibTotal < 5 && (p.age - (p.lastSiblingBirthYear == null ? -99 : p.lastSiblingBirthYear)) >= 3 && Math.random() < 0.16) {
        p.lastSiblingBirthYear = p.age;
        var nbGender = Math.random() < 0.5 ? 'М' : 'Ж';
        var nbCountry = currentCountry();
        var nbBase = nbCountry.surnames.find(function (base) {
            return mother.name.indexOf(surnameForInCountry(base, 'М', nbCountry)) !== -1 || mother.name.indexOf(surnameForInCountry(base, 'Ж', nbCountry)) !== -1;
        }) || rnd(nbCountry.surnames);
        var nb = makeRelativePerson(nbCountry, nbBase, nbGender, 0, nbGender === 'М' ? 'Брат' : 'Сестра', 70);
        nb.sibling = true;
        nb.siblingRank = 'Младший';
        p.relationships.push(nb);
        change('happy', 6);
        log('👶 У тебя родился ' + (nbGender === 'М' ? 'младший брат' : 'младшая сестра') + ' — ' + nb.name + '!');
    }
    // Личная жизнь братьев и сестёр: женитьбы, разводы и рождение племянников.
    siblingsLifeTick();
    // Дети героя: дурная компания у подростков, пометка совершеннолетия.
    heroChildrenTick();
    // Прогресс обучения: каждый год приближает диплом; по окончании — выдаём документ.
    if (p.study) {
        p.study.yearsLeft--;
        change('int', 2);
        change('energy', -3);
        if (p.study.yearsLeft <= 0) {
            var done = p.study;
            if (done.kind === 'college') {
                p.eduLevel = 'Среднее специальное';
                p.education = 'Среднее специальное образование';
                log('🏫 Ты окончил(а) колледж (техникум) и получил(а) среднее специальное образование.');
            } else if (done.kind === 'uni') {
                p.eduLevel = 'Высшее образование';
                p.eduProfile = done.profile;
                p.education = 'Высшее образование';
                log('🎓 Ты получил(а) диплом университета по направлению «' + (profileNames[done.profile] || '') + '».');
            } else if (done.kind === 'phd') {
                p.eduLevel = 'Учёная степень';
                p.education = 'Учёная степень';
                log('🔬 Ты защитил(а) диссертацию и получил(а) учёную степень!');
            }
            p.study = null;
        }
    }
    // Школа заканчивается в 18 лет автоматически — открывается выбор дальнейшего пути.
    if (p.age === 18 && eduLevelRank(p.eduLevel) < 1) {
        p.eduLevel = 'Среднее образование';
        p.education = 'Среднее образование';
        log('🎒 Ты окончил(а) школу и получил(а) среднее образование. Пора выбрать: работать или учиться дальше.');
    }
    change('energy', -8);
    change('happy', -2);
    if (p.age >= 50) change('health', -2);
    if (p.age >= 70) change('health', -4);
    if (p.age >= 80) change('health', -5);
    if (p.age >= 18) {
        if (p.salary) {
            p.money += p.salary;
            p.earned += p.salary;
            change('happy', 1);
            p.experience++;
        }
        // Карьерный рост: стаж капает каждый год; при достаточном стаже и уме
        // возможно автоматическое повышение и премия в конце года.
        if (p.job) {
            p.jobYears++;
            var jNow = jobs.find(function (x) { return x.name === p.job; });
            var nextReq = careerStageReq[p.jobStage + 1];
            var nextInt = jNow ? jNow.need + (p.jobStage + 1) * 10 : 999;
            if (jNow && p.jobStage < careerStages.length - 1 && p.jobYears >= nextReq && p.int >= nextInt && Math.random() < 0.3) {
                p.jobStage++;
                syncSalary();
                var promoBonus = Math.round(p.salary * 0.4);
                p.money += promoBonus;
                p.earned += promoBonus;
                change('happy', 6);
                log('📈 Руководство отметило твою работу: повышение до «' + jobStageLabel() + '», зарплата ' + fmt(p.salary) + '/год, премия ' + fmt(promoBonus) + '.');
            } else if (p.salary && Math.random() < 0.15) {
                var yearBonus = Math.round(p.salary * 0.15);
                p.money += yearBonus;
                p.earned += yearBonus;
                log('💰 Премия к годовому доходу: ' + fmt(yearBonus) + '.');
            }
        }
        if (p.rent && p.home === 'Съёмная квартира') {
            p.money -= p.rent;
            p.spent += p.rent;
        }
        // Ежегодные расходы на автомобиль: бензин и обслуживание.
        if (p.car) {
            var upkeep = carUpkeep();
            p.money -= upkeep;
            p.spent += upkeep;
        }
        // Ежегодные платежи по кредитам и ипотеке: списываем, гасим тело долга и проценты.
        if (p.credits && p.credits.length) {
            p.credits.slice().forEach(function (c) {
                var interest = c.remaining * c.rate;
                var pay = Math.min(c.payment, c.remaining + interest);
                p.money -= pay;
                p.spent += pay;
                var principalPaid = Math.max(0, pay - interest);
                c.remaining = Math.max(0, c.remaining - principalPaid);
                c.yearsLeft--;
                if (c.remaining <= 0 || c.yearsLeft <= 0) {
                    var idx = p.credits.indexOf(c);
                    if (idx !== -1) p.credits.splice(idx, 1);
                    p.creditScore = Math.min(100, p.creditScore + 8);
                    change('happy', 12);
                    log('✅ Кредит «' + c.title + '» полностью выплачен! Кредитный рейтинг улучшился.');
                }
            });
        }
        // Ежегодные налоги: подоходный с зарплаты и налог на имущество (квартира, машина).
        var incomeTax = p.salary ? Math.round(p.salary * incomeTaxRate) : 0;
        var propertyTax = 0;
        if (p.home === 'Собственная квартира') propertyTax += Math.round(houseCost() * propertyTaxRate);
        if (p.car) propertyTax += Math.round(localCost(p.car.price) * propertyTaxRate);
        var totalTax = incomeTax + propertyTax;
        if (totalTax > 0) {
            p.money -= totalTax;
            p.spent += totalTax;
            log('🧾 Налоги за год: подоходный ' + fmt(incomeTax) + ' + на имущество ' + fmt(propertyTax) + ' = ' + fmt(totalTax) + '.');
        }
        // Доход от хобби уровня «Мастер»: увлечение начинает приносить деньги.
        var hobbyIncome = 0;
        if (p.hobbies) {
            Object.keys(p.hobbies).forEach(function (code) {
                var st = p.hobbies[code];
                if (st && st.lvl >= hobbyLevels.length - 1) hobbyIncome += localCost(600);
            });
        }
        if (hobbyIncome > 0) {
            p.money += hobbyIncome;
            p.earned += hobbyIncome;
            log('💵 Хобби уровня «Мастер» принесли доход ' + fmt(hobbyIncome) + '.');
        }
        // Последствия минусового баланса: пени, падение счастья, просрочки и судебные приставы.
        if (p.money < 0) {
            p.negYears++;
            var penalty = Math.round(-p.money * 0.05);
            p.money -= penalty; // пени увеличивают долг
            p.creditScore = Math.max(0, p.creditScore - 12);
            change('happy', -8);
            var debtPartner = currentPartner();
            if (debtPartner) debtPartner.closeness = clamp(debtPartner.closeness - 8);
            log('⚠️ Долг ' + p.negYears + '-й год подряд. Начислены пени ' + fmt(penalty) + ', испорчена кредитная история, близкие недовольны.');
            // Через 1–2 года долгов подключаются судебные приставы.
            if ((p.negYears === 2 || p.negYears === 4) && bailiffAction()) {
                event('⚖️ Судебные приставы',
                    'Из-за долгов судебные приставы описали твоё имущество и продали его в счёт погашения долга. Банки временно отказывают тебе в новых кредитах, а близкие недовольны. Скорее исправь финансовое положение!',
                    [{ label: 'Понятно, буду выбираться', run: function () { change('energy', -3); }, result: 'Придётся жить по средствам и выбираться из долгов.' }]);
            }
        } else if (p.negYears > 0 || p.creditBlocked) {
            p.negYears = 0;
            if (p.creditBlocked) {
                p.creditBlocked = false;
                p.creditScore = Math.min(100, p.creditScore + 5);
                log('✅ Ты рассчитался с долгами — банки снова рассматривают твои кредитные заявки.');
            }
        }
    }
    // Активные болезни ежегодно снижают здоровье, энергию и счастье (по severity).
    // Вылечить их можно у врача или лекарствами во вкладке «Отдых и имущество».
    (p.diseases || []).forEach(function (d) {
        var info = diseaseByCode(d.code);
        if (!info) return;
        change('health', info.health * d.severity);
        change('energy', info.energy * d.severity);
        change('happy', info.happy * d.severity);
    });
    if (p.diseases && p.diseases.length) {
        var names = p.diseases.map(function (d) { var i = diseaseByCode(d.code); return i ? i.name : ''; }).filter(Boolean).join(', ');
        log('🩺 Твои диагнозы («' + names + '») сказываются на самочувствии. Лечись у врача или лекарствами во вкладке «Отдых».');
    }
    // Вредные привычки: алкоголь и вещества бьют по здоровью при зависимости,
    // а в запущенных случаях — проблемы с полицией и увольнение с работы.
    var v = p.vices;
    if (v && (v.alcohol > 0 || v.drugs > 0)) {
        var alcN = v.alcohol || 0, drgN = v.drugs || 0;
        if (alcN >= 5) {
            change('health', -4); change('happy', -4);
            log('🍷 Тяга к алкоголю стала привычкой — самочувствие и настроение ухудшаются.');
        }
        if (drgN >= 3) {
            change('health', -9); change('happy', -9);
            log('💊 Зависимость от веществ разрушает здоровье и психику — пора завязывать.');
        }
        // Полиция: при сильной зависимости есть шанс попасть на учёт и заплатить штраф.
        if ((alcN >= 7 || drgN >= 4) && Math.random() < 0.3) {
            var vfine = localCost(drgN >= 4 ? 2000 : 900);
            if (p.money >= vfine) { p.money -= vfine; p.spent += vfine; } else { p.money -= vfine; }
            p.creditScore = Math.max(0, p.creditScore - 6);
            change('happy', -12);
            log('🚔 Полиция задержала тебя в нетрезвом виде / с запрещёнными веществами — штраф ' + fmt(vfine) + ' и проблемы с законом.');
        }
        // Увольнение: работодатели не любят сотрудников с зависимостями.
        if (p.job && drgN >= 5 && Math.random() < 0.35) {
            p.job = null; p.jobStage = 0; p.jobYears = 0; p.salary = 0;
            change('happy', -15);
            log('💼 Работодатель узнал о твоих проблемах с веществами и уволил тебя.');
        }
    }
    // Случайно подхваченная болезнь (лёгкая форма), если активных диагнозов нет.
    if ((!p.diseases || !p.diseases.length) && p.age < 65 && Math.random() < 0.07) {
        var sickCode = rnd(['flu', 'angina', 'gastritis', 'migraine', 'allergy']);
        addDisease(sickCode, 1);
        var sickInfo = diseaseByCode(sickCode);
        change('happy', -3);
        change('energy', -5);
        log('🤧 Ты подхватил(а) ' + sickInfo.name.toLowerCase() + ' — теперь это официальный диагноз. Лечись во вкладке «Отдых».');
    }
    if (p.age >= 7 && p.age <= 17) {
        change('int', 1);
        change('energy', 3);
        // Элитная частная школа: intensive-программа быстрее качает «Ум»,
        // но требует больше сил; дети из обеспеченных семей.
        if (p.schoolType === 'private') {
            change('int', 1);
            change('energy', -1);
            change('happy', 1);
        }
    }
    var parents = p.relationships.filter(function (x) { return x.status === 'Родитель'; });
    if (p.age <= 12 && parents.some(function (x) { return x.education === 'Высшее' || x.education === 'Учёная степень'; })) {
        change('int', 1);
        if (p.age === 7) log('🧠 Благодаря поддержке и образованию родителей ты получил небольшой бонус к уму в детстве.');
    }
    var giftChance = Math.min(0.9, birthdayChanceByWealth[p.familyWealth || 'Средний'] + (p.parentCareerBonus || 0) * 0.06);
    if (p.age >= 1 && Math.random() < giftChance) {
        var gift = localCost(birthdayGift[p.familyWealth || 'Средний']);
        p.money += gift;
        p.earned += gift;
        log('🎁 Родители подарили тебе на день рождения ' + fmt(gift) + '.');
    }
    log('🎂 Тебе исполнилось ' + p.age + ' лет. ' + (p.salary ? 'Зарплата: ' + fmt(p.salary) + '.' : ''));
    // Проверки за прожитый год: тайные связи могут быть разоблачены,
    // а при отсутствии контрацепции — случиться незапланированная беременность.
    checkAffairs();
    randomConceptionCheck();
    if (p.age === 90) { checkDeath(); return; }
    render();
    yearlyEvent();
}

// === Система сохранений (3 слота в localStorage) ===

var SAVE_PREFIX = 'lifesim_save_';
var SAVE_SLOTS = 3;

function readSave(slot) {
    try {
        var raw = localStorage.getItem(SAVE_PREFIX + slot);
        return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
}

function writeSave(slot, value) {
    try { localStorage.setItem(SAVE_PREFIX + slot, JSON.stringify(value)); return true; }
    catch (e) { return false; }
}

function clearSave(slot) {
    try { localStorage.removeItem(SAVE_PREFIX + slot); } catch (e) {}
}

function saveCountryLabel(code) {
    var c = getCountry(code);
    return c ? (c.flag + ' ' + c.name) : String(code || '—');
}

// После загрузки восстанавливаем ссылку partnerOf: при сериализации она сохраняется копией объекта.
function fixLoadedPlayer(np) {
    (np.relationships || []).forEach(function (r) {
        if (r.partnerOf && r.partnerOf.name) {
            var found = null;
            (np.relationships || []).forEach(function (x) {
                if (x !== r && x.name === r.partnerOf.name) found = x;
            });
            r.partnerOf = found;
        }
    });
    // Отложенные события тоже хранят ссылку на персонажа — перелинковываем по имени.
    (np.scheduled || []).forEach(function (s) {
        if (s.person && s.person.name) {
            var sp = null;
            (np.relationships || []).forEach(function (x) {
                if (x.name === s.person.name) sp = x;
            });
            s.person = sp;
        }
    });
    if (!np.appearance) np.appearance = makeAppearance();
    if (!np.vices) np.vices = { alcohol: 0, drugs: 0 };
    return np;
}

// Окно сохранений: три слота, в каждом — имя, возраст, страна и кнопки действий.
function openSaves(keepLabel) {
    var canSave = !!(p && p.name);
    var slotsHtml = '';
    for (var i = 1; i <= SAVE_SLOTS; i++) {
        var s = readSave(i);
        var info = s
            ? '<div class="small" style="margin:7px 0"><b>' + escapeHTML(s.name || 'Без имени') + '</b> · ' + (s.age != null ? s.age : '—') + ' лет · ' + escapeHTML(saveCountryLabel(s.countryCode)) +
              '<br><span class="muted">' + escapeHTML(s.city || '') + (s.label ? ' · ' + escapeHTML(s.label) : '') + ' · сохранено ' + escapeHTML(s.savedAt || '') + '</span></div>'
            : '<div class="small muted" style="margin:7px 0">Слот пуст — сохрани сюда текущую жизнь.</div>';
        slotsHtml += '<div class="action" style="margin-bottom:9px"><div class="flex between center"><b>💾 Слот ' + i + '</b></div>' + info +
            '<div class="flex gap" style="margin-top:4px">' +
            '<button class="btn" data-save-slot="' + i + '"' + (canSave ? '' : ' disabled') + '>Сохранить</button>' +
            '<button class="btn primary" data-load-slot="' + i + '"' + (s ? '' : ' disabled') + '>Загрузить</button>' +
            '<button class="btn red" data-del-slot="' + i + '"' + (s ? '' : ' disabled') + '>Удалить</button>' +
            '</div></div>';
    }
    $('modal').innerHTML = '<div style="font-size:22px;font-weight:900">💾 Сохранения</div>' +
        '<p class="small muted" style="margin:8px 0 11px">Три слота в локальном хранилище браузера. При сохранении запоминаются имя, возраст, страна, город и весь прогресс жизни.</p>' +
        '<label class="small muted">Название сохранения (необязательно)</label>' +
        '<input id="saveLabel" class="btn" style="width:100%;margin:5px 0 12px" maxlength="60" placeholder="Например: до переезда в Германию" value="' + escapeHTML(keepLabel || '') + '">' +
        slotsHtml +
        '<button class="btn" id="closeSaves" style="width:100%;margin-top:4px">Закрыть</button>';
    $('overlay').classList.remove('hidden');
    $('closeSaves').onclick = function () { $('overlay').classList.add('hidden'); };
    $('modal').querySelectorAll('[data-save-slot]').forEach(function (b) {
        b.onclick = function () { doSave(+b.dataset.saveSlot); };
    });
    $('modal').querySelectorAll('[data-load-slot]').forEach(function (b) {
        b.onclick = function () { doLoad(+b.dataset.loadSlot); };
    });
    $('modal').querySelectorAll('[data-del-slot]').forEach(function (b) {
        b.onclick = function () { doDeleteSave(+b.dataset.delSlot); };
    });
}

function doSave(slot) {
    if (!p || !p.name) { notify('Сначала начни новую жизнь.'); return; }
    var labelEl = $('saveLabel');
    var label = labelEl ? labelEl.value.trim() : '';
    var snap = {
        label: label,
        name: p.name,
        age: p.age,
        countryCode: p.countryCode,
        city: p.city,
        savedAt: new Date().toLocaleString('ru-RU'),
        data: JSON.stringify(p)
    };
    if (!writeSave(slot, snap)) { notify('Не удалось сохранить: хранилище недоступно или переполнено.'); return; }
    openSaves(label);
}

function doLoad(slot) {
    var s = readSave(slot);
    if (!s || !s.data) return;
    try { p = JSON.parse(s.data); } catch (e) { notify('Не удалось прочитать сохранение.'); return; }
    fixLoadedPlayer(p);
    pending = null;
    eventQueue = [];
    $('overlay').classList.add('hidden');
    render();
    showTab();
}

function doDeleteSave(slot) {
    if (!confirm('Удалить сохранение в слоте ' + slot + '?')) return;
    clearSave(slot);
    openSaves();
}

root.querySelectorAll('.tab').forEach(function (b) {
    b.addEventListener('click', function () {
        tab = b.dataset.tab;
        showTab();
    });
});
$('nextYear').onclick = next;
$('saveBtn').onclick = function () { openSaves(); };
$('heroRename').onclick = function () {
    if (!p || !p.name) return;
    var n = prompt('Имя главного героя:', p.name);
    if (n && n.trim()) { p.name = n.trim(); render(); showTab(); }
};
initTheme();
$('restart').onclick = function () {
    if (confirm('Начать новую жизнь? Текущий прогресс будет потерян.')) {
        $('overlay').classList.add('hidden');
        pending = null;
        birthSelect();
    }
};
birthSelect();

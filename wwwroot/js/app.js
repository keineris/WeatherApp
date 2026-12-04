// 1. настройки и элементы страницы

//адреса внешнего API Open-Meteo отдельно поиск города, отдельно погода
const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";

//сколько последних городов храним в localStorage
const HISTORY_LIMIT = 5;

//ключ, под которым история лежит в localStorage
const HISTORY_KEY = "weather.history.v1";
//если сервер не ответил за 10 секунд, прерываем запрос
const REQUEST_TIMEOUT = 10000;


//элементы страницы, с которыми работает скрипт
const searchForm = document.querySelector("#search-form");
const searchButton = searchForm.querySelector("button");
const cityInput = document.querySelector("#city-input");
const suggestionsList = document.querySelector("#suggestions");
const statusLabel = document.querySelector("#status");
const historyBlock = document.querySelector("#history-block");
const historyList = document.querySelector("#history");
const weatherBlock = document.querySelector("#weather");
const cityTitle = document.querySelector("#city-title");
const currentIcon = document.querySelector("#current-icon");
const currentTemp = document.querySelector("#current-temp");
const currentDesc = document.querySelector("#current-desc");
const currentHumidity = document.querySelector("#current-humidity");
const currentWind = document.querySelector("#current-wind");
const forecastBox = document.querySelector("#forecast");

// 2. сеть и вспомогательные функции

//запрос к API с таймаутом, чтобы страница не ждала ответ бесконечно
async function fetchJson(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

    let response;

    try {
        response = await fetch(url, { signal: controller.signal });
    } catch (error) {
        //abort означает, что сработал таймаут
        if (error.name === "AbortError") {
            throw new Error("сервис не ответил за " + REQUEST_TIMEOUT / 1000 + " секунд");
        }

        throw new Error("нет связи с сервисом погоды");
    } finally {
        clearTimeout(timer);
    }

    //fetch не считает ошибкой коды 4xx и 5xx, проверяем сами
    if (!response.ok) {
        throw new Error("сервис вернул ошибку " + response.status);
    }

    return response.json();
}

//показывает сообщение под строкой поиска
function setStatus(text, type) {
    statusLabel.textContent = text;
    statusLabel.className = "status" + (type ? " status--" + type : "");
}

//показывает ход загрузки на кнопке и запрещает повторный запрос
function setLoading(isLoading) {
    searchButton.disabled = isLoading;
    searchButton.textContent = isLoading ? "Загрузка..." : "Найти";
}

//подпись города: название, регион (если отличается) и страна
function cityLabel(city) {
    const parts = [city.name];

    if (city.admin1 && city.admin1 !== city.name) {
        parts.push(city.admin1);
    }

    if (city.country) {
        parts.push(city.country);
    }

    return parts.join(", ");
}

//расшифровка кодов погоды WMO, которые возвращает Open-Meteo
function describeWeather(code) {
    if (code === 0) return { text: "Ясно", icon: "☀️" };
    if (code <= 2) return { text: "Малооблачно", icon: "🌤️" };
    if (code === 3) return { text: "Пасмурно", icon: "☁️" };
    if (code === 45 || code === 48) return { text: "Туман", icon: "🌫️" };
    if (code >= 51 && code <= 57) return { text: "Морось", icon: "🌦️" };
    if (code >= 61 && code <= 67) return { text: "Дождь", icon: "🌧️" };
    if (code >= 71 && code <= 77) return { text: "Снег", icon: "🌨️" };
    if (code >= 80 && code <= 82) return { text: "Ливень", icon: "🌧️" };
    if (code === 85 || code === 86) return { text: "Снегопад", icon: "🌨️" };
    if (code >= 95) return { text: "Гроза", icon: "⛈️" };

    return { text: "Неизвестно", icon: "❔" };
}

//дата из API приходит строкой 2026-12-05
function formatDate(isoDate) {
    const date = new Date(isoDate + "T12:00:00");

    return date.toLocaleDateString("ru-RU", {
        weekday: "short",
        day: "numeric",
        month: "short"
    });
}

// 3. поиск города

//поиск города по названию через геокодер Open-Meteo
async function searchCity(query) {
    const url = GEO_URL + "?name=" + encodeURIComponent(query) + "&count=5&language=ru&format=json";
    const data = await fetchJson(url);

    return data.results || [];
}

//список найденных городов кнопка на каждый результат
function renderSuggestions(cities) {
    suggestionsList.replaceChildren();

    for (const city of cities) {
        const item = document.createElement("li");
        const button = document.createElement("button");

        button.type = "button";
        button.className = "suggestion";
        button.textContent = cityLabel(city);

        //данные города храним в data-атрибутах кнопки
        button.dataset.name = city.name;
        button.dataset.country = city.country || "";
        button.dataset.admin1 = city.admin1 || "";
        button.dataset.latitude = city.latitude;
        button.dataset.longitude = city.longitude;
        button.dataset.timezone = city.timezone || "auto";

        item.append(button);
        suggestionsList.append(item);
    }

    suggestionsList.hidden = false;
}

//убирает список подсказок
function hideSuggestions() {
    suggestionsList.hidden = true;
    suggestionsList.replaceChildren();
}

//обработчик формы поиска
async function onSearchSubmit(event) {
    event.preventDefault();

    const query = cityInput.value.trim();

    if (query.length < 2) {
        setStatus("Введите название города (минимум 2 символа)", "error");
        return;
    }

    hideSuggestions();
    setLoading(true);
    setStatus("Ищем город...");

    try {
        const cities = await searchCity(query);

        if (cities.length === 0) {
            setStatus("Город не найден, попробуйте другое название", "error");
            return;
        }

        //российские города показываем первыми, остальные остаются ниже
        cities.sort((a, b) => (b.country === "Россия") - (a.country === "Россия"));

        renderSuggestions(cities);
        setStatus("Выберите город из списка");
    } catch (error) {
        setStatus(error.message, "error");
    } finally {
        setLoading(false);
    }
}

//выбор города из списка подсказок
async function onSuggestionClick(event) {
    const button = event.target.closest("button.suggestion");

    if (!button) {
        return;
    }

    const city = {
        name: button.dataset.name,
        country: button.dataset.country,
        admin1: button.dataset.admin1,
        latitude: Number(button.dataset.latitude),
        longitude: Number(button.dataset.longitude),
        timezone: button.dataset.timezone
    };

    hideSuggestions();
    cityInput.value = city.name;

    await showWeather(city);
}

// 4. текущая погода и прогноз

//запрашивает погоду для выбранного города и выводит её на страницу
async function showWeather(city) {
    setLoading(true);
    setStatus("Загружаем погоду...");

    try {
        const url = WEATHER_URL +
            "?latitude=" + city.latitude +
            "&longitude=" + city.longitude +
            "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code" +
            "&daily=weather_code,temperature_2m_max,temperature_2m_min" +
            "&timezone=" + encodeURIComponent(city.timezone) +
            "&forecast_days=5";

        const data = await fetchJson(url);

        renderCurrent(city, data);
        renderForecast(data.daily);
        addToHistory(city);

        weatherBlock.hidden = false;
        setStatus("Погода загружена", "success");
    } catch (error) {
        //старую погоду скрываем, чтобы она не выглядела как погода нового города
        weatherBlock.hidden = true;
        setStatus("Не удалось загрузить погоду: " + error.message, "error");
    } finally {
        setLoading(false);
    }
}

//текущая погода: температура, влажность, ветер, описание
function renderCurrent(city, data) {
    const info = describeWeather(data.current.weather_code);

    cityTitle.textContent = cityLabel(city);
    currentIcon.textContent = info.icon;
    currentTemp.textContent = Math.round(data.current.temperature_2m) + "°C";
    currentDesc.textContent = info.text;

    //единицы измерения тоже приходят от API, скорость ветра переводим на русский
    currentHumidity.textContent = data.current.relative_humidity_2m + " " + data.current_units.relative_humidity_2m;
    currentWind.textContent = data.current.wind_speed_10m + " " + data.current_units.wind_speed_10m.replace("km/h", "км/ч");
}

//прогноз на 5 дней: по карточке на каждый день
function renderForecast(daily) {
    forecastBox.replaceChildren();

    for (let i = 0; i < daily.time.length; i++) {
        const info = describeWeather(daily.weather_code[i]);

        const card = document.createElement("article");
        card.className = "forecast__day";

        const date = document.createElement("p");
        date.className = "forecast__date";
        date.textContent = formatDate(daily.time[i]);

        const icon = document.createElement("span");
        icon.className = "forecast__icon";
        icon.textContent = info.icon;

        const temp = document.createElement("p");
        temp.className = "forecast__temp";
        temp.textContent = Math.round(daily.temperature_2m_max[i]) + "° / " +
            Math.round(daily.temperature_2m_min[i]) + "°";

        const desc = document.createElement("p");
        desc.className = "forecast__desc";
        desc.textContent = info.text;

        card.append(date, icon, temp, desc);
        forecastBox.append(card);
    }
}

// 5. история городов

//история городов, загруженная из localStorage
let history = readHistory();

//читает историю из localStorage
function readHistory() {
    try {
        const stored = localStorage.getItem(HISTORY_KEY);
        const list = stored ? JSON.parse(stored) : [];

        return Array.isArray(list) ? list : [];
    } catch (error) {
        return [];
    }
}

//добавляет город в начало истории и оставляет только 5 последних
function addToHistory(city) {
    history = history.filter((item) => !(item.name === city.name && item.country === city.country));
    history.unshift(city);
    history = history.slice(0, HISTORY_LIMIT);

    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    renderHistory();
}

//рисует кнопки последних городов
function renderHistory() {
    historyList.replaceChildren();
    historyBlock.hidden = history.length === 0;

    history.forEach((city, index) => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "history__item";
        button.textContent = city.name;
        button.dataset.index = index;

        historyList.append(button);
    });
}

//выбор города из истории
function onHistoryClick(event) {
    const button = event.target.closest("button[data-index]");

    if (!button) {
        return;
    }

    const city = history[Number(button.dataset.index)];

    if (city) {
        cityInput.value = city.name;
        showWeather(city);
    }
}

// 6. обработчики и запуск

searchForm.addEventListener("submit", onSearchSubmit);
suggestionsList.addEventListener("click", onSuggestionClick);
historyList.addEventListener("click", onHistoryClick);

//при открытии показываем историю, а если она не пуста — погоду последнего города
renderHistory();

if (history.length > 0) {
    showWeather(history[0]);
}
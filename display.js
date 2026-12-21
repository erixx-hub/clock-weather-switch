// Keep a pre-v6 custom interval until the user edits each duration individually.
export function durationSeconds(settings, key) {
    return settings.get_user_value(key)?.deepUnpack() ??
        settings.get_user_value('interval-seconds')?.deepUnpack() ??
        settings.get_int(key);
}

const WEATHER_CODE_ICONS = {
    0: '☀️',
    1: '🌤️',
    2: '⛅',
    3: '☁️',
    45: '🌫️',
    48: '🌫️',
    51: '🌦️',
    53: '🌦️',
    55: '🌧️',
    56: '🌧️',
    57: '🌧️',
    61: '🌦️',
    63: '🌧️',
    65: '🌧️',
    66: '🌧️',
    67: '🌧️',
    71: '🌨️',
    73: '🌨️',
    75: '❄️',
    77: '🌨️',
    80: '🌦️',
    81: '🌧️',
    82: '🌧️',
    85: '🌨️',
    86: '🌨️',
    95: '⛈️',
    96: '⛈️',
    99: '⛈️',
};

// Night variants replace all icons containing a sun.
const NIGHT_ICONS = {
    0: '🌙',
    1: '🌙',
    2: '☁️',
    51: '🌧️',
    53: '🌧️',
    61: '🌧️',
    80: '🌧️',
};

export function formatWeather({temperature, weathercode, is_day}, unit) {
    const nightIcon = is_day === 0 ? NIGHT_ICONS[weathercode] : null;
    const icon = nightIcon ?? WEATHER_CODE_ICONS[weathercode] ?? '☁️';
    if (unit === 'fahrenheit')
        return `${icon} ${Math.round(temperature * 9 / 5 + 32)}°F`;
    return `${icon} ${Math.round(temperature)}°C`;
}

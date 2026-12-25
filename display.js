// Keep a pre-v6 custom interval until the user edits each duration individually.
export function durationSeconds(settings, key) {
    return settings.get_user_value(key)?.deepUnpack() ??
        settings.get_user_value('interval-seconds')?.deepUnpack() ??
        settings.get_int(key);
}

// Open-Meteo uses WMO codes. Only clear and partly cloudy icons vary by daylight.
export function weatherIconName({weathercode, is_day}) {
    const night = is_day === 0;
    switch (weathercode) {
    case 0:
        return night ? 'weather-clear-night-symbolic' : 'weather-clear-symbolic';
    case 1:
    case 2:
        return night ? 'weather-few-clouds-night-symbolic' : 'weather-few-clouds-symbolic';
    case 45:
    case 48:
        return 'weather-fog-symbolic';
    case 51:
    case 53:
    case 61:
    case 80:
        return 'weather-showers-scattered-symbolic';
    case 55:
    case 56:
    case 57:
    case 63:
    case 65:
    case 66:
    case 67:
    case 81:
    case 82:
        return 'weather-showers-symbolic';
    case 71:
    case 73:
    case 75:
    case 77:
    case 85:
    case 86:
        return 'weather-snow-symbolic';
    case 95:
    case 96:
    case 99:
        return 'weather-storm-symbolic';
    case 3:
    default:
        return 'weather-overcast-symbolic';
    }
}

export function formatTemperature(celsius, unit) {
    if (unit === 'fahrenheit')
        return `${Math.round(celsius * 9 / 5 + 32)}°F`;
    return `${Math.round(celsius)}°C`;
}

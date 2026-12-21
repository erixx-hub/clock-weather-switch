// Run from the project directory with gjs -m tests/display.js.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {durationSeconds, formatWeather} from '../display.js';

function equal(actual, expected) {
    if (actual !== expected)
        throw new Error(`Expected "${expected}", got "${actual}"`);
}

const source = Gio.SettingsSchemaSource.new_from_directory(
    GLib.build_filenamev([GLib.get_current_dir(), 'schemas']), null, false);
const settings = new Gio.Settings({
    settings_schema: source.lookup('org.gnome.shell.extensions.clock-weather-switch', false),
    backend: Gio.memory_settings_backend_new(),
});

function checkTimes(clock, weather) {
    equal(durationSeconds(settings, 'clock-seconds'), clock);
    equal(durationSeconds(settings, 'weather-seconds'), weather);
}

checkTimes(10, 4);
settings.set_int('interval-seconds', 5);
checkTimes(5, 5);
settings.set_int('clock-seconds', 10);
checkTimes(10, 5);
settings.set_int('weather-seconds', 3);
checkTimes(10, 3);

const weather = {temperature: 0, weathercode: 0, is_day: 1};
equal(formatWeather(weather, 'celsius'), '☀️ 0°C');
weather.is_day = 0;
equal(formatWeather(weather, 'fahrenheit'), '🌙 32°F');
weather.temperature = -40;
weather.weathercode = 61;
equal(formatWeather(weather, 'fahrenheit'), '🌧️ -40°F');
weather.temperature = 5.4;
weather.weathercode = 3;
equal(formatWeather(weather, 'fahrenheit'), '☁️ 42°F');
for (const code of [0, 1, 2, 51, 53, 61, 80]) {
    const night = formatWeather({...weather, weathercode: code}, 'celsius');
    equal(/[☀🌤⛅🌦]/u.test(night), false);
}
print('Clock Weather Switch display tests passed');

// Run from the project directory with gjs -m tests/display.js.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {durationSeconds, formatTemperature, weatherIconName} from '../display.js';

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

equal(formatTemperature(0, 'celsius'), '0°C');
equal(formatTemperature(0, 'fahrenheit'), '32°F');
equal(formatTemperature(-40, 'fahrenheit'), '-40°F');
equal(formatTemperature(5.4, 'fahrenheit'), '42°F');
equal(formatTemperature(-2.6, 'celsius'), '-3°C');

for (const [name, codes] of [
    ['clear', [0]],
    ['few-clouds', [1, 2]],
    ['overcast', [3, 999]],
    ['fog', [45, 48]],
    ['showers-scattered', [51, 53, 61, 80]],
    ['showers', [55, 56, 57, 63, 65, 66, 67, 81, 82]],
    ['snow', [71, 73, 75, 77, 85, 86]],
    ['storm', [95, 96, 99]],
]) {
    const night = ['clear', 'few-clouds'].includes(name) ? '-night' : '';
    for (const weathercode of codes) {
        equal(weatherIconName({weathercode, is_day: 1}), `weather-${name}-symbolic`);
        equal(weatherIconName({weathercode, is_day: 0}), `weather-${name}${night}-symbolic`);
    }
}
print('Clock Weather Switch display tests passed');

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {durationSeconds} from './display.js';
import {OpenMeteoClient} from './openMeteo.js';

export default class ClockWeatherPrefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage();
        const _ = this.gettext.bind(this);
        const display = new Adw.PreferencesGroup({title: _('Display')});
        const weather = new Adw.PreferencesGroup({title: _('Weather')});

        const addDuration = (key, title) => {
            const row = Adw.SpinRow.new_with_range(2, 900, 1);
            row.title = title;
            row.value = durationSeconds(settings, key);
            row.connect('notify::value', () => settings.set_int(key, Math.round(row.value)));
            display.add(row);
        };
        addDuration('clock-seconds', _('Clock duration (seconds)'));
        addDuration('weather-seconds', _('Weather duration (seconds)'));

        const addChoice = (group, key, title, choices) => {
            const values = Object.keys(choices);
            const row = new Adw.ComboRow({
                title,
                model: Gtk.StringList.new(Object.values(choices)),
                selected: values.indexOf(settings.get_string(key)),
            });
            row.connect('notify::selected', () => settings.set_string(key, values[row.selected]));
            group.add(row);
        };
        addChoice(display, 'animation', _('Transition'), {
            slide: _('Slide'), fade: _('Fade'), none: _('None'),
        });

        const iconRow = new Adw.SwitchRow({title: _('Show clock icon')});
        settings.bind('show-clock-icon', iconRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        display.add(iconRow);

        const locationEntry = new Adw.EntryRow({
            title: _('City'),
            text: settings.get_user_value('location-query')?.deepUnpack() ?? '',
        });
        weather.add(locationEntry);

        const detectedRow = new Adw.ActionRow({
            title: _('Detected location'),
            subtitle: settings.get_string('location-label') || '—',
            use_markup: false,
        });
        const refreshButton = new Gtk.Button({
            icon_name: 'view-refresh-symbolic',
            tooltip_text: _('Refresh weather now'),
            valign: Gtk.Align.CENTER,
        });
        refreshButton.connect('clicked', () => {
            settings.set_int('refresh-requested', settings.get_int('refresh-requested') + 1);
        });
        detectedRow.add_suffix(refreshButton);
        weather.add(detectedRow);
        addChoice(weather, 'temperature-unit', _('Temperature unit'), {
            celsius: _('Celsius (°C)'), fahrenheit: _('Fahrenheit (°F)'),
        });

        const client = new OpenMeteoClient();
        // Only batch location changes. The other controls apply immediately.
        const locationSettings = this.getSettings();
        locationSettings.delay();
        let debounceId = 0;
        const cancelLookup = () => {
            if (debounceId) {
                GLib.Source.remove(debounceId);
                debounceId = 0;
            }
            client.cancel();
        };

        const saveLocation = (query, place) => {
            const label = place ? [place.name, place.country].filter(Boolean).join(', ') : '';
            locationSettings.set_string('location-query', query);
            locationSettings.set_string('location-label', label);
            locationSettings.set_double('latitude', place?.latitude ?? 0);
            locationSettings.set_double('longitude', place?.longitude ?? 0);
            if (place)
                locationSettings.set_int('refresh-requested', locationSettings.get_int('refresh-requested') + 1);
            locationSettings.apply();
            detectedRow.subtitle = label || (query ? _('No location found') : '—');
        };

        const doLookup = () => {
            cancelLookup();
            const query = locationEntry.text.trim();
            if (!query) {
                saveLocation('', null);
                return;
            }

            detectedRow.subtitle = _('Searching…');
            const language = GLib.get_language_names()[0].startsWith('de') ? 'de' : 'en';
            const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=${language}&format=json`;
            client.get(url, data => {
                const place = data?.results?.[0];
                if (place?.name && Number.isFinite(place.latitude) && Number.isFinite(place.longitude)) {
                    saveLocation(query, place);
                } else if (data && !data.error && (data.results?.length === 0 ||
                    (!data.results && Number.isFinite(data.generationtime_ms)))) {
                    saveLocation(query, null);
                } else {
                    const previous = settings.get_string('location-label');
                    const message = _('Network error');
                    detectedRow.subtitle = previous ? `${message} · ${previous}` : message;
                }
            });
        };

        locationEntry.connect('changed', () => {
            cancelLookup();
            debounceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => {
                debounceId = 0;
                doLookup();
                return GLib.SOURCE_REMOVE;
            });
        });
        locationEntry.connect('entry-activated', doLookup);
        window.connect('close-request', () => {
            cancelLookup();
            client.close();
            return false;
        });

        page.add(display);
        page.add(weather);
        window.add(page);
    }
}

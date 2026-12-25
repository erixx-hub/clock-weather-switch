import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';
import {getLoginManager} from 'resource:///org/gnome/shell/misc/loginManager.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {durationSeconds, formatTemperature, weatherIconName} from './display.js';
import {OpenMeteoClient} from './openMeteo.js';

const UPDATE_SECONDS = 900;
const MAX_AGE_SECONDS = 3600;

export default class ClockWeatherExtension extends Extension {
    enable() {
        // GNOME keeps writing to the original label, even during a weather cycle.
        const clock = Main.panel.statusArea.dateMenu?._clockDisplay;
        const box = clock?.get_parent();
        if (!box)
            throw new Error('Clock Weather Switch could not find the panel clock');

        this._settings = this.getSettings();
        this._client = new OpenMeteoClient();
        this._weather = null;
        this._location = null;
        this._showWeather = false;
        this._clock = clock;
        this._clockWasVisible = clock.visible;
        this._display = new St.BoxLayout({style_class: 'clock', style: 'spacing: 0.3em;'});
        this._icon = new St.Icon({icon_size: 16, y_align: Clutter.ActorAlign.CENTER});
        this._label = new St.Label();
        this._label.clutter_text.y_align = Clutter.ActorAlign.CENTER;
        this._label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        this._display.add_child(this._icon);
        this._display.add_child(this._label);
        box.insert_child_above(this._display, clock);
        clock.hide();

        this._clockId = clock.connect('notify::text', () => {
            if (!this._showWeather)
                this._render();
        });
        this._settingsChangedIds = [
            ...['clock-seconds', 'weather-seconds', 'interval-seconds'].map(key =>
                this._settings.connect(`changed::${key}`, () => this._restartSwitchTimer())),
            ...['show-clock-icon', 'temperature-unit'].map(key =>
                this._settings.connect(`changed::${key}`, () => this._render())),
            ...['latitude', 'longitude', 'refresh-requested'].map(key =>
                this._settings.connect(`changed::${key}`, () => this._queueUpdate())),
        ];
        // GSettings only emits changes for keys read after connecting.
        this._settings.get_int('refresh-requested');
        this._login = getLoginManager();
        this._network = Gio.NetworkMonitor.get_default();
        this._sleepId = this._login.connect('prepare-for-sleep', (_manager, sleeping) => {
            if (sleeping)
                this._client.cancel();
            else
                this._refreshIfNeeded();
        });
        this._networkId = this._network.connect('notify::network-available', () => {
            if (this._network.network_available)
                this._refreshIfNeeded();
        });
        this._updateWeather();
    }

    disable() {
        if (this._weatherTimer)
            GLib.Source.remove(this._weatherTimer);
        if (this._switchTimer)
            GLib.Source.remove(this._switchTimer);
        if (this._updateId)
            GLib.Source.remove(this._updateId);
        this._weatherTimer = 0;
        this._switchTimer = 0;
        this._updateId = 0;

        if (this._login && this._sleepId)
            this._login.disconnect(this._sleepId);
        this._sleepId = 0;
        this._login = null;
        if (this._network && this._networkId)
            this._network.disconnect(this._networkId);
        this._networkId = 0;
        this._network = null;
        if (this._settings && this._settingsChangedIds) {
            for (const id of this._settingsChangedIds)
                this._settings.disconnect(id);
        }
        this._settingsChangedIds = null;
        this._settings = null;

        if (this._clock) {
            if (this._clockId)
                this._clock.disconnect(this._clockId);
            this._clock.visible = this._clockWasVisible;
            this._clock = null;
        }
        this._clockId = 0;

        this._client?.close();
        this._client = null;
        this._weather = null;
        this._location = null;
        this._showWeather = false;

        this._display?.remove_all_transitions();
        if (this._icon)
            this._icon.destroy();
        this._icon = null;
        if (this._label)
            this._label.destroy();
        this._label = null;
        if (this._display)
            this._display.destroy();
        this._display = null;
    }

    _weatherAge() {
        if (!this._weather)
            return Infinity;
        // Real time includes time spent in suspend.
        return (GLib.get_real_time() - this._weather.received) / GLib.USEC_PER_SEC;
    }

    _refreshIfNeeded() {
        if (!this._location || this._login.preparingForSleep)
            return;
        const age = this._weatherAge();
        if (this._weather && (age >= MAX_AGE_SECONDS || age < 0)) {
            this._weather = null;
            this._resetClock();
        }
        if ((age >= UPDATE_SECONDS || age < 0) && !this._client.pending)
            this._queueUpdate();
    }

    _queueUpdate() {
        // A single location selection changes both coordinates and the refresh counter.
        if (this._updateId)
            return;
        this._client.cancel();
        this._updateId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._updateId = 0;
            this._updateWeather();
            return GLib.SOURCE_REMOVE;
        });
    }

    _updateWeather() {
        const lat = this._settings.get_double('latitude');
        const lon = this._settings.get_double('longitude');
        const location = lat === 0 && lon === 0 ? null : `${lat},${lon}`;
        if (!location || location !== this._location) {
            this._location = location;
            this._weather = null;
            this._resetClock();
        }

        if (this._weatherTimer)
            GLib.Source.remove(this._weatherTimer);
        this._weatherTimer = 0;
        if (!location)
            return;

        this._weatherTimer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, UPDATE_SECONDS, () => {
            this._weatherTimer = 0;
            this._updateWeather();
            return GLib.SOURCE_REMOVE;
        });

        if (!this._network.network_available || this._login.preparingForSleep)
            return;

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`;
        this._client.get(url, data => {
            const cw = data?.current_weather;
            if (Number.isFinite(cw?.temperature) && Number.isInteger(cw.weathercode)) {
                this._weather = {current: cw, received: GLib.get_real_time()};
            }
            this._render();
        });
    }

    _resetClock() {
        this._display.remove_all_transitions();
        this._display.opacity = 255;
        this._display.translation_y = 0;
        this._showWeather = false;
        this._render();
        this._restartSwitchTimer();
    }

    _restartSwitchTimer() {
        if (this._switchTimer)
            GLib.Source.remove(this._switchTimer);

        const key = this._showWeather ? 'weather-seconds' : 'clock-seconds';
        const interval = durationSeconds(this._settings, key);
        this._switchTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, interval * 1000, () => {
            const age = this._weatherAge();
            if (age >= MAX_AGE_SECONDS || age < 0)
                this._weather = null;
            if (!this._showWeather && this._location && !this._weather)
                return GLib.SOURCE_CONTINUE;

            this._switchTimer = 0;
            this._switchView();
            return GLib.SOURCE_REMOVE;
        });
    }

    _render() {
        let iconName;
        if (this._showWeather && this._weather) {
            const {current} = this._weather;
            iconName = weatherIconName(current);
            this._label.text = formatTemperature(current.temperature,
                this._settings.get_string('temperature-unit'));
        } else if (this._showWeather && !this._location) {
            iconName = 'mark-location-symbolic';
            this._label.text = this.gettext('Set location');
        } else {
            iconName = this._settings.get_boolean('show-clock-icon')
                ? 'preferences-system-time-symbolic' : null;
            this._label.text = this._clock.text;
        }

        if (iconName && this._icon.icon_name !== iconName)
            this._icon.icon_name = iconName;
        this._icon.visible = Boolean(iconName);
    }

    _switchView() {
        const display = this._display;
        const animation = this._settings.get_string('animation');
        const switchText = () => {
            this._showWeather = !this._showWeather;
            this._render();
            this._restartSwitchTimer();
        };

        // Reduced motion was added in GNOME 51.
        const st = St.Settings.get();
        if (animation === 'none' || !st.enable_animations ||
            ('reduced_motion' in st && st.reduced_motion === St.ReducedMotion.REDUCE)) {
            switchText();
            return;
        }

        const distance = animation === 'slide' ? 12 : 0;
        display.ease({
            translation_y: -distance, opacity: 0, duration: 160,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onStopped: finished => {
                if (!finished || !this._clock || this._display !== display)
                    return;
                switchText();
                display.translation_y = distance;
                display.ease({
                    translation_y: 0, opacity: 255, duration: 160,
                    mode: Clutter.AnimationMode.EASE_IN_QUAD,
                });
            },
        });
    }
}

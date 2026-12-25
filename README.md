# Clock Weather Switch

Clock Weather Switch alternates between the GNOME clock and current local weather in the center of the top bar. Version 8 targets GNOME Shell 49, 50 and 51. The settings and panel prompt follow the system language, with German and English available.

## What changed in version 8

Disabling the extension now always stops timers, disconnects signals, closes the weather client and removes the panel widgets, even if the original clock is unavailable. Only restoring the clock depends on its presence. The package check now rejects early returns from `disable()` to prevent a recurrence of [GNOME review 80565](https://extensions.gnome.org/review/80565). The appearance and existing settings are unchanged.

## Changes introduced in version 7

The clock, weather and location prompt now use symbolic icons from the GNOME theme. The icon and text move together. Disabling the extension stops transitions, removes all three display widgets and restores the original clock. This release also uses the unversioned Soup import requested in [GNOME review 80394](https://extensions.gnome.org/review/80394).

## Changes introduced in version 6

Version 6 adds GNOME 51 support, independent display times, three transition options, German translations, Fahrenheit and day or night icons. It refreshes stale weather after wake or reconnection. The original GNOME clock keeps ticking while the weather is visible.

## Installation

Install [Clock Weather Switch on GNOME Extensions](https://extensions.gnome.org/extension/9076/clock-weather-switch/) or copy the source to `~/.local/share/gnome-shell/extensions/clock-weather-switch@erixx/`. For a manual installation from source, run these commands inside that directory, then log out and back in and enable the extension.

```sh
glib-compile-schemas --strict schemas
mkdir -p locale/de/LC_MESSAGES
msgfmt --check po/de.po -o locale/de/LC_MESSAGES/clock-weather-switch.mo
```

## Settings

- Enter your city and check the detected location. Press Enter to search immediately. Clear the field to remove the location.
- Choose how long to show the clock and weather separately, from 2 to 900 seconds each. New installations start with 10 seconds for the clock and 4 for weather. A previously saved interval applies to both until you adjust each one.
- Choose Slide, Fade or None. GNOME's animation settings take precedence, including reduced motion on GNOME 51.
- Toggle the clock icon. GNOME controls the date, time format and seconds.
- Choose Celsius or Fahrenheit. Switching units uses the existing reading. Weather symbols follow daylight at the selected location.
- Use the refresh button beside the detected location to update the weather immediately.

The extension sends city searches and the selected coordinates to [Open-Meteo](https://open-meteo.com/). No API key is needed. It checks the weather every 15 minutes. After wake or network reconnection it requests missing or overdue data. If the service is unavailable, the clock keeps running. Readings older than an hour are skipped.

## Testing and building the release ZIP

Compile the schema and translations as described above. Run these commands from the project root with GJS, GNOME Extensions, gettext, GLib tools and Python 3 installed. The display tests use in-memory settings.

```sh
gjs -m tests/display.js
out=$(mktemp -d)
gnome-extensions pack --out-dir "$out" --extra-source=openMeteo.js --extra-source=display.js \
    --extra-source=LICENSE --podir=po --gettext-domain=clock-weather-switch \
    --schema schemas/org.gnome.shell.extensions.clock-weather-switch.gschema.xml .
python3 tests/release.py "$out/clock-weather-switch@erixx.shell-extension.zip" \
    --write-upload "$out/clock-weather-switch-gnome-upload.zip"
echo "$out"
```

Use `clock-weather-switch-gnome-upload.zip` for submission. The local package keeps the version number for testing. The upload copy omits it because [GNOME assigns the submission number](https://gjs.guide/extensions/overview/anatomy.html#version). Both packages include the schema XML and compiled translations. The packaging check excludes development files and compiled schemas.

## License

Created by **erixx**. See [LICENSE](LICENSE) for the MIT license.

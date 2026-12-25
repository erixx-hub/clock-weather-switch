"""Check the upload ZIP against the source tree and previous GNOME reviews."""

import argparse
import json
from pathlib import Path
import re
import zipfile


ROOT = Path(__file__).resolve().parents[1]
FILES = {
    'LICENSE', 'metadata.json', 'extension.js', 'prefs.js', 'display.js',
    'openMeteo.js', 'schemas/org.gnome.shell.extensions.clock-weather-switch.gschema.xml',
    'locale/de/LC_MESSAGES/clock-weather-switch.mo',
}


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def check_release(path, *, upload=False):
    with zipfile.ZipFile(path) as package:
        names = [entry.filename for entry in package.infolist() if not entry.is_dir()]
        # Review 67564. Upload schema XML only. Keep local caches out of the ZIP.
        require(sorted(names) == sorted(FILES), f'Unexpected package contents {names}')
        require(package.testzip() is None, 'Corrupt ZIP')
        for name in FILES - {'metadata.json'}:
            require(package.read(name) == (ROOT / name).read_bytes(), f'Stale file {name}')

        expected = json.loads((ROOT / 'metadata.json').read_text(encoding='utf-8'))
        version = expected['version']
        require(type(version) is int, 'Local version must be an integer')
        if upload:
            del expected['version']
        metadata = json.loads(package.read('metadata.json'))
        require(metadata == expected, 'Unexpected metadata.json')
        # Reviews 67560 and 67677.
        require('permissions' not in metadata, 'Unexpected permissions field')
        require('open-meteo.com' in metadata['description'], 'Missing weather attribution')
        require(metadata['url'] == 'https://github.com/erixx-hub/clock-weather-switch',
                'Check the project URL')
        require(metadata['settings-schema'] == 'org.gnome.shell.extensions.clock-weather-switch',
                'Incorrect settings schema')
        require(metadata['donations']['paypal'] == 'erikheidenreich652', 'Check PayPal handle')

        for name in ('extension.js', 'prefs.js'):
            code = package.read(name).decode()
            require('this.getSettings()' in code and
                    not re.search(r'getSettings\s*\(\s*[^\s)]', code),
                    f'Use the metadata schema in {name}')
            require('new Soup.Session' not in code, f'Use the shared client in {name}')
        # Review 80394. Shell and prefs share the same unversioned imports.
        for name in sorted(name for name in FILES if name.endswith('.js')):
            code = package.read(name).decode()
            require(not re.search(r'gi://\w+\?version=', code), f'Versioned GI import in {name}')
            require(not re.search(r'[\u2600-\u27bf\U0001f300-\U0001faff]', code),
                    f'Use symbolic icons in {name}')

        shell = package.read('extension.js').decode()
        require('new St.Icon(' in shell, 'Native panel icon missing')
        cleanup = shell.split('    disable() {', 1)[1].split('\n    }', 1)[0]
        # Review 80565. A missing clock must never skip unrelated cleanup.
        require('session-modes' not in metadata, 'Only the default user session is needed')
        require(not re.search(r'\breturn\b', cleanup), 'Do not return early from disable()')
        for actor in re.findall(r'this\.(\w+) = new St\.\w+\(', shell):
            require(f'this.{actor}.destroy()' in cleanup, f'Missing cleanup for {actor}')
        require('onStopped:' in shell and 'onComplete' not in shell,
                'Check animation cleanup')
        print(f'{path.name} passed release checks for version {version}')


def write_upload(source, target):
    # extensions.gnome.org assigns the submission number.
    with zipfile.ZipFile(source) as local, zipfile.ZipFile(target, 'x') as out:
        for entry in local.infolist():
            data = local.read(entry)
            if entry.filename == 'metadata.json':
                metadata = json.loads(data)
                del metadata['version']
                data = (json.dumps(metadata, ensure_ascii=False, indent=2) + '\n').encode()
            out.writestr(entry, data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('package', type=Path)
    parser.add_argument('--write-upload', type=Path, help='Create and check a separate GNOME upload ZIP')
    args = parser.parse_args()
    check_release(args.package)
    if args.write_upload:
        write_upload(args.package, args.write_upload)
        check_release(args.write_upload, upload=True)

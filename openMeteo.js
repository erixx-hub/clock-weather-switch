import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

// Each consumer owns one client. A superseded response must never update the UI.
export class OpenMeteoClient {
    constructor() {
        this._session = new Soup.Session({timeout: 15});
    }

    get pending() {
        return Boolean(this._pending);
    }

    cancel() {
        this._pending?.cancel();
        this._pending = null;
    }

    close() {
        this.cancel();
        this._session?.abort();
        this._session = null;
    }

    get(url, callback) {
        this.cancel();
        const request = new Gio.Cancellable();
        this._pending = request;
        const message = Soup.Message.new('GET', url);

        this._session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, request, (session, result) => {
            let data = null;
            try {
                const bytes = session.send_and_read_finish(result);
                if (message.get_status() === Soup.Status.OK)
                    data = JSON.parse(new TextDecoder().decode(bytes.get_data()));
            } catch (error) {
                // Transport errors and invalid JSON are handled like an unavailable service.
            }

            if (this._pending !== request)
                return;
            this._pending = null;
            callback(data);
        });
    }
}

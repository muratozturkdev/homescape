# Running Homescape inside Home Assistant

Homescape can open from Home Assistant's sidebar. Inside Home Assistant it reuses the frontend's own login: there is no
second sign-in and Homescape never stores a token. Pick one of the three ways below.

| | App (ingress) | HACS integration | Files in `/config/www` + Webpage dashboard |
| --- | --- | --- | --- |
| Works on | Home Assistant OS, Supervised | Every installation with [HACS](https://hacs.xyz) (also Container and Core) | Every installation (also Container and Core) |
| Updates | From the Apps page | From HACS | Copy the new build over the old one |
| Sidebar entry | Automatic ("Homescape"), for every user | Automatic ("Homescape"), for every user | You add a Webpage dashboard |

Apps were called add-ons before Home Assistant 2026.2.

## Option 1: app

[![Open your Home Assistant instance and show the add app repository dialog with the Homescape repository pre-filled](https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg)](https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fmuratozturkdev%2Fhomescape)

The button opens your Home Assistant with the repository ready to add (then continue with step 3). By hand:

1. In Home Assistant go to **Settings > Apps** and select **Install app**.
2. In the top-right menu select **Repositories**, add `https://github.com/muratozturkdev/homescape` and close the dialog.
3. Find **Homescape**, install it and start it. Turn on **Show in sidebar**.
4. Open **Homescape** from the sidebar.

The app builds the web page from the repository on first install (this takes a few minutes on a Raspberry Pi). To
install a local build instead (for example while developing):

```bash
npm install
npm run build:app   # builds and copies dist/ to homescape/www/
```

Copy the `homescape/` folder to `/addons/homescape/` on the Home Assistant machine (Samba or SSH app), then check for updates
on the Install app page; the app appears under **Local apps**. With `homescape/www/` present the app uses those files and
does not build anything.

## Option 2: HACS integration

For installations without apps (Container, Core) that have [HACS](https://hacs.xyz):

1. In HACS open the top-right menu, choose **Custom repositories**, add the address of this repository with the type
   **Integration** and close the dialog.
2. Search HACS for **Homescape**, open it and select **Download**.
3. Restart Home Assistant.
4. Go to **Settings > Devices & services > Add integration**, search for **Homescape** and confirm. **Homescape**
   appears in the sidebar.

HACS downloads `homescape.zip` from the latest release: the integration (`custom_components/homescape/`) with the built
web app in its `www/` folder. The integration serves the app at `/homescape_files/` and adds the sidebar panel; removing
the integration removes the panel. Like files in `/config/www`, the app's files are served without authentication, but
your data is only loaded over the authenticated connection.

To build the zip yourself: `npm install && npm run build:hacs` (the file is `dist-hacs/homescape.zip`). Unzip it into
`/config/custom_components/homescape/` and continue with step 3.

## Option 3: files in /config/www and a Webpage dashboard

1. Download `homescape-<version>-www.zip` from the [latest release](https://github.com/muratozturkdev/homescape/releases/latest)
   and unzip it, or build the app yourself: `npm install && npm run build` (the files are in `dist/`).
2. Copy the files (the contents of the zip, or of `dist/`) to `/config/www/homescape/` on the Home Assistant machine, so that
   `/config/www/homescape/index.html` exists. (Create the `www` folder if it is missing and restart Home Assistant once,
   so it starts serving `/local/`.)
3. Open **Settings > Dashboards > Add dashboard > Webpage**, enter `/local/homescape/index.html`, give it a title
   (Homescape) and an icon (`mdi:home-variant-outline`), and save. It appears in the sidebar.

Files under `/config/www` are served without authentication: anyone who can reach your Home Assistant can download the
app's code, but not your data. Your entities, areas and plan are only loaded over the authenticated connection.

## Room sensors

A room gets its temperature and humidity from the sensors in its Home Assistant area and the ones bound to its items:

1. If a temperature or humidity sensor is set for the area in Home Assistant (**Settings > Areas, labels & zones**, edit
   the area), the room uses that one.
2. Otherwise it shows the average of all of them. Hidden and diagnostic entities, like the inside of a smart plug, and
   sensors bound to an item with a climate of its own, like a fridge, are left out.

To choose yourself, select the room in **Edit** and switch the sensors on or off under **Sensors**. Motion and presence
sensors are listed there too: one that is off no longer brings people into the room in the 3D view. **Back to automatic**
undoes your choice. After changing an area in Home Assistant, reload Homescape.

## The device list of a room

Selecting a room in **View** lists its devices. Each device is there once, also when you placed it several times, like one
light drawn as four spots. To take a device off the list, open the Dashboard, choose **Customize** and use the eye button
in its row on the room's card: it is then hidden in both places, and its items stay in the 3D view.

The rooms on the home card and in the bar at the bottom follow the order of the room cards on the Dashboard. To change it,
choose **Customize** there and drag a card by its handle or use its arrows. Until you do, they are in the order in which
they were drawn.

## People who are away

While someone is away, the home card on the right and the **People** card of the Dashboard show the zone they are in
(**Work**, or **Away** outside every zone) and the distance to your home in a straight line. This needs a person in Home
Assistant whose phone reports its location, for example with the Home Assistant app. There is no map, because Homescape
loads nothing from the internet. For the same reason the picture of a person is shown only when Home Assistant serves it,
like one you uploaded under **Settings > People**. To leave someone out, choose **Customize** on the Dashboard and use the
eye button next to their name.

## Browsers

Homescape needs a recent browser: Chrome or Edge 111, Safari 16.4 or Firefox 128 or newer, with WebGL 2 for the 3D view.
On Android the Home Assistant app shows it in **Android System WebView**, which must be as new, and it is often older
than Chrome on the same phone. If Homescape says it could not start there, update Android System WebView (from Google
Play or your phone maker's app store), pick a newer one under **Settings > Developer options > WebView implementation**
where your phone offers it, or open Home Assistant in Chrome and add it to the home screen.

## How the connection works

- **Inside the Home Assistant frontend** (app panel or Webpage dashboard), Homescape runs in a same-origin iframe and uses
  the frontend's connection (`window.parent.hassConnection`). The language follows your Home Assistant profile unless you
  pick another one in Homescape's language menu.
- **Opened directly from Home Assistant's address** (for example `http://homeassistant.local:8123/local/homescape/index.html`
  in a new tab), Homescape signs in through Home Assistant's own login page at that address.
- **Anywhere else** (the development server, your own web server), use the connect dialog in the top right: sign in with
  Home Assistant (OAuth, recommended) or paste a long-lived access token. When the app is served from another origin,
  allow it in Home Assistant's `configuration.yaml`:

  ```yaml
  http:
    cors_allowed_origins:
      - https://homescape.example.com
  ```

  The development server (`npm run dev` with `HA_URL` in `.env.local`) proxies Home Assistant, so no CORS setting is
  needed there.

## Where your data lives

Homescape has no server and no account, and nothing leaves your network. To start from a picture of your home, see
[importing a floor plan](floor-plan-import.md).

| What | Where | Who can see it |
| --- | --- | --- |
| Your homes and plans | Home Assistant, in your user's frontend storage (`/config/.storage/frontend.user_data_<user id>`, key `homescape-plan`) | Your Home Assistant user |
| Previous versions of the plan | The same place, key `homescape-plan-backups` (up to 3) | Your Home Assistant user |
| A working copy and up to 5 replaced versions | This browser's local storage | This browser |
| Floor plan pictures and their drafts | This browser's database (IndexedDB `homescape-floor-plans`) | Everyone who uses Homescape in this browser |
| Your settings (roof, people, room names, street life, sound, units...) | This browser's local storage, and your latest choices in the same place as the plan, key `homescape-settings` | Your Home Assistant user |
| Settings of this device (lite mode, panel, language, connection) | This browser's local storage | This browser |

- **No internet needed.** Homescape makes no requests outside your Home Assistant: no cloud, no account, no tracking.
  Once installed it keeps working on your home network when the internet is down. (Installing or updating the app
  downloads it from GitHub, so that step needs a connection.)
- **Settings follow you to new browsers.** A new computer, or a browser whose data was cleared, starts with your latest
  choices from Home Assistant. A browser where you changed a setting yourself keeps its own choice, so a muted tablet stays
  muted.
- **The app stores nothing.** Updating, stopping or uninstalling the Homescape app, or deleting the files in `/config/www`,
  does not touch your plan.
- **Backups:** Home Assistant backups include your plan, because they include `/config/.storage`. They do not include floor
  plan drafts: [save a project file](floor-plan-import.md#saving-your-work) to keep one.
- **Each Home Assistant user has their own plan.** Someone signing in with another user starts with their own. To share a
  home, sign in with the same user on those devices, or use **Plan history > Download all homes** and open the file in
  **Edit**.
- **The demo connection and the sample home are not saved to Home Assistant.** Edits made there stay in that browser.
- **Removing a Home Assistant user** removes that user's frontend storage, and with it their plan.

### What Homescape does to Home Assistant

It reads states, areas, devices and entities, reads and writes the three storage keys above (plus
`homescape-plan-unreadable` if you choose to replace a plan it cannot read), and calls a service only when you press a
control. It does not change your configuration, entities, dashboards or automations.

### How your plan is protected

- Nothing is written unless the plan in Home Assistant was read first; a failed read changes nothing.
- A plan Homescape cannot read, or one saved by a newer version, is never overwritten. Sync stops and your edits stay on
  that device until you update.
- Only your edits are written. A plan generated automatically never replaces the one in Home Assistant, so a device that
  lost its browser data gets your plan back.
- Before a plan is replaced, a copy is kept. Open the home menu and choose **Plan history** to see the copies, restore one
  or download all homes as a file.
- Plans saved by older versions are upgraded when they load, both from the browser and from Home Assistant.

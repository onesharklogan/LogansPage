# Emberwatch Hunts: TOWN and fighting pits

A browser hunting playtest. It does not modify the separate Hollow Crypt demo.

## Play

The hosted playtest is [Emberwatch Hunts](https://emberwatch-hunts-playtest.onrender.com/). It opens in the shared **TOWN** with a hunter name; rename in the town notice if you like. Two players can go to the same URL, have one post a co-op hunt at the gate, join it from the other window, and start when ready. The instance belongs only to that party. Up to four hunters can join. A separate browser profile or private window is best for testing two clients yourself, since a duplicated tab can inherit a reconnect token.

To run the package locally, install Node 20+, then use `npm ci` and `npm start`, or double-click `Start-Emberwatch-Windows.cmd` on Windows. Open **http://localhost:3030**. The included offline builder `node build-offline.cjs` creates an HTML file for solo or AI Buddy runs without installing a server on the playing machine.

The local server stores profiles in a private `.emberwatch-save` folder by default, while completed offline rewards live in browser storage. Don’t publish local saves. Set `EMBERWATCH_SAVE_DIR` to an empty value to disable disk saves. The free hosted playtest has no durable online storage, so online progress and active pits can reset if the service restarts. No game account is required.

## Hunt, craft, equip

1. Walk through the portal at the right edge of **TOWN** or click **Hunt Gate** to walk there. Choose **The Carrion Rookery** or **The Drowned Belfry**, then solo, AI Buddy, or co-op.
2. In a pit, **WASD** or **arrow keys** move, **left click** swings, and **Shift** dashes with a brief evade window. Right-click ground to move; on touch, tap ground to move and use the swing and dash buttons. Watch the warning zones. Mark a part to break it for a guaranteed drop.
3. Beat four Cave Crows to draw out the Crowned Crow, or take on Bellmaw in the Belfry. Wins pay five souls from that monster and 50 coins, plus 15 coins per broken part. Parts and rare materials are used for advanced pieces.
4. Walk up to Maera Coalhand, the blacksmith in TOWN. A **Rookguard Coat** costs **10 Crow Souls and 100 coins**. Forge a piece, then choose **Equip** from the backpack **Inventory** (I). Three matching pieces activate that set's full effect. Forging does not auto-equip.

Tests: `npm test` covers both combat engines, crafting, reward claims and WebSocket behavior. Artwork and characters are original. Bundled fonts: IM Fell English and IM Fell English SC.

## Optional: test with a second device on trusted home Wi‑Fi

For a private, same-network playtest, replace `192.168.1.25` with the host computer’s actual local IPv4 address. In PowerShell, from the extracted folder:

```powershell
npm ci
$env:HOST = "0.0.0.0"
$env:EMBERWATCH_ORIGIN = "http://192.168.1.25:3030,http://localhost:3030"
npm start
```

Open **http://192.168.1.25:3030** on both devices, substituting the real IP. Allow Node through Windows Firewall only for private networks if Windows asks. This is plain HTTP for a trusted LAN only. Do not forward the port from your router or use this mode on public Wi‑Fi. Stop the server with Ctrl+C after testing. These settings apply to that PowerShell session only.

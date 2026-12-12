# Emberwatch Hunts: Lanterncross

A standalone work-in-progress for Emberwatch's monster hunt loop. It does not modify the published Hollow Crypt dungeon.

## Run on your computer

Requires Node.js 20 or newer. On Windows, extract the ZIP, then double-click `Start-Emberwatch-Windows.cmd` and open the address it prints. The first run installs the WebSocket dependency. Or, from this folder:

```
npm ci
npm start
```

Open **http://localhost:3030**. You can play offline (solo or **AI Buddy**) without joining the online town, or click **Join town**. To test co-op on the same computer, open a separate browser or private/incognito window at the same address, join with a different name, then post a hunt in one window and join it from the other. The host starts the fight. A regular second tab opened by duplicating the first tab may inherit its reconnect token; a separate browser context avoids this.

This package is not publicly hosted. The optional single-file solo edition opens directly and does not include co-op or require Node.js. The default launcher only listens on this computer. A public test would need its own explicitly approved, HTTPS-enabled host (and a production persistence plan). The local single-player forge uses browser storage. For the single-file edition, use the same browser and file location; moving the file or changing browsers can lose access to its save. The normal local server stores online nicknames, inventory, and equipped armor in a private `.emberwatch-save` folder; active hunts do not survive a restart. Check **Remember hunter here** when joining and choose **Resume saved hunter** from this browser later. Treat access to that browser as access to its hunter. Don’t publish the save folder. Set `EMBERWATCH_SAVE_DIR` to a private directory to move it, or set it to an empty value to turn off disk saves. A hosted machine with temporary storage cannot guarantee saves across redeploys. Neither mode needs accounts. No data goes into the original dungeon.

## Hunt loop

* Break important parts first. Briarback’s Barkplate absorbs body hits; its Thorn Crown powers Thorn Rush. Bellmaw’s Bell Crest and Cinder Wing power its big attacks.
* Read the target and beats on the timeline. Quick Slash can interrupt before impact. Gem Pulse buys time without giving up your action. Phase Step evades one direct hit; Brace protects against a sweep.
* Every win gives common materials. A break guarantees its part; otherwise each unbroken part has a 14% fallback chance. The rare roll is 8% with no parts broken, 15% with one, and 22% with both. After three wins in a row without the rare, the next win awards it if it does not roll normally.
* Select **Track recipe** at the forge to see a missing part on the board and preselect that target in battle. The reward screen names base salvage, guaranteed breaks, bonus drops, and the rare guarantee, then links back to your recipe. Moth tries to break the tracked part before finishing the hunt.
* At the forge, preview either complete armor set without changing your loadout, then craft and wear a crown, chestpiece, and mantle. The Thornbound full set adds HP and strengthens Brace. Bellforged speeds up Breakstrike, increases damage to parts, and strengthens Gem Pulse. You can mix pieces, but full set boosts require all three matching.
* The village supports arrow keys/WASD and click or tap on the road. In a hunt, tap its marked silhouette or use the part buttons to target a break. Skill buttons or number keys 1–5 map to the five shown commands. AI Buddy is optional and takes its own turns.

Tests: `npm test` covers combat, loot, crafting, and WebSocket behavior. Preview artwork and characters are original. The bundled open-font files are IM Fell English and IM Fell English SC.

## Optional: test with a second device on trusted home Wi‑Fi

For a private, same-network playtest, replace `192.168.1.25` with the host computer’s actual local IPv4 address. In PowerShell, from the extracted folder:

```powershell
npm ci
$env:HOST = "0.0.0.0"
$env:EMBERWATCH_ORIGIN = "http://192.168.1.25:3030,http://localhost:3030"
npm start
```

Open **http://192.168.1.25:3030** on both devices, substituting the real IP. Allow Node through Windows Firewall only for private networks if Windows asks. This is plain HTTP for a trusted LAN only. Do not forward the port from your router or use this mode on public Wi‑Fi. Stop the server with Ctrl+C after testing. These settings apply to that PowerShell session only.

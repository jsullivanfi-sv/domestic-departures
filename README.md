# Domestic Departures

A split-flap departures board for the living-room TV. Open the site and press **Start the show**.

Jokes live near the middle of `index.html`, under "the comedy: edit freely".

## Post from a phone

Open the site on the phone and on the TV, choose **Family code** on each and enter the same four or five random words. Messages are encrypted with that code and passed along by free public MQTT brokers (HiveMQ, EMQX and Mosquitto), which see only scrambled text. Anyone with the code can read and post.

## Unlock the TV without typing

The TV shows a QR code. Scan it with a phone, enter the family code there, and the phone sends it to the TV, sealed so only that TV can read it.

## Connect real calendars (optional)

The site is public, so calendar entries are encrypted before they are published. Add these under Settings > Secrets and variables > Actions:

| Secret | What to put in it |
| --- | --- |
| `CALENDARS` | One private iCal link per line. Start a line with `everything` to show all of it, or `highlights` for travel, meals out, tickets and sport only |
| `BOARD_CODE` | The family code: at least 16 characters, ideally four or five random words |
| `NAMES` | Optional. `Words in the calendar = Words on the board`, one per line |
| `TITLE`, `CAT` | Optional. The board's name and the cat's name |

Then run **Update the board** from the Actions tab. It refreshes about once an hour. On the TV, choose **Family code** and enter it once.

GitHub pauses scheduled updates after 60 days without a commit. If that happens, re-enable the workflow in the Actions tab.

# Pin Kings for iPhone

This folder turns the web game in `../games/bowling` into an iPhone and iPad app.
It uses [Capacitor](https://capacitorjs.com), which puts the game inside a native
app shell. The game code is not duplicated here: it is copied in at build time.

You do not need a Mac. GitHub builds the app on one of its Macs
(`.github/workflows/ios.yml`).

## What is already done

- The Xcode project (`ios/App`), set to landscape only, full screen, status bar hidden.
- The app icon and launch image, drawn in code like the rest of the art.
- A script that copies only the files the game needs into the app (about 1.1 MB).
- A GitHub workflow with two jobs:
  - **Build for the simulator**: compiles the app, unsigned. It runs when this
    folder changes.
  - **Sign and upload to TestFlight**: runs when you push a tag that starts with
    `ios-`, or when you press Run workflow on the Actions tab and tick the upload box. It needs the Apple secrets below.
- Seven App Store screenshots in `store/`, sized for the 6.9-inch iPhone
  (2868 x 1320).

## What only you can do

Apple ties an app to a person or company, so these steps need your account.

1. **Join the Apple Developer Program** at developer.apple.com/programs.
   It costs 99 USD per year and approval can take a day or two.
2. **Pick a bundle ID.** This is the app's permanent internal name, written
   backwards like a web address. This app uses `com.rhinoforge.pinkings`.
   Register it at developer.apple.com/account under
   Certificates, IDs & Profiles > Identifiers > + > App IDs > App.
3. **Create the app record** at appstoreconnect.apple.com: Apps > + > New App.
   Choose iOS, a name, your bundle ID, and any SKU (for example `pinkings1`).
   App names must be unique across the store. If "Pin Kings" is taken, pick a
   variant such as "Pin Kings: League Night". The name on the home screen can
   stay "Pin Kings".
4. **Create an API key** so GitHub can sign and upload for you. In App Store
   Connect: Users and Access > Integrations > App Store Connect API > Team Keys > +.
   Give it the **Admin** role. Download the `.p8` file (you can only download it
   once) and note the **Key ID** and the **Issuer ID** shown on that page.
5. **Find your Team ID** at developer.apple.com/account under Membership details.
6. **Add five secrets to this GitHub repository** (`pin-kings`, not the old `games` one): Settings > Secrets and variables >
   Actions > New repository secret.

   | Name | Value |
   | --- | --- |
   | `APPLE_TEAM_ID` | the 10-character Team ID |
   | `IOS_BUNDLE_ID` | `com.rhinoforge.pinkings` |
   | `ASC_KEY_ID` | the Key ID from step 4 |
   | `ASC_ISSUER_ID` | the Issuer ID from step 4 |
   | `ASC_KEY_P8` | the whole text of the `.p8` file, including the BEGIN and END lines |

7. **Start a build.** On GitHub: Releases > Draft a new release > Choose a tag >
   type `ios-1.0.0` > Create new tag, target `main` > Publish.
   The "iOS app" workflow under the Actions tab does the rest (about 15 minutes).
8. **Test it.** The build appears in App Store Connect under TestFlight after
   Apple finishes processing it. Install the TestFlight app on your iPhone and
   play the whole thing there before you submit.
9. **Fill in the store page and submit.** In App Store Connect: upload the
   screenshots from `store/`, write the description, set the price, answer the
   age rating questions, and under App Privacy choose **Data Not Collected**
   (the game stores its save on the device only and has no accounts, ads or
   analytics). Then add the TestFlight build to the version and press
   Submit for Review.

## Game Center awards

The game has 35 awards (`../games/bowling/achievements.js`). In a browser they
show as pop-ups and on the Awards page of the journal. In the iPhone app they are
also sent to Game Center, with a badge picture for each (`gamecenter/badges`).

Game Center only accepts awards that exist in App Store Connect under the same
IDs. `gamecenter/setup.mjs` enters them for you, using the same API key as the
upload:

1. On GitHub: Actions > iOS app > Run workflow. Set **Game Center awards in App
   Store Connect** to `preview` and run it. The log lists what it would create.
2. Run it again with `apply`. It turns Game Center on for the app and creates
   each award with its title, descriptions, points and badge. It can be run
   again at any time; it only adds what is missing.
3. Upload a new build (a new `ios-` tag). On the iPhone, sign in under
   Settings > Game Center, then play. Awards work in TestFlight builds before
   Apple has reviewed them.
4. When you submit the app for review, add the awards to the submission: on the
   app's version page in App Store Connect, find the Game Center section, tick
   it, and add the achievements. Apple reviews them with the app.

After an award is live on the App Store, its ID and points are fixed and it can
no longer be deleted, so settle the list before the first public release.

To add an award later: add a line to `achievements.js`, run
`node gamecenter/make-badges.mjs` to draw its badge, and run the workflow with
`apply` again. Game Center allows 100 awards and 1,000 points; 900 are used.

## What is verified and what is not

- **Verified:** the web bundle script, `cap sync`, and the unsigned simulator
  build on a GitHub Mac. Check the latest "iOS app" run in the Actions tab.
- **Verified:** the signing and upload job. Its first build reached App Store
  Connect on 23 December 2026. It runs on macOS 26 with Xcode 26, which Apple
  requires for uploads.
- **Verified:** the Game Center plugin compiles, and the signed app carries the
  Game Center entitlement (signing check on 23 December 2026, nothing uploaded).
  The setup script's preview ran against App Store Connect and found the app.
- **Not verified:** Game Center on a real iPhone. Signing in, the award banners
  and the Game Center page need a look through TestFlight, after the awards
  exist in App Store Connect.
- **Not verified:** how the game feels on a real iPhone. It was tested in a
  desktop browser at phone sizes with touch input. Sound, performance of the 3D
  lane, and the notch area need a look on the device through TestFlight.

## Things to know before you submit

- **Name and trademark.** Search the App Store and a trademark database for
  "Pin Kings" before you commit to it.
- **Art and code are original.** Every sprite, icon and screen is drawn by code
  in this repository. The app ships two fonts, Pixelify Sans and Press Start 2P,
  both under the SIL Open Font License; their licence files are included in
  `games/bowling/px/fonts`. It also ships three.js and cannon.js (MIT licence).
- **Old uploaded art is not in the app.** `games/bowling/assets` still holds the
  character models and portraits uploaded earlier. The game no longer loads them
  and the app bundle leaves them out. They can be deleted from the repository
  whenever you like.
- **Updates.** Each new upload needs a new tag (`ios-1.0.1`, `ios-1.1.0`, ...).
  The build number is set automatically. To change the version shown in the
  store, edit `MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj`.

## If you ever do have a Mac

```
cd pinkings-ios
npm install          # needs Node 24 or newer
npm run sync         # copies the game in and updates the Xcode project
npm run open         # opens Xcode; press Run to try it in the simulator
```

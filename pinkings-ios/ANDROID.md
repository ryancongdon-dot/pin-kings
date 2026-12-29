# Pin Kings for Android

The Android app is the same game as the iPhone app, wrapped by the same tool
(Capacitor 9). It lives in `pinkings-ios/android`. GitHub builds it on a Linux
machine; you do not need Android Studio.

| | |
| --- | --- |
| Package name | `com.rhinoforge.pinkings` (permanent once uploaded to Google Play) |
| Targets | Android 16 (API 36), the level Google Play requires |
| Runs on | Android 8.0 and newer |
| Permissions | Internet only, which Android's web view needs to show the bundled game. The game makes no network requests. |

## What is different from the iPhone app

- **Game Center is not there.** It is Apple's. The 35 awards still work inside
  the game (pop-ups and the Awards page of the journal); the Game Center button
  is not shown. Google Play Games achievements are not set up.
- **Back button.** It closes the open window or list, moves a conversation on,
  asks before leaving a game or a shift, opens the menu in the alley, and leaves
  the app only from the title screen.
- **Sound** stops when the app leaves the screen and returns with it.

The app has no push notifications, watch app, purchases, ads, accounts or
analytics on either platform, so nothing else had to be hidden.

## Build it

Actions tab > **Android app** > **Run workflow**. About 5 minutes. The finished
`.aab` is under **Artifacts** at the bottom of the run's page. Each build gets
the next version code by itself.

The build needs two secrets (Settings > Secrets and variables > Actions):

| Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | your upload key file, turned into text (step 3 below) |
| `ANDROID_KEYSTORE_PASSWORD` | the password you chose for it |

## Make the upload key (once, on your own PC)

The upload key proves a build comes from you. It is made on your computer and
never goes into this repository. Google keeps the real app signing key (Play
App Signing), so if this upload key is ever lost, Google can replace it.

1. Install Java. Open **PowerShell** from the Start menu, paste this and press Enter:

   ```
   winget install --id EclipseAdoptium.Temurin.21.JDK -e
   ```

   Close PowerShell and open it again.

2. Make the key. Paste this as one line. It asks for a new password twice;
   nothing shows while you type. Use letters and numbers, at least 6.

   ```
   keytool -genkeypair -v -keystore "$HOME\Documents\rhinoforge-upload.jks" -storetype PKCS12 -alias upload -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Rhino Forge"
   ```

   The key is now the file `rhinoforge-upload.jks` in your Documents folder.

3. Copy the key as text for GitHub. Paste this; it puts the text on your clipboard:

   ```
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\Documents\rhinoforge-upload.jks")) | Set-Clipboard
   ```

4. Add it to GitHub: this repository > Settings > Secrets and variables >
   Actions > New repository secret. Name `ANDROID_KEYSTORE_BASE64`, paste into
   Secret, Add secret. Then add a second one named `ANDROID_KEYSTORE_PASSWORD`
   with the password from step 2.

5. Back it up. Copy `rhinoforge-upload.jks` to a USB stick or a private cloud
   folder, and save the password in a password manager. Never email it, post
   it, or add it to this repository.

## How it is put together

- `android/app/src/main/java/.../MainActivity.java`: full screen, the camera
  cutout, the Back button, and telling the game when the app is paused.
- `android-web/android.js`: the game's side of Back and sound. It is added to
  the pages only by `npm run sync:android`, so the web game and the iPhone app
  never load it.
- `android/app/build.gradle`: reads the version and the signing key from
  environment variables set by the workflow.
- `android/test/emulator-test.mjs`: starts the app on an emulator and checks
  Back, full screen, screen sizes, sound, orientation and the save.
- Icons and the launch image in `android/app/src/main/res` are scaled from
  `games/bowling/icons/icon-1024.png`.

If you ever have Android Studio: `npm install`, `npm run sync:android`, then
open the `android` folder.

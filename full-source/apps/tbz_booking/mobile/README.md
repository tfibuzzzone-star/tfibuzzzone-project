# TBZ Cinema mobile preview

This Expo / React Native project is the first native TBZ app. It bundles the WordPress theatre directory for offline search by city, name or postcode and supports filtering by Andhra Pradesh or Telangana. Venue details identify provisional listings. The separate demo borrows the WordPress fictional show and layout data and exercises native seat selection, holds, expiry, and confirmation.

The device demo operates in memory. Restarting resets the local session. The shared staging demo uses the same fictional shows and seats as an unpublished WordPress booking page.

## View from your seat

App 0.3.0 adds **View from your seat** after you select a seat in either demo. Select at least two seats to compare them, and use the seat buttons to change each view. The images represent the Ruby and Amber fictional auditoriums and work offline. Venue-specific views require operator measurements and layout evidence.

## Shared staging demo

1. Install WordPress plugin 0.7.6 or later on authorized Hostinger staging and complete the [proxy and pairing setup](../wordpress-handoff/TESTING.md#shared-mobile-staging). In WordPress open **Tools → TBZ Mobile Preview**, enter booking draft page `6` and create a pairing key.
2. In the app open **Demo checkout → Connect to shared staging**. Enter the pairing key and your HTTPS staging browser login. The app keeps these details in memory for the session. A pairing key lasts up to 45 minutes. A new key or revocation takes effect on the next request.
3. Hold a seat in the app and check the same show on the WordPress draft. Confirm in the app and refresh the browser. A confirmed seat should stay booked. Use the browser's staging administrator reset for each repeat test.
4. Shared checkout refreshes when the app returns to the foreground, when you switch back to the checkout tab, and when a hold reaches zero. You can also choose **Refresh shared availability**. If staging has no result after an interrupted hold request, **Retry the same test hold** uses the same seats and attempt key. A confirmation reference remains visible after a refresh. Leaving the shared demo discards the local hold key and any unconfirmed hold expires on the server.

The shared demo uses fictional inventory and issues rehearsal references without a payment flow.

## Native operator checkout on staging

WordPress 0.7.11 and native app 0.4.0 add a private checkout for an assigned operator show. On authorized Hostinger staging, an administrator pins the operator's approved chart and saves the test allocation. The administrator assigns a separate WordPress subscriber for checkout and a separate operator for the box office. Use the existing [Caddy staging settings](../wordpress-handoff/TESTING.md#shared-mobile-staging).

1. As the assigned tester, open **TBZ Test Checkout** in WordPress and choose **Create pilot pairing**. Enter the code and the HTTPS staging browser login in **Demo checkout → Connect to pilot checkout** in the app. Pairing lasts up to 45 minutes. Creating a replacement, revoking the pairing or revoking the show assignment ends access on the next request. In the same app session, enter a replacement for the original account and show to resume an existing hold.
2. Check that the film, IST start time, venue, screen, seat labels and price match the operator's allocation. Hold or release seats and check availability in the browser. A phone and browser share the same staging inventory.
3. Use **Prepare Razorpay test payment**, open the hosted Test Mode page and return to the same app session to verify the payment. If the response is interrupted, refresh the same attempt or verify the same payment. An expired hold cannot issue a ticket. For an unresolved payment, record the reference and follow the [staging recovery walkthrough](../wordpress-handoff/TBZ-Operator-Pilot-Intake.md#recover-a-razorpay-test-payment).
4. Give the confirmed TBZ reference to the assigned box-office operator. Compare the seat labels and current payment status. Record the real sandbox result separately from the local provider fixture. Keep pairing codes, credentials and hold keys private. The app keeps checkout state in memory for the test session. If it closes, ask the staging administrator to reconcile the payment.

## Run and check

From `mobile/`, use Node 24 with npm.

```sh
npm ci
npm test
npm run typecheck
npm run start
```

Use Expo Go compatible with SDK 58 or a compatible build for the device. The scripts generate the bundled directory, fictional show data and film art from the existing WordPress sources. Regenerating these files does not change the source directory.

```sh
EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 npm run export:native
```

That command exports iOS and Android JavaScript bundles.

The repository includes 72 WebP seat perspectives for the two fictional auditoriums. They use the same perspective renderer and layout data as the WordPress preview. Normal app builds use the checked-in assets. When the renderer or layouts change, regenerate the frames with the Playwright and Chromium setup used by the WordPress integration tests.

```sh
CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run render:seat-views
```

## Build the Android device preview

The [private Android 0.3.0 APK](https://github.com/tfibuzzzone-star/tbz_booking/blob/c0c85b36eab8d25751bcd0a4e74071a156600060/TBZ-Cinema-Android-Preview-0.3.0.apk) includes the seat perspectives and two-seat comparison in both demos. Its SHA-256 is `3c37e1016d7ebc81f2515251e3e0f01b279bb5ffb832eabc189f0c2a9af2ff38`.

Use Linux or macOS with Node 24, JDK 21, and an Android SDK with platform 37.0, build tools 37.0.0, and NDK 27.1.12297006. Set `ANDROID_HOME` to that SDK and run from `mobile/`.

```sh
npm ci
EXPO_NO_TELEMETRY=1 npm run build:android-preview
```

The generated APK is `android/app/build/outputs/apk/release/app-release.apk`. The release variant bundles JavaScript so the device can run the app independently of Metro. Expo signs this preview with its generated debug keystore. Its app ID is `com.tfibuzzzone.cinema.preview` and the minimum OS is Android 7.0. Use this artifact for private device testing. Store distribution requires a separately signed build.

With Android platform-tools and an authorized test device connected, verify and install the APK.

```sh
apk=android/app/build/outputs/apk/release/app-release.apk
"$ANDROID_HOME/build-tools/37.0.0/apksigner" verify --verbose "$apk"
adb install -r "$apk"
```

## Device acceptance

Record the source commit, artifact checksum, device model, OS version, and result for each check. Run on an installed Android build with TalkBack and on an installed iOS build with VoiceOver.

1. Launch in airplane mode. Open Theatres, search by name, city and postal code, and switch between Andhra Pradesh and Telangana. Open a listing and confirm it shows the source status. Check Android hardware Back returns from venue details to the directory with the search intact.
2. Open Demo checkout on a phone in portrait with large system text. Scroll to both sides of the seat map. Confirm labels, available and unavailable states, selection state, and the price are announced. Select seats and switch showtimes to check each show keeps its own availability.
3. Open **View from your seat** after selecting one seat. Check that the scene and accessible label match the seat. Select a second seat in another row and compare the two views. Check the image bounds on a narrow phone, switch shows and confirm the new view belongs to the correct screen. Repeat in the shared staging demo.
4. Hold seats, release them, and book them again. During another hold, background the app beyond the hold deadline and reopen it to confirm the seats become available. A confirmation after expiry should fail.
5. Confirm a booking, check that its seats are unavailable for the same show, and use **Reset device demo seats**. Confirm the seats return to their original availability. Repeat at least 20 times without exhausting the test inventory. Verify a cold restart begins with the original demo inventory.

Physical device acceptance and a separately signed iOS build are pending. These checks cover the offline preview. Shared seat inventory, provider reconciliation and operator ticket scanning belong to staging pilot acceptance.

### Shared checkout recovery on a phone

On the paired staging demo, confirm a seat in the browser while the app is on another tab. Return to checkout and verify the seat is unavailable. Take a hold in the app, background it until the countdown expires, then reopen it and verify the server releases the seat. Interrupt a test hold request and reconnect. Verify that refresh either recovers the active hold or offers a retry for the same selection. After confirmation, background and reopen the app and check that the reference is still displayed.

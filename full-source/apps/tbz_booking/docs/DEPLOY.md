# Put the booking demo on a WordPress staging site

You need a working WordPress 6.2 or later installation, PHP 7.4 or later, HTTPS, a WordPress database that allows the plugin to create its demo table, permission to install plugins and permission to publish a page. The host must allow the WordPress REST API. Use a staging site or a separate test site so visitors to the main TFI Buzz Zone website are unaffected.

## 1. Open the intended site

On Hostinger, open **Websites**, select the staging site's **WP Admin**, and sign in. Check the domain at the top of the dashboard. If the hosting account has no WordPress site yet, create a new WordPress site on an unused test domain or subdomain. Leave the existing production installation in place. Take a current file and database backup or staging snapshot and note the recovery point.

## 2. Download the plugin ZIP

Open [tbz-booking.zip](../dist/tbz-booking.zip) on GitHub and click **Download raw file**. Keep this ZIP intact and go to step 3.

### Optional packaging from source

On this repository's home page, select **Code → Download ZIP**. Extract the download on your computer. Inside the extracted project, find the folder called **tbz-booking**. Compress that folder as a ZIP file. On Windows, right-click the folder and select **Compress to ZIP file**. On macOS, Control-click the folder and select **Compress “tbz-booking”**.

Open the new ZIP once to check its structure. The top level should contain `tbz-booking/`; inside that folder you should see `tbz-booking.php` and `assets/`. The repository download also contains guides, so the complete GitHub source ZIP is the wrong package to use for this step.

## 3. Activate the plugin

In WordPress, open **Plugins → Add New Plugin → Upload Plugin**. Choose the plugin ZIP, click **Install Now**, then **Activate Plugin**. The plugin should appear as active in the installed plugins list.

## 4. Publish the staging page

Open **Pages → Add New Page**, name it **TBZ Booking**, add a **Shortcode** block with the plus button, and enter `[tbz_booking]`. Publish the page and choose **View Page**. Open the same URL in a private window to test it as a customer.

## 5. Run the visitor checks

| Action | Expected observation |
| --- | --- |
| Open the staging URL on a phone | The page offers sample show information and makes the demo status clear. |
| Choose a show and an available seat | The selected seat and cost are understandable before confirmation. |
| Hold a seat in window A. In a separate private session B, reopen the same show. | B cannot successfully hold that seat while A's hold remains active. |
| Complete the booking in A and refresh the seat map in B | A receives a demo reference. B cannot book that seat. |
| Hold a different seat and let the timer expire | A fresh session can reserve that seat again. |
| Use a keyboard from show selection through confirmation | Focus is visible, controls have meaningful names, and availability can be understood without relying only on colour. |

Record the exact revision, page URL, device, date, elapsed setup time, results and any errors in the release record. Repeating these steps on a fresh installation is how to verify the one-hour setup goal. A booking reference from this demo cannot be redeemed at a cinema.

## Troubleshooting and rollback

- **WordPress cannot find a valid plugin.** Open the ZIP and check the folder structure from step 2.
- **The page shows the shortcode as text.** Check plugin activation, shortcode spelling and the block type.
- **Shows do not load.** Check the host's REST API access and the browser's Network tab for failed requests. Exclude the booking page and `tbz/v1` REST responses from full-page, REST and CDN caching. Reopen in a private window.
- **Activation or database setup fails.** Check the host's PHP error log and database privileges. Confirm the database user can create and update the demo table before repeating activation.
- **Remove the demo from visitors.** Move the staging page to draft and deactivate TBZ Booking under **Plugins**. If an update caused the issue, restore the preceding plugin version. Database restoration on a shared site can erase newer changes; use an isolated staging restore when investigating.
- **Dashboard unavailable.** Rename the `wp-content/plugins/tbz-booking` directory using the host's file manager, then reopen WordPress Admin and check its error log.

Official guides include [Hostinger WordPress dashboard](https://www.hostinger.com/support/5609910-how-to-use-the-wordpress-overview-in-hostinger-dashboard-at-hostinger/) · [Upload a WordPress plugin](https://www.hostinger.com/tutorials/how-to-install-wordpress-plugins/) · [WordPress Shortcode block](https://wordpress.org/documentation/article/shortcode-block/).

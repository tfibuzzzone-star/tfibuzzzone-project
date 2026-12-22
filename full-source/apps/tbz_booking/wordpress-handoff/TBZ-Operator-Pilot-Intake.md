# TBZ theatre operator pilot

Use one screen and one test show to verify the entire flow before opening ticket sales.

## Information to request from the operator

- Confirm the cinema’s current operating status, trading name, street address, locality, district and six-digit postal PIN. For Ravi Theatre, refer to CBC record TH20140009790 and the District listing for Ravi A/C 4K Laser Dolby Atmos in Maria Puram, Kadapa, 516001. The government directory’s 464 seats are a historical lead to verify. [Central Bureau of Communication directory](https://cbcindia.gov.in/hi/digital_cinema/), [District’s Ravi Theatre listing](https://www.district.in/movies/ravi-theatre-kadapa-CD1060495)
- Provide the current list of screens, the box-office identifier and licensed capacity of each, and the effective date of each layout.
- Send the original box-office seating chart or a seat export for the pilot screen. Include the screen position, sections, row order, exact printed seat labels, aisles and gaps, seat types, wheelchair spaces, and blocked positions.
- Identify the booking or point-of-sale provider. Provide a technical contact and either sandbox documentation for holds, confirmation and release, or the terms of an exclusive test-seat allocation. For shared inventory, include the test hold deadline and operator confirmation and cancellation references.
- Provide one test show ID, India Standard Time showtime, prices, ticket format and the contact who can confirm the booking and reconcile payments.

Keep the original chart and its date beside the structured copy. Use the [seat-layout CSV template](TBZ-Seat-Layout-Template.csv), with one row for each physical seat, wheelchair space or marked gap. Include the screen orientation in the original chart. Record section, row and group order from the screen toward the back and from left to right as seen on the customer’s map. Use position for the horizontal coordinate within a row. Start a new group after an aisle. Leave the seat label empty for a gap. Preserve the exact printed label for a seat or wheelchair space. Supported kinds are standard, premium, recliner, companion, wheelchair and gap. Use yes or no for aisle_before_row.

## Before a live pilot

- In [Hostinger staging → Tools → TBZ Seating Charts](https://staging.tfibuzzzone.com/wp-admin/tools.php?page=tbz-seating-charts), import the CSV using the operator’s stable screen ID, the effective date and the source reference. The original CSV is available to administrators for review.
- Compare the import with the chart row by row. Record the person who approved it and the date. Compare licensed capacity, mapped seats and wheelchair spaces as separate values.
- On the approved operator chart, save a pilot show draft with the operator’s show reference and local showtime. TBZ retains the exact dated chart on the show. Pilot show drafts have sales disabled.
- Open the pilot show’s checkout rehearsal. Record the operator’s agreed test allocation reference, select its seats, and exercise the hold, release and confirmation flow. Rehearsal confirmations run inside TBZ and have no admission value. Compare the selected seats against the operator’s chart before attempting an integrated test with the box office.
- Confirm the payment provider and its test environment. Run the operator and payment flows together for successful, expired, failed, late and repeated requests.
- Match the same seat labels and references in TBZ and the operator’s box office. Publish ticket sales only for the verified screen and agreed allocation.

## First outreach in Kadapa

Ravi Theatre remains the first candidate in the directory. Mukta A2 Cinemas at RSR Square Mall is another candidate. Mukta Arts reported opening two Kadapa screens in October 2023. Ask the cinema to confirm its current roster and identify the manager responsible for box-office integrations. Mukta Arts lists its corporate switchboard at +91 22 3364 9400. [Opening announcement](https://nsearchives.nseindia.com/corporate/MUKTAARTS_19102023173705_MAL_Screen_Opening_Kadapa_19102023_Signed.pdf) · [Mukta Arts contact page](https://www.muktaarts.com/Contact/contactus.php)

**Suggested message for the cinema manager**

> Hello, I’m with TFI Buzz Zone. We’re building a cinema booking service and would like to discuss a private test with your Kadapa cinema. We’d like to start with one screen and one test show with public ticket sales disabled.
>
> Could you connect us with the manager who handles box-office systems or ticketing partnerships? On a short call we can confirm which screen to use, how to obtain its current seating chart and licensed capacity, and whether your team can provide a test environment or reserve a small block of seats for the rehearsal. We would also agree on how your box office will verify the resulting test ticket.

## Payment sandbox candidate

Razorpay is one option to evaluate for the pilot. Its Test Mode can send signed payment events to an HTTPS staging endpoint. Confirm the provider with the merchant and operator before integrating. Test payment success, failure, repeated and out-of-order events, late payment after a hold expires, and refunds. Match the payment record to the operator’s confirmation and final ticket. [Razorpay webhook testing documentation](https://razorpay.com/docs/webhooks/validate-test)

## Optional screen-view measurements

Attach a JSON file to the operator chart import in **Tools → TBZ Seating Charts**. Use metres and the same height datum throughout, such as the floor at the screen. The screen lies on the zero-distance plane. From the audience looking towards the screen, positive `x_m` is to the right of screen centre. Measure `distance_m` perpendicular to that plane and record seated eye height from the same datum as `bottom_m`. The section, row and position numbers must match the chart CSV. Supply measurements for the allocated pilot seats first.

```json
{
  "source": "Operator measurement sheet and date",
  "screen": { "width_m": 12, "height_m": 5, "bottom_m": 2 },
  "seats": [
    {
      "section_order": 1,
      "row_order": 1,
      "position": 1,
      "x_m": -1,
      "distance_m": 10,
      "eye_height_m": 1.2
    }
  ]
}
```

The numbers above are an example. Before approving the layout, compare the actual measurements with the operator's source. Measurements are preserved with that layout version. A private checkout rehearsal can show the estimated screen position, angle and distance for an allocated seat with measurements. The estimate shows screen geometry. A verified auditorium model would also need reference photos, tiers and obstruction measurements.

## Checkout and ticket rehearsal

After saving an operator test allocation, hold one or more allocated seats. In **Simulated payment**, confirm the displayed INR test total and try Declined or Pending. Each outcome leaves the hold active and issues no reference. Approve the simulated payment before the hold expires and copy the resulting TBZ test reference. In **Verify a rehearsal ticket**, check the reference against the same show and seats. A verification result confirms TBZ's rehearsal record only and has no admission value.

For the external pilot, obtain payment sandbox access and agree how the operator's box office verifies a test ticket. Exercise a successful capture, declined payment, pending result, duplicate notification, payment after hold expiry, and refund. Record the provider payment identifier and the operator's verified ticket identifier separately. [Razorpay testing guide](https://razorpay.com/blog/payment-gateway-testing/)

## Razorpay hosted Test Mode on staging

Version 0.7.4 optionally uses Razorpay Test Mode for the administrator rehearsal. Set `TBZ_RAZORPAY_TEST_KEY_ID` and `TBZ_RAZORPAY_TEST_KEY_SECRET` in the staging WordPress container's private server configuration. The site must declare `WP_ENVIRONMENT_TYPE=staging`, and only a key ID beginning with `rzp_test_` enables the gateway. Keep key values in the hosting secret store or a restricted server environment file outside Git. Recreate the WordPress container with the environment variables while preserving its existing volume and database.

Create a test seat hold, choose **Prepare Razorpay test payment**, and complete the provider's hosted Test Mode checkout with its published test credentials. Return to TBZ and choose **Verify Razorpay test payment** before the hold expires. TBZ checks the link and captured payment on the server, including amount, currency and refund state, before confirming a rehearsal ticket. Razorpay can keep its hosted test link open longer than the seat hold. A capture reported after the seat hold ends is flagged for review in the provider dashboard. To start a fresh hold after releasing seats with an unused link, cancel the unpaid link in Razorpay Test Mode and verify its cancelled status in TBZ. The link integration uses manual verification during the private pilot. A production path still requires automatic reconciliation, operator ticket confirmation and applicable approvals.

[Payment Links API](https://razorpay.com/docs/api/payments/payment-links/) · [Razorpay payment testing](https://razorpay.com/blog/payment-gateway-testing/)

Version 0.7.5 attaches the Razorpay payment ID to a newly verified test booking. **Verify test ticket** checks that payment's current status in Test Mode. A partial refund, full refund or unavailable provider blocks payment verification. The seat remains booked for the rehearsal. Use the Razorpay Test Mode dashboard to initiate a test refund, then verify the same reference again in TBZ. Legacy and simulated tickets can be looked up for their show and seats. The result identifies tickets that have no linked Razorpay payment. [Fetch a payment with ID](https://razorpay.com/docs/api/payments/fetch-with-id/)

## Operator box-office verification on staging

Version 0.7.7 adds a separate staging dashboard for the operator who checks a rehearsal ticket. Create a WordPress subscriber account for the authorized operator through staging WordPress. Keep its credentials outside Git and chat.

1. As a staging administrator, open the operator-approved layout and its checkout rehearsal. Save the approved test-seat allocation. Under **Box-office access**, enter the operator's WordPress username and choose **Assign operator**. The account can verify one assigned show at a time.
2. Using Test Mode, complete an allocated-seat hold and payment. Send the operator the TBZ rehearsal reference through the agreed private pilot channel. Ask the operator to open **TBZ Box Office** and choose **Verify and record test ticket**. The screen shows the show, seat labels, and whether Razorpay confirmed a linked test capture.
3. Under **Recent box-office checks** on the rehearsal, match the reference, the operator account and the first check timestamp. A repeat check preserves this record. A later refund blocks current verification while the historical record remains available. Simulated tickets display **No linked Razorpay test payment**.
4. Use **Revoke operator** when the rehearsal ends. The test reference has no admission value.

## Recover a Razorpay test payment

Version 0.7.8 saves the provider reference before it requests a hosted test link. If the original checkout browser closes, an administrator can open the same pilot show, select the reference under **Recover a test payment**, and choose **Reconcile test payment**. A valid capture on an active hold confirms the original seats. Repeating the check returns the same ticket. If the hold ended, review the provider reference in the Razorpay Test Mode dashboard for a refund. Partial and full refunds issue no new ticket.

Payment links prepared before 0.7.8 are available to the original checkout while its hold key remains in that browser session. The recovery panel lists recent references saved by 0.7.8. Only staging with Razorpay Test Mode configured can use this workflow.

Version 0.7.9 also lets an administrator request a full Test Mode refund for a captured payment on an expired or released hold that issued no ticket. In the recovery panel, select the reference, check the confirmation box, and choose **Request full test refund**. If the response is interrupted, use the same reference to retry. TBZ sends the same amount and idempotency key each time and shows the provider's returned refund status. Partial refunds and refunds for confirmed tickets remain in the Razorpay Test Mode dashboard. [Razorpay idempotent normal refunds](https://hdfcbank-collectnow-docs.razorpay.com/api/refunds/normal-refunds-idempotent/)

## Customer checkout on staging

1. In the existing checkout rehearsal, save the operator-approved seat allocation. Create a separate WordPress subscriber for the person testing customer checkout. Keep the operator's box-office account separate.
2. Under **Customer checkout access**, enter the subscriber's WordPress username and select **Assign checkout tester**. Share the address from **Open the customer checkout address** with the tester through the agreed private channel.
3. The tester signs into WordPress on staging and opens **TBZ Test Checkout**. They confirm the film, screen and date, choose allocated seats and place a hold. With Razorpay Test Mode configured, they use the hosted test link and verify the capture before the hold expires.
4. The tester gives the reference from the receipt to the assigned operator. The operator records their verification in **TBZ Box Office**. The receipt stays available after refreshing the same browser tab. **Start another test booking** clears that receipt from the tab and preserves the confirmed seats.
5. The administrator records the result and revokes the customer assignment after the pilot. Confirm that the tester loses access to the page and checkout endpoint. Keep login credentials, hold keys and OTPs out of the evidence.

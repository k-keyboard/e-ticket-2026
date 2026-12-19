# Checkout inventory reservations

Each Checkout holds one unit of sellable `tickets.stock_quantity`. A hold and the stock decrement commit together before Stripe gets a Checkout Session request. The app sends the Checkout URL only after storing the Stripe session ID. A paid session consumes its hold in the existing order transaction rather than decrementing stock a second time.

An open Checkout has roughly 35 minutes to complete. Closing the tab or returning through the cancel URL does not release the unit. Once Checkout has completed with payment pending, the unit stays held until a terminal payment result. The expiry/failure webhook re-reads the session and PaymentIntent before releasing stock. Do not return attached stock based on the local expiry timestamp alone.

## Before enabling sales

1. Pause new checkout creation. Reconcile existing ticket Checkout sessions: let active sessions finish or expire them in Stripe, and resolve any pending payments. Sessions created by older code have no hold and can still be paid without enough stock if left outstanding.
2. Confirm `tickets` uses InnoDB and the existing fulfillment/event migrations are applied, then apply `database/migrations/20261214_checkout_reservations.sql`. Deploy only reservation-aware workers before reopening checkout.
3. Verify the Stripe destination for `/api/stripe/webhook` subscribes to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, and `checkout.session.async_payment_failed`.
4. In staging with the same database engine and Stripe test mode, create a ticket with one sellable unit. Send two concurrent checkout requests; expect one link and one HTTP 409. Pay the winner and replay the success webhook while requesting the success page; expect one order, one ticket and stock zero. Repeat with expiry and (if enabled) delayed-payment failure; expect one stock restoration and a new buyer able to check out.

## Operations

- If a published Checkout's webhook fails or is missed, check the latest status in Stripe and resend the corresponding terminal event. A lost webhook can leave inventory held; never release stock for an unresolved or paid payment. Investigate repeated delivery errors and paid sessions without an order rather than adjusting stock alone.
- Unpublished holds from interrupted checkout creation are reclaimable after their expiry on a subsequent checkout request. The request-time cleanup never releases a hold with a stored session ID.
- Admin stock edits set **currently sellable stock**, excluding held units. Releasing an existing hold adds one sellable unit back. Suspend the ticket if sales must stay closed even after holds are returned.
- Do not roll back to an older checkout worker while live reservations remain. Older fulfillment code will attempt another stock decrement instead of consuming the hold.
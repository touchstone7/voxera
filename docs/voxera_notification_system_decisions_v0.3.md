# Voxera Notification System --- Architecture & Design Decisions

**Document type:** Architecture decision record / HLD-LLD baseline\
**Version:** 0.3\
**Status:** Draft for project review and approval\
**Prepared:** 2026-12-18\
**Scope:** Notification workstream N1 architecture baseline\
**Product:** Voxera

> **Status disclaimer:** This document records decisions and proposed
> implementation constraints agreed during architecture design. It does
> not claim that the notification subsystem has been implemented,
> deployed, or tested. Items explicitly marked as deferred remain open
> for the relevant milestone.

------------------------------------------------------------------------

## 1. Purpose

This document is the source of truth for the decisions made during the
Voxera Notification System N1 architecture-design work.

The subsystem provides durable, user-specific notifications for ticket
activity, real-time delivery to connected clients, a notification
centre, toast presentation, optional email delivery, and reliable
recovery when infrastructure or clients are temporarily unavailable.

The design deliberately uses:

-   **PostgreSQL** as the durable source of truth.
-   **Transactional Outbox** to atomically persist business changes and
    events.
-   **Kafka** for durable asynchronous business-event distribution.
-   **Redis Pub/Sub** for transient cross-instance real-time signalling.
-   **Server-Sent Events (SSE)** for server-to-browser live delivery.
-   **PostgreSQL-backed jobs** for independent email delivery.

Kafka and Redis are first-class components in this implementation and
learning scope, not merely hypothetical future extensions.

## 2. Goals and non-goals

### 2.1 Goals

1.  Persist notification history reliably.
2.  Notify users related to ticket activity while avoiding
    self-notifications.
3.  Support creator, current assignee, former assignee, and
    explicit-follower relationships.
4.  Preserve event-time recipient eligibility despite asynchronous
    processing delays.
5.  Deliver real-time updates to connected browsers.
6.  Recover missed live updates through durable APIs.
7.  Prevent duplicate notification creation under at-least-once event
    processing.
8.  Preserve per-ticket event ordering.
9.  Support multiple backend instances, relay workers, Kafka consumers,
    and concurrent browser connections.
10. Keep email independent from in-app notification delivery.
11. Exercise infrastructure failure, concurrency, recovery, and
    observability scenarios.

### 2.2 Non-goals for the initial release

-   End-to-end exactly-once delivery.
-   Kafka as the email-job transport; email jobs are PostgreSQL-backed.
-   Redis Streams.
-   A global Redis connection registry.
-   Event-level user notification preferences.
-   Notification-centre grouping.
-   Automatic email for every in-app notification.
-   Team-based ticket authorization changes.
-   Full comment-body distribution in event or real-time payloads.
-   Building a generic event platform for many hypothetical consumers.

## 3. System context and end-to-end flow

``` text
Ticket API request
      |
      v
Ticket service transaction
  - update ticket
  - update follower/assignment state as applicable
  - insert Outbox event with event-time recipient snapshot
      |
      v
PostgreSQL commit
      |
      v
Outbox relay workers
      |
      v
Kafka topic: voxera.ticket-events
      |
      v
Consumer group: notification-service
      |
      v
Notification-generation DB transaction
  - idempotently insert notification records
  - create email delivery jobs when applicable
  - create durable in-app dispatch records
      |
      +------------------------------+
      |                              |
      v                              v
In-app dispatcher                Email workers
      |                              |
      v                              v
Redis Pub/Sub                    Email provider
      |
      v
All backend instances subscribed
      |
      v
Instance(s) holding recipient SSE connections
      |
      v
Browser notification UI
```

PostgreSQL remains authoritative. Kafka transports business events.
Redis carries transient delivery signals. SSE carries live updates to
browsers. A failure in Redis or SSE must not erase notification history.

## 4. Notification eligibility and recipient policy

### 4.1 Relationship definitions

-   **Creator:** user who created the ticket.
-   **Current assignee:** user currently assigned to the ticket.
-   **Former assignee:** a previous assignee who remains an automatic
    follower after reassignment.
-   **Explicit follower:** user who deliberately followed the ticket.

Automatic former-assignee following is an ownership-context rule. It
does not grant additional ticket access.

### 4.2 Event-to-recipient matrix

The actor is **always excluded**, even if they are the creator, current
assignee, former assignee, or explicit follower.

  ------------------------------------------------------------------------
  Ticket event        Creator        Current         Former       Explicit
                                    assignee       assignee       follower
  ------------ -------------- -------------- -------------- --------------
  Ticket                  ---            ---            ---            ---
  created                                                   

  Ticket                  Yes            Yes            ---            Yes
  assigned                                                  

  Ticket                  Yes            Yes            Yes            Yes
  reassigned                                                

  Status                  Yes            Yes            Yes            Yes
  changed                                                   

  Comment                 Yes            Yes            Yes            Yes
  added                                                     

  Ticket                  Yes            Yes            Yes            Yes
  cancelled                                                 
  ------------------------------------------------------------------------

Notes:

-   `TICKET_CREATED` still enters Kafka for other consumers, even though
    the actor/creator does not receive a self-notification.
-   For first assignment, the creator, new assignee, and eligible
    explicit followers can receive a notification; there is no former
    assignee.
-   For reassignment, the previous assignee becomes a follower; the new
    assignee is the current assignee.
-   If one person qualifies through multiple relationships, create **one
    notification per event per recipient**.
-   The reasons for eligibility may be retained for audit/debugging, but
    they do not create multiple notification records.
-   Unfollowing removes follower-based eligibility for future events. It
    does not revoke ticket access or erase eligibility arising from
    another relationship, such as being the current assignee.

## 5. Event-time recipient membership

Recipient eligibility is evaluated when the business event occurs, not
when a Kafka consumer eventually processes it.

Example:

1.  Agent C follows a ticket at 10:00.
2.  A comment event occurs at 10:05.
3.  Agent C unfollows at 10:06.
4.  Kafka processes the 10:05 event at 10:10.

Agent C remains eligible for the 10:05 event because they were a
follower at event time. The unfollow affects future events only.

### Required implementation property

The business update, Outbox event, and event-time recipient snapshot
must be persisted atomically in the same database transaction.

The event's `notificationContext` records eligible recipient IDs, actor
exclusion, and optionally the relationship reason(s). This avoids
querying current membership later and accidentally applying today's
relationships to yesterday's event.

Simultaneous follow/unfollow and ticket-update operations must have
deterministic ordering. The design requires a common per-ticket
serialization/locking strategy. The exact database mechanism is deferred
to N2/N3 after the data model and transaction boundaries are defined.

## 6. Canonical event envelope

The initial event envelope contains:

  -----------------------------------------------------------------------
  Field                               Meaning
  ----------------------------------- -----------------------------------
  `eventId`                           Stable UUID for the logical event;
                                      unchanged across retries

  `eventType`                         Event name

  `eventVersion`                      Event schema version

  `aggregateType`                     `TICKET`

  `aggregateId`                       Internal ticket UUID

  `aggregateVersion`                  Ticket `@Version` value after the
                                      successful update

  `occurredAt`                        UTC ISO-8601 timestamp

  `actorUserId`                       Actor UUID; nullable for system
                                      events

  `actorType`                         `USER` or `SYSTEM`

  `correlationId`                     Request/workflow correlation

  `causationId`                       Optional preceding event/command
                                      identifier

  `payload`                           Event-specific business data

  `notificationContext`               Event-time recipient snapshot and
                                      actor-exclusion context
  -----------------------------------------------------------------------

Rules:

-   `eventId` remains stable across publication retries and is the
    primary application-level deduplication identity.
-   `correlationId` and `causationId` are for tracing, not
    deduplication.
-   Do not put credentials, JWTs, or unnecessary personal data in
    events.
-   `TICKET_COMMENT_ADDED` carries comment ID and relevant visibility
    metadata, not the full comment body.
-   Assignment/reassignment events carry old and new assignee IDs.
-   Ticket number is for display; internal UUID is the identity.
-   `aggregateVersion` is the version after the successful ticket
    update.
-   Unknown optional fields should be tolerated. Unsupported event
    schema versions must be safely rejected or quarantined, not silently
    misinterpreted.

### Initial event types

-   `TICKET_CREATED`
-   `TICKET_ASSIGNED`
-   `TICKET_REASSIGNED`
-   `TICKET_STATUS_CHANGED`
-   `TICKET_COMMENT_ADDED`
-   `TICKET_CANCELLED`

## 7. Kafka design

### 7.1 Topic and key

-   Initial topic: `voxera.ticket-events`
-   Initial partition count: **8**
-   Message key: ticket UUID (`aggregateId`)
-   Consumer group: `notification-service`
-   Initial consumer count: 1; scale/test with 2, 4, and 8 consumers.

Kafka preserves append order within a partition. Events with the same
ticket key are routed to the same partition under the current
partitioning scheme.

**Important:** Kafka cannot repair an ordering mistake made by the
Outbox relay. The relay must publish events for a given ticket in the
correct order before Kafka receives them.

Increasing partition count later can remap keys and split old/new
records for a key across partitions. Choose the initial count
intentionally and plan partition expansion carefully.

### 7.2 Relay concurrency and ordering

Multiple relay workers are supported so different ticket streams can be
published concurrently. However, two workers must not publish later
events for one ticket before earlier events for that same ticket.

The implementation must use recoverable event claiming/leases or an
equivalent coordination strategy and enforce per-ticket publication
order. Exact SQL and locking design belongs in N3.

### 7.3 Producer reliability baseline

-   `acks=all`
-   Idempotent producer enabled.
-   Retries for transient errors.
-   Production replication and `min.insync.replicas` configured
    appropriately.
-   Mark an Outbox row published only after a successful Kafka
    acknowledgement.

Kafka producer idempotence does not replace application-level `eventId`
deduplication across relay restarts and outbox replay.

### 7.4 Consumer processing and offset rule

1.  Consume an event.
2.  Validate event type/version and envelope.
3.  Use the event-time recipient snapshot.
4.  In one PostgreSQL transaction, idempotently create notification
    records and applicable durable downstream work.
5.  Commit the database transaction.
6.  Commit the Kafka offset only after successful database processing.

If the database commit succeeds but offset commit fails, Kafka may
redeliver the event. The database uniqueness constraint prevents
duplicate notification creation.

If database processing fails before commit, do not commit the offset.

### 7.5 Idempotency

The proposed uniqueness key is:

`(source_event_id, recipient_user_id)`

This ensures that one logical event creates at most one notification
record per recipient, even if Kafka delivers the event more than once.

The system provides effectively-once notification creation through
at-least-once transport plus database idempotency. It does **not**
promise end-to-end exactly-once delivery.

### 7.6 Retry and dead-letter handling

Chosen baseline:

-   Bounded retries with exponential backoff.
-   Initial maximum attempts: 5 (configuration proposal).
-   Dedicated Kafka dead-letter topic.
-   Preserve the original event ID in retry/DLQ metadata.
-   Distinguish transient failures, permanent validation/schema
    failures, and duplicates.
-   Provide controlled manual/admin replay.

**Ordering requirement:** if an earlier event for a ticket cannot be
processed, a later event for that same ticket must not silently overtake
it.

The target design is to quarantine/recover the affected ticket stream
while allowing unrelated ticket streams to make progress. The exact
per-ticket quarantine mechanism is unresolved and must be designed in
N3/N7. Blocking an entire Kafka partition is a simpler fallback but can
stall unrelated tickets sharing that partition.

## 8. Transactional Outbox

The ticket update and its Outbox event are written in the **same
database transaction**.

This avoids the dual-write failure where the ticket commits but event
publication is lost, or an event is published for a ticket update that
later rolls back.

Relay lifecycle:

1.  Claim an eligible Outbox row.
2.  Publish the event to Kafka.
3.  Wait for Kafka acknowledgement.
4.  Mark the row published only after acknowledgement.

Crash case:

-   Kafka accepts the event.
-   Relay crashes before marking the Outbox row published.
-   The row is retried and the event may be published again.
-   Stable `eventId` plus consumer-side idempotency prevents duplicate
    notification records.

Outbox claims must be recoverable after worker crashes, using
leases/claim expiry or equivalent coordination. Multiple workers must
preserve per-ticket order.

## 9. Notification persistence and channel decisions

### 9.1 Durable notification record

Notification records are persisted in PostgreSQL before attempting live
delivery. They are the durable history used by the notification centre,
unread count, and recovery APIs.

A notification may be stored even if the user's in-app channel is
currently disabled. Channel suppression must not erase the underlying
notification history.

### 9.2 Channel preferences

For the initial release, users have two global channel toggles:

-   In-app notifications: enabled/disabled.
-   Email notifications: enabled/disabled.

There are no event-level preferences initially.

Rules:

-   In-app and email preferences are independent.
-   Disabling in-app does not delete notification history; the
    notification centre remains available.
-   Disabling email does not affect in-app delivery.
-   Ticket-following preferences are separate from channel preferences.
-   Recipient eligibility is captured at event time.
-   Channel preference is checked at the channel-delivery decision time
    using the latest preference.
-   A preference change while an event is in Kafka may affect that
    event.
-   Re-enabling a channel does not automatically replay all historical
    notifications.
-   Once an email has been handed to an external provider, cancellation
    is not guaranteed.
-   `SUPPRESSED` is a valid channel-delivery outcome when a channel is
    disabled.
-   Operator/provider configuration (credentials, sender identity) is
    separate from a user's channel preferences.

### 9.3 Atomic downstream work creation

The notification-generation database transaction should atomically
persist:

-   Notification record(s).
-   Applicable email delivery job(s).
-   Durable in-app dispatch record(s).

This makes downstream work recoverable even if Redis or the email
provider is unavailable.

## 10. Real-time delivery: Redis Pub/Sub and SSE

### 10.1 Responsibilities

-   Kafka: durable business-event distribution.
-   PostgreSQL: durable notification history and dispatch work.
-   Redis Pub/Sub: transient cross-instance notification signalling.
-   SSE: server-to-browser live transport.

Redis is not the source of truth. Redis Pub/Sub is transient and
at-most-once; a missed message is recovered through PostgreSQL-backed
APIs/reconciliation.

### 10.2 Durable in-app dispatch

A dispatcher reads durable dispatch records from PostgreSQL, publishes a
minimal delivery payload to Redis, then marks the dispatch record
published only after Redis publish succeeds.

If the dispatcher crashes after Redis publish but before marking the
record, it may publish a duplicate signal. Clients/backend delivery
logic must deduplicate using notification identity.

Redis failure must leave dispatch work durable and retryable.

### 10.3 Redis payload

The Redis message carries a minimal notification representation, such
as:

-   Notification ID.
-   Recipient user ID.
-   Ticket number/title where appropriate.
-   Concise notification type/message.
-   Creation timestamp.
-   Any required delivery cursor/sequence metadata.

Do not include full comment bodies, credentials, or unnecessary
sensitive information.

All backend instances subscribe to the relevant Redis channel. Each
instance checks its own local SSE connections; the instance hosting a
recipient connection pushes the event to that connection.

### 10.4 SSE connections

-   Use SSE for one-way server-to-browser delivery.
-   Use Fetch-based SSE rather than relying on native `EventSource` if
    the existing JWT flow requires an Authorization header.
-   Send JWT in the Authorization header; **do not put JWTs in query
    parameters**.
-   React/client code handles stream parsing and reconnection.
-   Support multiple simultaneous connections for one user (multiple
    tabs/devices).
-   Each backend instance maintains a local `userId -> connections` map.
-   No global Redis connection registry in the initial release.
-   A user's connections on different backend instances must all be able
    to receive the relevant notification.

### 10.5 Reconnection and cursor correctness

-   Reconnect using the existing authentication/token-refresh flow.
-   Use the last successfully processed cursor, not merely the last
    event received.
-   Each browser/device connection has its own delivery cursor.
-   Read state remains shared in PostgreSQL.
-   A reconnect may land on a different backend instance.

The notification-centre pagination cursor and SSE recovery cursor have
different semantics:

-   Notification centre ordering uses `(created_at, id)`.
-   That pair is suitable for stable list pagination.
-   It is **not automatically safe** as a live-delivery recovery cursor
    if dispatch can be delayed or reordered. A newer notification might
    be delivered first, causing an older delayed notification to be
    skipped.

Therefore SSE recovery requires a monotonic recipient-scoped delivery
sequence or another gap-safe cursor/reconciliation mechanism. The exact
schema and algorithm are deferred to N2/N5. Do not assume the
notification-centre cursor can be reused for SSE recovery.

## 11. Email delivery

Email is an independent optional channel. It must never block in-app
notification creation or delivery.

### 11.1 Job transport and workers

-   Email jobs are stored in PostgreSQL, not a separate Kafka topic.
-   Job creation is transactionally coupled with notification creation
    when applicable.
-   Multiple email workers may claim jobs concurrently.
-   Use a safe database claiming approach such as
    `FOR UPDATE SKIP LOCKED`.
-   Claims must be recoverable using leases/expiry and, where needed,
    lease renewal.
-   Before sending, check the latest email preference.

### 11.2 Idempotency and provider boundary

Use a stable logical idempotency identity, for example:

`notificationId + recipientId + channel`

Use provider-side idempotency keys where supported.

A database uniqueness constraint prevents duplicate jobs, but it cannot
guarantee an external provider will never send a duplicate. If a
provider accepts an email and the worker crashes before persisting the
accepted status, a retry may occur.

If the provider supports idempotency, reuse the same key. If not, apply
bounded retry and explicitly accept the residual duplicate-versus-loss
trade-off.

### 11.3 Proposed job states

-   `PENDING`
-   `PROCESSING`
-   `ACCEPTED`
-   `RETRY_WAIT`
-   `UNKNOWN`
-   `FAILED`
-   `SUPPRESSED`

`ACCEPTED` means the provider accepted responsibility; it does not
guarantee inbox delivery.

`UNKNOWN` represents an ambiguous outcome, such as a provider timeout
where the system cannot tell whether the provider accepted the message.

Persist provider message IDs, attempt timestamps, attempt count, and
error details. Provider delivery webhooks may be considered later.

### 11.4 Proposed retry schedule

Initial configurable proposal:

1.  Initial attempt.
2.  Retry after 30 seconds.
3.  Retry after 2 minutes.
4.  Retry after 10 minutes.
5.  Retry after 30 minutes.
6.  After the configured maximum (initially five attempts), move to
    `FAILED` for controlled recovery.

Classify transient and permanent errors separately. Do not retry
permanent invalid-recipient/configuration errors indefinitely.

## 12. User-facing behaviour

### 12.1 Notification centre and bell

-   Bell near the user's profile.
-   Red unread count badge.
-   Paginated notification centre.
-   Unread count represents individual notification records, not grouped
    toast cards.
-   Notification history is durable in PostgreSQL.

### 12.2 Toast behaviour

-   Maximum **3 visible** toasts at a time.
-   Default visible lifetime: **10 seconds**.
-   Lifetime begins when a toast becomes visible, not when the event
    first arrives.
-   No hover/focus/interaction pause or lifetime extension.
-   Clicking a toast navigates to the relevant ticket and frees the
    visible slot.
-   Dismissing a toast frees the slot.
-   Dismissal does **not** delete the notification or mark it read.
-   Each toast has its own independent lifetime.
-   A waiting toast starts its own lifetime when promoted.
-   Queue promotion is FIFO whenever a slot becomes available.
-   The three-toast limit is a concurrency limit, not a shared batch
    timer.

### 12.3 Bounded queue and overflow

Initial proposal:

-   3 visible toast slots.
-   Up to 10 waiting regular presentation entries.
-   One overflow summary entry.

For 100 ungrouped incoming notifications, the initial presentation
capacity is 13 individual entries (3 visible + 10 waiting); the
remaining 87 are represented by an overflow summary. These are initial
values to validate, not immutable product laws.

Overflow summary is count-only, for example: "87 additional updates ---
open notification centre." Do not calculate distinct-ticket counts; that
adds backend/query complexity without enough user value.

If one grouped presentation entry represents five underlying
notifications and it is overflowed, the overflow count represents all
five underlying notifications.

The queue should drain after incoming activity stops, subject to browser
execution resuming after suspension.

### 12.4 Toast grouping

-   Group only toast presentation; notification records remain
    independent.
-   Group key: recipient ID + ticket ID.
-   Keep an in-memory lookup for O(1)-average group lookup; do not scan
    notification history or query the API for grouping.
-   Fixed 5-second coalescing window.
-   The coalescing window does not reset with every new event.
-   A-B-A events may join the still-open A group.
-   Grouping does not extend the toast's 10-second visible lifetime.
-   A grouped queue entry retains its original FIFO position.
-   Duplicate deliveries are deduplicated by notification identity.
-   Underlying notification records remain independently addressable and
    count toward unread badge.

### 12.5 Visual and accessibility constraints

-   Fixed bottom-right overlay rendered through a React portal.
-   Overlay must not participate in normal document flow or cause layout
    shifts.
-   Empty overlay space must not block unrelated page interactions
    (`pointer-events` behaviour must be designed accordingly).
-   Compact width target around 340px, constrained by
    `calc(100vw - 32px)`.
-   Approximate padding 14--16px; title 13--14px semibold; body
    12--13px.
-   Limit body to roughly 2--3 lines.
-   Include event type, ticket number/title, concise change, relative
    timestamp, dismiss action, and navigation action.
-   Do not include full comment text or full ticket descriptions.
-   Test modals, dropdowns, small viewports, keyboard navigation, screen
    readers, and reduced-motion settings.
-   Do not promise absolute non-overlap with every UI element; validate
    supported layouts and ensure no layout shift or unrelated
    interaction blocking.
-   When a browser is suspended, reconcile expired toast deadlines on
    resume.

## 13. Notification APIs --- proposed contracts

These are proposed contracts, not implemented endpoints.

  --------------------------------------------------------------------------------------
  Method                  Endpoint                               Purpose
  ----------------------- -------------------------------------- -----------------------
  `GET`                   `/api/v1/notifications`                Cursor-paginated
                                                                 notification centre

  `GET`                   `/api/v1/notifications/unread-count`   Unread badge count

  `PATCH`                 `/api/v1/notifications/{id}/read`      Mark one notification
                                                                 read

  `PATCH`                 `/api/v1/notifications/read-all`       Mark all currently
                                                                 unread notifications
                                                                 read

  `PUT`                   `/api/v1/tickets/{ticketId}/follow`    Follow ticket

  `DELETE`                `/api/v1/tickets/{ticketId}/follow`    Unfollow ticket

  `GET`                   `/api/v1/tickets/{ticketId}/follow`    Read current follow
                                                                 state

  `GET`                   `/api/v1/notifications/stream`         SSE stream
  --------------------------------------------------------------------------------------

### 13.1 Notification list

-   Default page size: 20.
-   Maximum page size: 100.
-   Sort order: `(created_at DESC, id DESC)`.
-   Cursor includes both timestamp and unique ID and is opaque to the
    frontend.
-   Suggested response fields: `id`, `type`, `ticketId`, `ticketNumber`,
    `title`, `message`, `createdAt`, `readAt`.
-   Recipient identity comes from the authenticated principal. Never
    accept a caller-supplied recipient ID to read another user's
    notifications.

### 13.2 Unread count and read actions

-   `read_at IS NULL` means unread.
-   Unread count counts underlying records.
-   SSE receipt does not mark a notification read.
-   Toast dismissal does not mark a notification read.
-   Mark-one is idempotent.
-   Mark-all updates notifications unread at the time the database
    operation executes. Notifications arriving afterward remain unread.
-   Users may only read/update their own notification records.

### 13.3 Follow APIs

-   PUT and DELETE should be idempotent.
-   Follow/unfollow changes future event eligibility only.
-   Following does not grant ticket access.
-   Follow operations must enforce existing ticket
    visibility/authorization rules.

## 14. Read state, retention, and pagination

### 14.1 Lifecycle definitions

-   **Created:** notification record committed to PostgreSQL.
-   **Delivered:** live delivery signal sent through the SSE path; this
    does not prove the user read it.
-   **Read:** explicit user action persisted through the read API.

SSE delivery is not a read receipt. Toast dismissal is not a read
receipt.

### 14.2 Retention

Initial policy:

-   Read notifications: retain for 90 days.
-   Unread notifications: retain until read (indefinitely initially).
-   No archival in the initial release.
-   Scheduled Spring cleanup job.
-   Configurable retention and batch size.
-   Delete in bounded batches.

Caveat: unread records can grow indefinitely. A maximum age/deactivation
policy may be considered later, but must be an explicit product decision
rather than silently introduced.

### 14.3 Pagination and indexing

-   Use cursor pagination, not offset pagination, for the active feed.
-   Composite ordering/index proposal:
    `(recipient_user_id, created_at DESC, id DESC)`.
-   Backdated inserts can still appear in later pages; the initial
    assumption is backend-generated timestamps.
-   The SSE cursor is separate and gap-safe as described in Section
    10.5.

## 15. Security and authorization

1.  Derive notification recipient identity from the authenticated
    principal.
2.  Never trust a client-provided recipient user ID.
3.  Users can list, count, read, and update only their own notification
    records.
4.  Follow/unfollow must not grant ticket access and must enforce
    existing ticket visibility rules.
5.  Use Authorization headers for SSE authentication; never place JWTs
    in URLs.
6.  Avoid credentials and unnecessary personal data in Kafka/Redis
    payloads.
7.  Keep comment bodies out of notification event and Redis payloads.
8.  Keep operator email-provider configuration separate from user
    preferences.
9.  Preserve existing Voxera ticket authorization rules; notification
    following is not an authorization boundary.

## 16. Reliability guarantees and explicit limitations

### 16.1 Agreed delivery guarantees

1.  **Durable event creation:** if the ticket transaction commits, its
    Outbox event survives application restart.
2.  **At-least-once publication:** relay retries may publish duplicates,
    but committed events are not silently lost.
3.  **Idempotent notification generation:** reprocessing an event does
    not create duplicate notification records for the same recipient.
4.  **Durable notification history:** Redis/SSE failure does not erase
    notifications.
5.  **Eventual live delivery:** connected users receive live updates
    when infrastructure is healthy; disconnected users recover from
    persisted APIs.
6.  **Per-ticket ordering:** events for a ticket are processed in
    intended order; unresolved earlier events cannot be silently
    overtaken.

### 16.2 Explicit non-guarantees

-   No end-to-end exactly-once delivery.
-   Redis Pub/Sub can lose transient signals.
-   SSE receipt does not prove a human viewed a notification.
-   Email provider acceptance does not guarantee inbox delivery.
-   External email provider calls cannot be made transactionally atomic
    with PostgreSQL.
-   Duplicate email risk remains around ambiguous provider outcomes
    unless provider-side idempotency is supported.

### 16.3 Failure-boundary summary

  -----------------------------------------------------------------------
  Boundary                Durable mechanism       Duplicate/failure
                                                  handling
  ----------------------- ----------------------- -----------------------
  Ticket DB → Outbox      Same DB transaction     No dual-write gap

  Outbox → Kafka          Recoverable relay +     Duplicate publication
                          Kafka ACK               possible; stable event
                                                  ID

  Kafka → Notification DB DB transaction + unique Offset after DB commit;
                          key                     redelivery is
                                                  idempotent

  Notification DB → Redis Durable dispatch record Redis retries; client
  → SSE                                           dedupe; DB
                                                  reconciliation

  Notification DB → Email Durable email job +     Bounded retry, provider
  provider                worker lease            idempotency where
                                                  available, `UNKNOWN`
                                                  for ambiguous outcomes
  -----------------------------------------------------------------------

## 17. Observability and operational learning scope

The implementation and end-to-end verification should expose, at
minimum:

-   Outbox backlog and oldest unpublished event age.
-   Relay publication throughput and failures.
-   Kafka consumer lag.
-   Event processing latency.
-   Duplicate event/notification counts.
-   Retry and DLQ counts.
-   Per-ticket ordering violations or blocked streams.
-   Durable in-app dispatch backlog and age.
-   Redis publish failures.
-   Active SSE connections per backend instance.
-   SSE reconnect/reconciliation counts.
-   Email queue depth, attempt counts,
    accepted/failed/unknown/suppressed counts.
-   Notification creation-to-live-delivery latency.

Metrics and logs must avoid leaking JWTs, comment bodies, or unnecessary
personal information.

## 18. Initial scale and concurrency verification plan

The architecture is intended to be exercised with:

### Kafka and relay topology

-   8 partitions.
-   1, then 2, 4, and 8 consumers in the `notification-service` group.
-   Baseline one relay worker, then three relay workers.
-   Multiple backend instances.
-   Multiple concurrent browser users and multiple browser connections
    per user.

### Required scenarios

1.  Multiple updates to the same ticket preserve event order.
2.  Updates to different tickets can progress concurrently.
3.  Relay crash after Kafka acknowledgement but before Outbox status
    update causes safe duplicate handling.
4.  Kafka consumer crash after DB commit but before offset commit causes
    safe redelivery.
5.  Database outage prevents offset advancement and recovers after DB
    restoration.
6.  Redis outage leaves durable dispatch records and later delivers
    after recovery.
7.  Backend instance restart does not lose notification history.
8.  Browser disconnect/reconnect recovers missed notifications without
    gaps.
9.  Two tabs/devices for one user receive live updates and share read
    state.
10. Follow/unfollow racing with ticket update produces deterministic
    event-time membership.
11. A failed earlier event for one ticket does not silently allow a
    later event for that ticket to overtake it.
12. Email worker crash/lease expiry recovers pending work.
13. Provider timeout is represented as an ambiguous outcome rather than
    falsely asserted success/failure.
14. Toast queue stays bounded during bursts and drains after incoming
    traffic stops.

Record throughput, latency, consumer lag, duplicate rates, ordering
violations, and recovery time.

## 19. Milestone plan N1--N8

  -------------------------------------------------------------------------------------------
  Milestone               Scope                                       Expected output
  ----------------------- ------------------------------------------- -----------------------
  **N1 --- Architecture & HLD/LLD, event catalogue, recipients,       Approved architecture
  design**                Kafka/Redis responsibilities, persistence,  and implementation
                          guarantees, API contracts                   blueprint

  **N2 --- Data model &   Notifications, preferences, subscriptions,  Reviewed schema and
  persistence**           Outbox, delivery tracking, constraints,     migrations
                          delivery sequence/cursor                    

  **N3 --- Event          Transactional Outbox, relay, Kafka          Durable event pipeline
  production & Kafka**    topics/keys, consumer groups, retries,      
                          idempotency, DLQ, ordering                  

  **N4 --- Recipient      Creator/assignee/former-assignee/follower   Correct notification
  resolution &            rules, event-time snapshot, dedupe,         records
  generation**            preferences                                 

  **N5 --- Real-time      Redis, SSE, cross-instance dispatch,        Reliable live-delivery
  delivery**              connection handling, reconnect and          path
                          reconciliation                              

  **N6 --- APIs &         Bell, unread count, paginated centre, read  Integrated notification
  frontend**              actions, follow controls, toast queue       experience

  **N7 --- Reliability,   Failure recovery, authorization,            Hardened subsystem
  security & channels**   concurrency, email, observability           

  **N8 --- End-to-end     Docker Compose, multiple backend instances, Demonstrated end-to-end
  verification**          Kafka/Redis, concurrent users, persistence  reliability
                          and failure/load tests                      
  -------------------------------------------------------------------------------------------

N1 is not complete until the architecture document and acceptance
checklist are reviewed and approved. Later milestones must not be
represented as complete until implemented and verified.

## 20. Deferred decisions and implementation questions

The following are deliberately not falsely presented as settled:

1.  Exact per-ticket database locking/serialization strategy for
    event-time membership.
2.  Exact Outbox relay claiming/lease SQL and per-ticket ordering
    mechanism.
3.  Exact per-ticket quarantine/recovery mechanism for poison events and
    DLQ.
4.  Notification table, subscription table, dispatch table, email job
    schema and indexes.
5.  Monotonic recipient-scoped SSE sequence/cursor schema and gap-safe
    reconciliation algorithm.
6.  Exact Redis channel naming, payload serialization and subscription
    lifecycle.
7.  Exact SSE heartbeat, timeout, proxy and connection-limit settings.
8.  Exact email provider, provider idempotency capabilities, webhook
    support and operational configuration.
9.  Final retry/backoff values after observing provider and
    infrastructure behaviour.
10. Final toast queue/overflow numbers after usability testing.
11. Final cleanup batch size and operational schedule.
12. Exact metrics backend/dashboard and alert thresholds.

These decisions belong to the relevant N2--N7 design/implementation
reviews.

## 21. N1 acceptance checklist

N1 may be closed only when the following are true:

-   [ ] This HLD/LLD document is reviewed and approved.
-   [ ] The event-to-recipient matrix and actor-exclusion rule are
    accepted.
-   [ ] Event-time recipient snapshot semantics are accepted.
-   [ ] Canonical event envelope and initial event catalogue are
    accepted.
-   [ ] Kafka topic, key, partition baseline, and consumer group are
    accepted.
-   [ ] Transactional Outbox and at-least-once/idempotent processing
    model are accepted.
-   [ ] Per-ticket ordering requirements and unresolved poison-event
    strategy are explicitly tracked for N3/N7.
-   [ ] PostgreSQL remains the durable source of truth.
-   [ ] Redis Pub/Sub and SSE responsibilities are accepted.
-   [ ] Durable in-app dispatch and gap-safe SSE recovery requirement
    are tracked for N2/N5.
-   [ ] Email is independent and PostgreSQL-job-backed.
-   [ ] Channel preference semantics are accepted.
-   [ ] Notification API contracts are accepted as proposed contracts.
-   [ ] Toast, queue, overflow, and grouping behaviour are accepted as
    initial product defaults.
-   [ ] Read state, retention, and pagination semantics are accepted.
-   [ ] Security boundaries are documented.
-   [ ] Failure guarantees and non-guarantees are understood.
-   [ ] N2--N8 scope and deferred decisions are understood.
-   [ ] No implementation or test completion is claimed without
    evidence.

**N1 exit criterion:** architecture is internally consistent, known
unresolved implementation decisions are explicitly assigned to later
milestones, and the user approves this document as the baseline for N2.

------------------------------------------------------------------------

## 22. Decision governance

-   This document is the consolidated N1 decision baseline.
-   Changes to agreed behaviour or guarantees must be recorded
    explicitly, with the reason and impact.
-   Implementation details may refine the design, but must not silently
    contradict product-level decisions.
-   If implementation reveals that a decision is unsafe or impractical,
    raise the conflict, explain alternatives and trade-offs, and obtain
    an explicit decision before changing the baseline.
-   Update this document when an architecture decision materially
    changes. Keep Git history as the record of prior versions.

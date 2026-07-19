# Testing workflows

## Fast happy-path loop

1. Health check clone.
2. Configure callback and matching verify/signing credentials.
3. Verify the challenge.
4. Save current event sequence for a unique phone ID.
5. Inject text.
6. Wait for outbound after the saved sequence.
7. Assert the outbound body and request evidence.

## Retry decision

Create a method/path-specific fault that fails once, reset its cursor, perform
one application action, and assert exact request count. Network, timeout, and
5xx scenarios expect two attempts for the target consumer. 400 and 429 expect
one. Run serially or use unique match paths/phone IDs so concurrent tests cannot
consume the fault.

## Interactive fallback

Fail the interactive Graph request with 4xx. Assert a later text request exists
and contains the readable fallback. Treat these as two application requests,
not twin retries.

## Media

Upload bytes through `/sim/media`, inject the returned fixture, then assert the
application performs metadata and binary GETs with the Graph bearer. Test
declared-size excess separately from actual downloaded-byte excess. Never put
untrusted media IDs into filesystem paths.

## Dedup and redelivery

Inject once, capture delivery identity/body, then redeliver the exact attempt.
Assert two webhook receipts but one application side effect. The application's
external seen-store—not the clone—decides freshness.

## Browser-agent UI

Use semantic locators for Simulator token, Connect, New conversation, Phone number,
Message, Send, thread name, and reply-button title. Wait on visible connection
or transcript changes. Capture the relevant transcript element and identifier.

## Cleanup

Reset faults owned by the run. Do not delete shared conversations or global
configuration unless the test created an isolated clone instance. Prefer a
fresh temporary database/media directory for automation.

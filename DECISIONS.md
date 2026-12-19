# Room and voting decisions

## One room owns each round

A session code identifies a single `SessionRoom` Durable Object. It stores the host,
participants, deck order, ballots and result. A name is a display label, so two people
can share one without sharing votes. Reconnecting restores a participant’s confirmed
ballot and remaining choices. An invite alone cannot grant host rights.

`RoundController` keeps a start or replay in progress until both the provider request
and the state write finish. Another event can arrive while the first request waits.
A provider failure leaves a retryable lobby or result. A successful search with no
matches lets the host adjust filters.

D1 stores session records and past picks. Expiring a room must clear both the D1
records and the Durable Object’s private state. The [room lifecycle](docs/architecture.md)
covers host handover, alarms and reconnects.

## A veto and a pass have different effects

A pass contributes no points. A veto removes the restaurant from consideration for
everyone. The server allows one veto and one weighted super-like per person per round.
It keeps vetoes anonymous even when the host chooses to show who finished voting.

The highest positive score wins, with deck order breaking ties. Backups let the host
choose another finalist without a new search. Undo goes back one card. The room stores
that eligibility with the ballot so reconnecting or opening another tab cannot unlock
an earlier vote. Casting a new vote enables Undo again.

## Live data and sample restaurants

`RestaurantSource` gives the room a common interface for Google Places and sample data.
The Worker normalizes live results and applies the group’s filters before dealing.
The room persists place IDs and keeps live details in memory. On resume it can restore
the saved card order and ballot before looking up missing details.

A global `UsageMeter` reserves each provider call before sending it. Search and detail
requests share one allowance. Photos and geocoding have separate allowances. Failed
calls consume reservations. Counters use Pacific calendar months. Geocoding also has
a per-IP limit. The Worker serves photos and location lookups without shared caching.

When the search allowance runs out, the room can still play with labeled samples.
Photo failures use a fallback, and location failures preserve the query for retry.
The [hosting guide](DEPLOY.md) covers live keys, quotas and independent local counters.

## Interaction and privacy

Buttons and keyboard controls offer the same choices as dragging. Only the active
card handles gestures and focus. The landing example pauses during interaction and
stays manual with reduced motion. Its automatic changes never count as votes.

The exported dinner ticket includes the place, address and map QR. It leaves out
participant names, individual votes and restaurant photos. Cancelling native sharing
returns to the result without copying anything. A failed share leaves selectable text.

The service worker caches the public shell and static assets. Room updates and API
responses stay on the network. Switching room codes clears the previous state and
prevents late messages from changing the new room.

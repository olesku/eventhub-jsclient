# eventhub-jsclient

[![CI](https://github.com/olesku/eventhub-jsclient/actions/workflows/main.yml/badge.svg)](https://github.com/olesku/eventhub-jsclient/actions/workflows/main.yml)

eventhub-jsclient is a JavaScript client library for [Eventhub](https://github.com/olesku/eventhub).
It enables you to easily subscribe and publish to an Eventhub server from the browser, Node.js and Deno.

**Requirements:** Node.js >= 22 (for its built-in `WebSocket`), or any modern browser, Deno.

## Installation

```bash
$ npm i --save eventhub-jsclient
```

Or, if you're old-school:

```bash
$ wget -O scripts/eventhub-jsclient.js https://unpkg.com/eventhub-jsclient/dist/eventhub.umd.js
```

Or as a module directly from Unpkg:

```html
<script src="https://unpkg.com/eventhub-jsclient/dist/eventhub.umd.js"></script>
<script>
  // The UMD bundle exposes a namespace object, so the class is Eventhub.Eventhub.
  const evClient = new Eventhub.Eventhub('ws://myeventhubserver.com', 'myAuthToken');
</script>
<!-- or -->
<script type="module">
  import Eventhub from 'https://unpkg.com/eventhub-jsclient/dist/eventhub.modern.js?module';
  const evClient = new Eventhub('ws://myeventhubserver.com', 'myAuthToken');
</script>
```

## Importing

With ES modules both a default and a named export are available:

```js
import Eventhub from 'eventhub-jsclient';
// or
import { Eventhub } from 'eventhub-jsclient';
```

With CommonJS the module resolves to a namespace object, so destructure it:

```js
const { Eventhub } = require('eventhub-jsclient');
```

## Module shape (changed in 2.4.1)

In 2.4.1 `Eventhub` gained a named export alongside the existing default export, which
changed how the CommonJS and UMD bundles expose the class: both now resolve to a
namespace object rather than to the class itself. ES module consumers are unaffected.

If you are upgrading from 2.4.0 or earlier, update these two call sites:

```js
// Before
const Eventhub = require('eventhub-jsclient');

// After
const { Eventhub } = require('eventhub-jsclient');
```

```js
// Before, via <script src="...eventhub.umd.js">
new Eventhub(url, token);

// After
new Eventhub.Eventhub(url, token);
```

## Examples

Look in the [examples](https://github.com/olesku/eventhub-jsclient/tree/master/examples) directory for more examples.

**Subscribe to a topic**

```js
import Eventhub from 'eventhub-jsclient';
const evClient = new Eventhub('ws://myeventhubserver.com', 'myAuthToken');

await evClient.connect();
await evClient.subscribe('my/topic', (msg) => {
  const { topic, id, message } = msg;
  console.log(`Topic: ${topic} Message ID: ${id} Message: ${message}`);

  // message is _always_ string, you need to parse it with JSON.parse if you sent JSON.
  const data = JSON.parse(message);
  console.log('Parsed data:', data);
});
```

**Subscribe to a topic and get all historical (cached) events since a given point in time**

```js
await evClient.subscribe('my/topic', messageHandler, {
  since: 1572811274719, // Return all cached events since timestamp specified in milliseconds.
  limit: 100, // Limit the amount of returned historical events to 100.
});
```

You can also get all cached events since a given event id using the `sinceEventId: <eventid>` option instead of `since: <timestamp>`.

**Publish to a topic**

```js
import Eventhub from 'eventhub-jsclient';
const evClient = new Eventhub('ws://myeventhubserver.com', 'myAuthToken');

await evClient.connect();
await evClient.publish('my/topic', 'This is a test message!', {
  ttl: 3600, // TTL in seconds. This message expires from the cache after 1 hour.
  timestamp: Date.now(), // Timestamp to index message with. If not set receipt time will be used.
});
```

If `ttl` is omitted the server's `default_cache_ttl` is used. Set `ttl: 0` to skip the cache entirely: the message is only delivered to current subscribers and is not returned by `getEventlog()` or `subscribe()` with `since`. Requires an Eventhub server v1.5.0 or newer; older servers treat `ttl: 0` as the default TTL.

**Unsubscribe from a topic**

```js
evClient.unsubscribe('my/topic');
```

**Unsubscribe from all subscribed topics**

```js
evClient.unsubscribeAll();
```

**Close the connection to the server**

```js
await evClient.disconnect();
```

**List all current subscribed topics**

```js
const subscriptions = await evClient.listSubscriptions();
console.log('Subscriptions:', subscriptions);
```

**Get cached events for a topic without subscribing**

```js
// In this example we request all cached events from my/topic from the past 10 seconds.
// A negative 'since' number means Date.now() - abs(x).
// You can also specify 'since' as a literal unix timestamp in milliseconds.
// We also support to request all events since a given message id by
// specifying 'sinceEventId': <id> instead of 'since'.
const cache = await evClient.getEventlog('my/topic', { since: -10000 });
for (const item of cache.items) {
  console.log(item);
}
```

**Use the key/value store**

```js
// The optional third argument is a TTL in seconds.
await evClient.set('my/key', 'my value', 3600);

const { value } = await evClient.get('my/key');
console.log('Value:', value);

await evClient.del('my/key');
```

`get()` rejects if the key does not exist. Requires `enable_kvstore` on the server.

## Error handling

All methods that send a request to the server return a promise. It is rejected if the
server answers with an error (for example when the token lacks access to the topic), if
the client is not connected, or if the connection is lost before the answer arrives.
Handle the rejection with `try`/`catch` or `.catch()`:

```js
try {
  await evClient.publish('my/topic', 'This is a test message!');
} catch (err) {
  console.error('Publish failed:', err);
}
```

A rejected `publish()` does not prove that the message was not delivered: the connection
may have been lost after the server received it, but before the answer came back.

## Reconnection handling

If the client loses connection with the server it will try to reconnect. When the connection is eventually restored all messages that has been lost during the disconnected period will be sent to the client before new ones, as long as they are still in the server's cache.

Subscriptions are restored automatically after a reconnect. Requests that were waiting for an answer when the connection was lost are rejected, see [Error handling](#error-handling).

Some of this behavior is configurable as the third parameter to the `Eventhub` constructor.

_Default options:_

```javascript
{
  pingInterval: 10000,      // Ping the server each 10 seconds.
  pingTimeout: 3000,        // Consider a ping as failed after 3 seconds.
  maxFailedPings: 3,        // How many lost pings before trying to reconnect.
  reconnectInterval: 10000, // 10 seconds between each reconnect attempt.
  disablePingCheck: false,  // Disable pings and only rely on WebSocket 'onerror' event for detecting lost connection.
  userAgent: undefined      // Node.js only: User-Agent header to send on the WebSocket handshake.
}
```

**Note:** `userAgent` only works in Node.js. Browsers set the `User-Agent` header on the
WebSocket handshake themselves, and it cannot be overridden from JavaScript. Setting
this option in a browser will make `connect()` reject, so leave it unset in code that
also runs client-side. Deno's `WebSocket` implementation currently ignores custom
headers on the handshake, so `userAgent` has no effect there either.

## Life-cycle events

Library provides life-cycle events. You can subscribe for these events with the below syntax

```javascript
evClient.on('connect', callback);

// Remove the handler again.
evClient.off('connect', callback);
```

#### Event `'connect'`

Emitted on successful (re)connection.

#### Event `'reconnect'`

Emitted when a reconnect starts.

#### Event `'disconnect'`

Emitted after the connection has been closed with `disconnect()`.

#### Event `'offline'`

Emitted when the connection to the server is lost.


## Migrating from 2.x (3.0.0)

3.0.0 drops the `isomorphic-ws` and `ws`/`@types/ws` dependencies and uses the
platform's built-in `WebSocket` (`globalThis.WebSocket`) directly. This means:

- **Node.js >= 22 is now required.** Older Node versions don't have a global
  `WebSocket` and `connect()` will reject with an error saying so.
- The type of the `offline` event payload changed from `ErrorEvent | CloseEvent`
  (as defined by `ws`) to the standard `Event | CloseEvent`. This only affects
  TypeScript consumers relying on the old type.
- Connection error messages are less detailed than `ws`'s (e.g. no HTTP status
  code on a failed handshake), since they now come from the runtime's native
  implementation instead of `ws`.

# License

eventhub-jsclient is licensed under MIT. See [LICENSE](https://github.com/olesku/eventhub-jsclient/blob/master/LICENSE).

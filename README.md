# i10 Node.js SDK

Node.js library for the [i10](https://i10.tech) API.

Documentation: [https://docs.i10.tech](https://docs.i10.tech)

## Install

```bash
npm install @i10/node
# or
bun add @i10/node
```

## Setup

Create an API key in the [i10 Console](https://dash.i10.tech) and pass it to the constructor, or set `I10_API_KEY` in your environment:

```ts
import { I10 } from "@i10/node"

const i10 = new I10(process.env.I10_API_KEY)
```

## Usage

Send an email:

```ts
const { data, error } = await i10.emails.send({
  from: "Acme <hello@example.com>",
  to: "ada@example.com",
  subject: "Hello world",
  html: "<strong>It works.</strong>",
})

if (error) {
  console.error(error)
} else {
  console.log(`Email ${data.id} sent`)
}
```

Send a batch of emails:

```ts
const { data, error } = await i10.batch.send([
  {
    from: "Acme <hello@example.com>",
    to: "ada@example.com",
    subject: "Hello",
    html: "<p>First email</p>",
  },
  {
    from: "Acme <hello@example.com>",
    to: "grace@example.com",
    subject: "Hello",
    html: "<p>Second email</p>",
  },
])
```

Verify a webhook signature:

```ts
const event = i10.webhooks.verify({
  payload: rawBody,
  headers: {
    id: req.headers["webhook-id"],
    timestamp: req.headers["webhook-timestamp"],
    signature: req.headers["webhook-signature"],
  },
  webhookSecret: process.env.I10_WEBHOOK_SECRET!,
})
```

## Configuration

| Environment variable | Option      | Default                   |
| -------------------- | ----------- | ------------------------- |
| `I10_API_KEY`        | `key`       | (required)                |
| `I10_BASE_URL`       | `baseUrl`   | `https://api.i10.tech`    |
| `I10_USER_AGENT`     | `userAgent` | `i10-node:<version>`      |
| `I10_DEBUG`          | -           | `"false"` (`"true"` logs) |

## Migrating from Resend

Swap the import and API key - every method, option, type and `{ data, error }` return shape matches:

```ts
import { I10 as Resend } from "@i10/node"

const resend = new Resend(process.env.I10_API_KEY)
```

The API does not have every feature yet. These work today: emails, batches, domains, API keys, templates, webhooks, suppressions, logs and usage.

The SDK also has the methods for contacts, segments, topics, broadcasts, automations, events, inboxes, received emails, OAuth grants, security checks, domain claims, connect links and Forge. Until the API supports them, they return an error, usually `not_found`.

## Releasing

Change the version in `package.json` and `src/version.ts`. When that reaches `main`, CI tests it and publishes it to npm.

## License

MIT License. Based on Resend's Node.js SDK; see [LICENSE](./LICENSE).

import { Webhook } from "standardwebhooks"

export interface CapturedCall {
  method: string
  path: string
}

const BASE_URL = "https://parity.invalid"
const RAW_DOWNLOAD_URL = "https://raw.parity.invalid/raw.eml"

const INTERNAL_HELPER_METHODS = new Set([
  "templates.performCreate",
  "contacts.imports.buildCreateFormData",
  "contacts.imports.buildColumnMap",
  "contacts.imports.appendField",
  "emails.receiving.forwardPassthrough",
  "emails.receiving.forwardWrapped",
  "emails.receiving.downloadRaw",
])

function isResourceObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false
  if (value instanceof Headers) return false
  return "resend" in value
}

export function collectSurface(client: object): {
  resources: string[]
  methodNames: string[]
} {
  const resources: string[] = []
  const methodNames: string[] = []

  const walk = (target: object, prefix: string, ancestors: Set<object>) => {
    if (ancestors.has(target)) return
    const nextAncestors = new Set(ancestors)
    nextAncestors.add(target)

    const proto = Object.getPrototypeOf(target) as object | null
    if (proto) {
      for (const name of Object.getOwnPropertyNames(proto)) {
        if (name === "constructor") continue
        if (typeof (target as Record<string, unknown>)[name] !== "function") continue
        const fullName = prefix ? `${prefix}.${name}` : name
        if (INTERNAL_HELPER_METHODS.has(fullName)) continue
        methodNames.push(fullName)
      }
    }

    for (const [name, value] of Object.entries(target)) {
      if (!isResourceObject(value)) continue
      const resourcePath = prefix ? `${prefix}.${name}` : name
      resources.push(resourcePath)
      walk(value, resourcePath, nextAncestors)
    }
  }

  for (const [name, value] of Object.entries(client)) {
    if (!isResourceObject(value)) continue
    resources.push(name)
    walk(value, name, new Set([client]))
  }

  resources.sort()
  methodNames.sort()
  return { resources, methodNames }
}

// Each probe invokes a single public method with minimal valid arguments so
// stubbed `fetch` can capture its HTTP verb(s) and path(s).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClient = Record<string, any>

function buildProbes(
  client: AnyClient,
): Record<string, () => Promise<unknown> | unknown> {
  const secret = `whsec_${Buffer.from("parity-probe-webhook-secret-32b!").toString("base64")}`
  const timestamp = Math.floor(Date.now() / 1000)
  const payload = JSON.stringify({ type: "email.sent", data: { email_id: "id" } })
  const signature = new Webhook(secret).sign(
    "msg_1",
    new Date(timestamp * 1000),
    payload,
  )

  return {
    "apiKeys.create": () => client.apiKeys.create({ name: "key" }),
    "apiKeys.list": () => client.apiKeys.list(),
    "apiKeys.update": () => client.apiKeys.update("id", { name: "key" }),
    "apiKeys.remove": () => client.apiKeys.remove("id"),

    "audiences.create": () => client.audiences.create({ name: "audience" }),
    "audiences.list": () => client.audiences.list(),
    "audiences.get": () => client.audiences.get("id"),
    "audiences.update": () => client.audiences.update("id", { name: "audience" }),
    "audiences.remove": () => client.audiences.remove("id"),

    "automations.create": () =>
      client.automations.create({ name: "automation", steps: [], connections: [] }),
    "automations.list": () => client.automations.list(),
    "automations.get": () => client.automations.get("id"),
    "automations.remove": () => client.automations.remove("id"),
    "automations.update": () => client.automations.update("id", { name: "automation" }),
    "automations.duplicate": () => client.automations.duplicate("id"),
    "automations.stop": () => client.automations.stop("id"),
    "automations.runs.cancel": () =>
      client.automations.runs.cancel({ automationId: "id", runId: "id" }),
    "automations.runs.get": () =>
      client.automations.runs.get({ automationId: "id", runId: "id" }),
    "automations.runs.list": () => client.automations.runs.list({ automationId: "id" }),
    "automations.runs.retry": () =>
      client.automations.runs.retry({ automationId: "id", runId: "id" }),

    "batch.send": () =>
      client.batch.send([
        { from: "a@example.com", to: "b@example.com", subject: "s", text: "t" },
      ]),
    "batch.create": () =>
      client.batch.create([
        { from: "a@example.com", to: "b@example.com", subject: "s", text: "t" },
      ]),

    "broadcasts.create": () =>
      client.broadcasts.create({
        segmentId: "id",
        from: "a@example.com",
        subject: "s",
        text: "t",
      }),
    "broadcasts.send": () => client.broadcasts.send("id"),
    "broadcasts.list": () => client.broadcasts.list(),
    "broadcasts.get": () => client.broadcasts.get("id"),
    "broadcasts.recipients": () =>
      client.broadcasts.recipients("id", { type: "delivered" }),
    "broadcasts.clickedLinks": () => client.broadcasts.clickedLinks("id"),
    "broadcasts.remove": () => client.broadcasts.remove("id"),
    "broadcasts.cancel": () => client.broadcasts.cancel("id"),
    "broadcasts.duplicate": () => client.broadcasts.duplicate("id"),
    "broadcasts.update": () => client.broadcasts.update("id", { name: "broadcast" }),

    "contactProperties.create": () =>
      client.contactProperties.create({ key: "plan", type: "string" }),
    "contactProperties.list": () => client.contactProperties.list(),
    "contactProperties.get": () => client.contactProperties.get("id"),
    "contactProperties.update": () =>
      client.contactProperties.update({ id: "id", fallbackValue: "free" }),
    "contactProperties.remove": () => client.contactProperties.remove("id"),

    "contacts.create": () => client.contacts.create({ email: "a@example.com" }),
    "contacts.list": () => client.contacts.list(),
    "contacts.get": () => client.contacts.get("id"),
    "contacts.update": () => client.contacts.update({ id: "id", firstName: "A" }),
    "contacts.remove": () => client.contacts.remove("id"),
    "contacts.imports.create": () =>
      client.contacts.imports.create({ file: new Blob(["email\na@example.com"]) }),
    "contacts.imports.list": () => client.contacts.imports.list(),
    "contacts.imports.get": () => client.contacts.imports.get("id"),
    "contacts.topics.update": () =>
      client.contacts.topics.update({ id: "id", topics: [] }),
    "contacts.topics.list": () => client.contacts.topics.list({ id: "id" }),
    "contacts.segments.list": () => client.contacts.segments.list({ contactId: "id" }),
    "contacts.segments.add": () =>
      client.contacts.segments.add({ contactId: "id", segmentId: "id" }),
    "contacts.segments.remove": () =>
      client.contacts.segments.remove({ contactId: "id", segmentId: "id" }),

    "domains.create": () => client.domains.create({ name: "example.com" }),
    "domains.list": () => client.domains.list(),
    "domains.get": () => client.domains.get("id"),
    "domains.getConnectLink": () => client.domains.getConnectLink("id"),
    "domains.update": () => client.domains.update({ id: "id", openTracking: true }),
    "domains.remove": () => client.domains.remove("id"),
    "domains.verify": () => client.domains.verify("id"),
    "domains.claims.create": () =>
      client.domains.claims.create({ name: "example.com" }),
    "domains.claims.get": () => client.domains.claims.get("id"),
    "domains.claims.verify": () => client.domains.claims.verify("id"),
    "domains.forge.enable": () => client.domains.forge.enable({ id: "id" }),

    "emails.send": () =>
      client.emails.send({
        from: "a@example.com",
        to: "b@example.com",
        subject: "s",
        text: "t",
      }),
    "emails.create": () =>
      client.emails.create({
        from: "a@example.com",
        to: "b@example.com",
        subject: "s",
        text: "t",
      }),
    "emails.get": () => client.emails.get("id"),
    "emails.list": () => client.emails.list(),
    "emails.update": () => client.emails.update({ id: "id", scheduledAt: "in 1 hour" }),
    "emails.cancel": () => client.emails.cancel("id"),
    "emails.share": () => client.emails.share("id"),
    "emails.metrics": () => client.emails.metrics(),
    "emails.attachments.get": () =>
      client.emails.attachments.get({ emailId: "id", id: "id" }),
    "emails.attachments.list": () => client.emails.attachments.list({ emailId: "id" }),
    "emails.receiving.get": () => client.emails.receiving.get("id"),
    "emails.receiving.list": () => client.emails.receiving.list(),
    "emails.receiving.forward": () =>
      client.emails.receiving.forward({
        emailId: "id",
        to: "b@example.com",
        from: "a@example.com",
      }),
    "emails.receiving.attachments.get": () =>
      client.emails.receiving.attachments.get({ emailId: "id", id: "id" }),
    "emails.receiving.attachments.list": () =>
      client.emails.receiving.attachments.list({ emailId: "id" }),

    "events.send": () =>
      client.events.send({ event: "signup", email: "a@example.com" }),
    "events.create": () => client.events.create({ name: "signup" }),
    "events.get": () => client.events.get("id"),
    "events.list": () => client.events.list(),
    "events.update": () => client.events.update("id", { schema: null }),
    "events.remove": () => client.events.remove("id"),

    "inboxes.create": () => client.inboxes.create({ emailAddress: "a@example.com" }),
    "inboxes.list": () => client.inboxes.list(),
    "inboxes.get": () => client.inboxes.get("id"),
    "inboxes.update": () => client.inboxes.update("id", { name: "inbox" }),
    "inboxes.remove": () => client.inboxes.remove("id"),
    "inboxes.agent.get": () => client.inboxes.agent.get({ inboxId: "id" }),
    "inboxes.agent.update": () =>
      client.inboxes.agent.update({ inboxId: "id", tone: "concise_casual" }),
    "inboxes.drafts.create": () =>
      client.inboxes.drafts.create({ inboxId: "id", subject: "s" }),
    "inboxes.drafts.list": () => client.inboxes.drafts.list({ inboxId: "id" }),
    "inboxes.drafts.get": () =>
      client.inboxes.drafts.get({ inboxId: "id", draftId: "id" }),
    "inboxes.drafts.update": () =>
      client.inboxes.drafts.update({ inboxId: "id", draftId: "id", subject: "s" }),
    "inboxes.drafts.remove": () =>
      client.inboxes.drafts.remove({ inboxId: "id", draftId: "id" }),
    "inboxes.drafts.send": () =>
      client.inboxes.drafts.send({ inboxId: "id", draftId: "id" }),
    "inboxes.labels.create": () =>
      client.inboxes.labels.create({ inboxId: "id", name: "label" }),
    "inboxes.labels.list": () => client.inboxes.labels.list({ inboxId: "id" }),
    "inboxes.labels.update": () =>
      client.inboxes.labels.update({ inboxId: "id", labelId: "id", name: "label" }),
    "inboxes.labels.remove": () =>
      client.inboxes.labels.remove({ inboxId: "id", labelId: "id" }),
    "inboxes.threads.list": () => client.inboxes.threads.list({ inboxId: "id" }),
    "inboxes.threads.search": () => client.inboxes.threads.search({ inboxId: "id" }),
    "inboxes.threads.get": () =>
      client.inboxes.threads.get({ inboxId: "id", threadId: "id" }),
    "inboxes.threads.update": () =>
      client.inboxes.threads.update({ inboxId: "id", threadId: "id", read: true }),
    "inboxes.threads.remove": () =>
      client.inboxes.threads.remove({ inboxId: "id", threadId: "id" }),
    "inboxes.threads.emails.list": () =>
      client.inboxes.threads.emails.list({ inboxId: "id", threadId: "id" }),
    "inboxes.threads.emails.get": () =>
      client.inboxes.threads.emails.get({
        inboxId: "id",
        threadId: "id",
        emailId: "id",
      }),
    "inboxes.threads.emails.reply": () =>
      client.inboxes.threads.emails.reply({
        inboxId: "id",
        threadId: "id",
        emailId: "id",
        text: "t",
      }),
    "inboxes.threads.emails.forward": () =>
      client.inboxes.threads.emails.forward({
        inboxId: "id",
        threadId: "id",
        emailId: "id",
        to: "b@example.com",
      }),
    "inboxes.threads.labels.add": () =>
      client.inboxes.threads.labels.add({
        inboxId: "id",
        threadId: "id",
        labels: ["id"],
      }),
    "inboxes.threads.labels.set": () =>
      client.inboxes.threads.labels.set({
        inboxId: "id",
        threadId: "id",
        labels: [],
      }),
    "inboxes.threads.labels.remove": () =>
      client.inboxes.threads.labels.remove({
        inboxId: "id",
        threadId: "id",
        labelId: "id",
      }),

    "logs.list": () => client.logs.list(),
    "logs.get": () => client.logs.get("id"),

    "oauthGrants.list": () => client.oauthGrants.list(),
    "oauthGrants.revoke": () => client.oauthGrants.revoke("id"),

    "securityChecks.list": () => client.securityChecks.list(),
    "securityChecks.get": () => client.securityChecks.get("id"),
    "securityChecks.recheck": () => client.securityChecks.recheck(),
    "securityChecks.findings.list": () =>
      client.securityChecks.findings.list({ securityCheckId: "id" }),

    "segments.create": () => client.segments.create({ name: "segment" }),
    "segments.list": () => client.segments.list(),
    "segments.get": () => client.segments.get("id"),
    "segments.update": () => client.segments.update("id", { name: "segment" }),
    "segments.remove": () => client.segments.remove("id"),

    "suppressions.add": () => client.suppressions.add({ email: "a@example.com" }),
    "suppressions.list": () => client.suppressions.list(),
    "suppressions.get": () => client.suppressions.get("id"),
    "suppressions.remove": () => client.suppressions.remove("id"),
    "suppressions.batch.add": () =>
      client.suppressions.batch.add({ emails: ["a@example.com"] }),
    "suppressions.batch.remove": () =>
      client.suppressions.batch.remove({ emails: ["a@example.com"] }),

    "templates.create": () =>
      client.templates.create({ name: "template", html: "<p>hi</p>" }),
    "templates.remove": () => client.templates.remove("id"),
    "templates.get": () => client.templates.get("id"),
    "templates.list": () => client.templates.list(),
    "templates.duplicate": () => client.templates.duplicate("id"),
    "templates.publish": () => client.templates.publish("id"),
    "templates.update": () => client.templates.update("id", { name: "template" }),

    "topics.create": () =>
      client.topics.create({ name: "topic", defaultSubscription: "opt_in" }),
    "topics.list": () => client.topics.list(),
    "topics.get": () => client.topics.get("id"),
    "topics.update": () => client.topics.update({ id: "id", name: "topic" }),
    "topics.remove": () => client.topics.remove("id"),

    "usage.get": () => client.usage.get(),

    "webhooks.create": () =>
      client.webhooks.create({
        endpoint: "https://example.com/hook",
        events: ["email.sent"],
      }),
    "webhooks.get": () => client.webhooks.get("id"),
    "webhooks.list": () => client.webhooks.list(),
    "webhooks.update": () =>
      client.webhooks.update("id", { endpoint: "https://example.com/hook" }),
    "webhooks.remove": () => client.webhooks.remove("id"),
    "webhooks.rotateSigningSecret": () => client.webhooks.rotateSigningSecret("id"),
    "webhooks.verify": () =>
      client.webhooks.verify({
        payload,
        headers: { id: "msg_1", timestamp: String(timestamp), signature },
        webhookSecret: secret,
      }),
    "webhooks.events.list": () => client.webhooks.events.list({ webhookId: "id" }),
    "webhooks.events.get": () =>
      client.webhooks.events.get({ webhookId: "id", eventId: "id" }),
    "webhooks.events.replay": () =>
      client.webhooks.events.replay({ webhookId: "id", eventId: "id" }),
    "webhooks.events.attempts.list": () =>
      client.webhooks.events.attempts.list({ webhookId: "id", eventId: "id" }),
  }
}

export async function captureSurface(
  ClientCtor: new (key: string, options: { baseUrl: string }) => object,
): Promise<{ resources: string[]; methods: Record<string, CapturedCall[]> }> {
  const client = new ClientCtor("parity_probe_key", { baseUrl: BASE_URL })
  const { resources, methodNames } = collectSurface(client)
  const probes = buildProbes(client as AnyClient)

  const missingProbes = methodNames.filter((m) => !(m in probes))
  const extraProbes = Object.keys(probes).filter((m) => !methodNames.includes(m))
  if (missingProbes.length > 0 || extraProbes.length > 0) {
    throw new Error(
      `Parity probe mismatch. Missing probes: [${missingProbes.join(", ")}]. Extra probes: [${extraProbes.join(", ")}].`,
    )
  }

  const originalFetch = globalThis.fetch
  const methods: Record<string, CapturedCall[]> = {}

  try {
    for (const methodName of methodNames) {
      const captured: CapturedCall[] = []
      globalThis.fetch = (async (
        input: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        const rawUrl =
          typeof input === "string"
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url
        const method = (init?.method ?? "GET").toUpperCase()
        const path = rawUrl.startsWith(BASE_URL)
          ? rawUrl.slice(BASE_URL.length)
          : rawUrl
        captured.push({ method, path })

        if (rawUrl === RAW_DOWNLOAD_URL) {
          return new Response("Subject: Hello\r\n\r\nHi", {
            status: 200,
            headers: { "content-type": "message/rfc822" },
          })
        }

        if (path === "/emails/receiving/id") {
          return new Response(
            JSON.stringify({
              object: "email",
              id: "id",
              subject: "Hello",
              raw: { download_url: RAW_DOWNLOAD_URL },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          )
        }

        return new Response(JSON.stringify({ id: "id", object: "list", data: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      }) as typeof fetch

      await probes[methodName]!()
      methods[methodName] = captured
    }
  } finally {
    globalThis.fetch = originalFetch
  }

  return { resources, methods }
}

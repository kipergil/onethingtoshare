/**
 * Directus flows for One Thing to Share. Rules and permissions live in the Express
 * layer; flows only do what Directus is better placed to do, such as sending email
 * through the instance's own mail settings. flows:apply creates them by name, keeps
 * their top-level settings in sync and updates each operation's settings by key.
 */
export interface OperationDef {
  key: string;
  name: string;
  type: string;
  options: Record<string, unknown>;
}

export interface FlowDef {
  name: string;
  icon: string;
  description: string;
  trigger: "event" | "schedule" | "webhook" | "manual" | "operation";
  options: Record<string, unknown>;
  /** Run in order, each on the previous one's success. */
  operations: OperationDef[];
}

export const FLOW_PREFIX = "[One Thing to Share]";

const APP_URL = (process.env.APP_URL || "https://onethingtoshare.vercel.app").replace(/\/$/, "");

/** Field names as members see them in the email. */
const FIELD_LABELS: Record<string, string> = {
  kind: "Type",
  title: "Title",
  creator: "By",
  note: "Why",
  link_url: "Link",
  image_url: "Cover",
  categories: "Tags",
};

export const FLOWS: FlowDef[] = [
  {
    name: "Notify admins of a suggested change",
    icon: "mark_email_unread",
    description: "Emails every admin (role admin, or is_admin) who has an email address when a member suggests a change to someone's item, or asks for it to be removed.",
    trigger: "event",
    options: { type: "action", scope: ["items.create"], collections: ["otts_change_requests"] },
    operations: [
      {
        key: "admins",
        name: "Admins with an email",
        type: "item-read",
        options: {
          collection: "otts_members",
          permissions: "$full",
          query: {
            fields: ["email"],
            limit: 50,
            filter: { _and: [{ _or: [{ role: { _eq: "admin" } }, { is_admin: { _eq: true } }] }, { email: { _nnull: true } }, { email: { _nempty: true } }] },
          },
        },
      },
      {
        key: "pick",
        name: "The item",
        type: "item-read",
        options: { collection: "otts_picks", key: "{{$trigger.payload.pick}}", permissions: "$full", query: { fields: ["title", "kind"] } },
      },
      {
        key: "suggester",
        name: "Who suggested it",
        type: "item-read",
        options: { collection: "otts_members", key: "{{$trigger.payload.member}}", permissions: "$full", query: { fields: ["username"] } },
      },
      {
        key: "mail",
        name: "Recipients and summary",
        type: "exec",
        options: {
          code: [
            "module.exports = async function (data) {",
            "  const rows = Array.isArray(data.admins) ? data.admins : data.admins ? [data.admins] : [];",
            "  const to = [...new Set(rows.map((r) => (r && r.email ? String(r.email).trim() : '')).filter(Boolean))];",
            `  const labels = ${JSON.stringify(FIELD_LABELS)};`,
            "  const changes = (data.$trigger && data.$trigger.payload && data.$trigger.payload.changes) || {};",
            "  const fields = Object.keys(changes).map((f) => labels[f] || f).join(', ');",
            "  const message = String((data.$trigger && data.$trigger.payload && data.$trigger.payload.message) || '').trim();",
            "  const removal = data.$trigger && data.$trigger.payload && data.$trigger.payload.type === 'removal';",
            "  return {",
            "    to,",
            "    count: to.length,",
            "    subject: removal ? 'Removal request' : 'Suggested change',",
            "    action: removal ? 'asked for this item to be removed:' : 'suggested a change to',",
            "    detail: removal ? 'Approving it deletes the item.' : 'Changed: ' + (fields || 'details'),",
            "    message: message ? '> ' + message.replace(/\\n+/g, ' ') : '',",
            "  };",
            "};",
          ].join("\n"),
        },
      },
      {
        key: "has_admins",
        name: "Anyone to tell?",
        type: "condition",
        options: { filter: { mail: { count: { _gt: 0 } } } },
      },
      {
        key: "send",
        name: "Email the admins",
        type: "mail",
        options: {
          to: "{{mail.to}}",
          type: "markdown",
          subject: "{{mail.subject}}: {{pick.title}}",
          body: [
            "**@{{suggester.username}}** {{mail.action}} **{{pick.title}}** on One Thing to Share.",
            "",
            "{{mail.detail}}",
            "",
            "{{mail.message}}",
            "",
            `[Review it](${APP_URL}/review?pick={{$trigger.payload.pick}})`,
            "",
            "You get this email because you're an admin. Editors and the item's owner can also approve it.",
          ].join("\n"),
        },
      },
    ],
  },
];

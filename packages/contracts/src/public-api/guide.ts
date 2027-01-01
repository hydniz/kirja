import type { DocText } from './endpoints';

/** One part of the guide that stands before the reference. */
export interface GuideSection {
  id: string;
  title: DocText;
  blocks: GuideBlock[];
}
export type GuideBlock =
  | { kind: 'text'; text: DocText }
  | { kind: 'list' | 'steps'; items: DocText[] }
  /** `{base}` stands for the address of the server. */
  | { kind: 'code'; language: 'bash' | 'json' | 'python' | 'js' | 'yaml'; code: string }
  | { kind: 'table'; head: DocText[]; rows: (DocText | string)[][] }
  /** Filled in from the lists of permissions and units. */
  | { kind: 'permissions' | 'units' };

export const REQUESTS_PER_MINUTE = 120;

const text = (en: string, de: string): GuideBlock => ({ kind: 'text', text: { en, de } });
const code = (
  language: Extract<GuideBlock, { kind: 'code' }>['language'],
  lines: string,
): GuideBlock => ({ kind: 'code', language, code: lines.trim() });

export const guideIntro: DocText = {
  en: 'With the API other programs read what is in Kirja: a display in the kitchen shows the plan, a smart home knows the shopping list, a script keeps a copy of the recipes. So far the API only reads, it cannot change anything.',
  de: 'Über die API lesen andere Programme, was in Kirja steht: Ein Display in der Küche zeigt den Essensplan, das Smart Home kennt die Einkaufsliste, ein Skript hebt eine Kopie der Rezepte auf. Bisher kann die API nur lesen und nichts ändern.',
};

export const guide: GuideSection[] = [
  {
    id: 'start',
    title: { en: 'First call', de: 'Erster Aufruf' },
    blocks: [
      {
        kind: 'steps',
        items: [
          {
            en: 'Open Settings, API keys in Kirja and create a key. Choose what it may read.',
            de: 'Öffne in Kirja Einstellungen, API-Schlüssel und leg einen Schlüssel an. Wähl aus, was er lesen darf.',
          },
          {
            en: 'Copy the key. Kirja shows it only this once.',
            de: 'Kopier den Schlüssel. Kirja zeigt ihn nur dieses eine Mal.',
          },
          {
            en: 'Send it with every request in the `Authorization` header:',
            de: 'Schick ihn bei jeder Anfrage im Header `Authorization` mit:',
          },
        ],
      },
      code('bash', 'curl -H "Authorization: Bearer $KIRJA_KEY" {base}/api/v1/key'),
      text(
        'The answer says what the key may read. `$KIRJA_KEY` stands for the key, it starts with `kirja_`.',
        'Die Antwort sagt, was der Schlüssel lesen darf. `$KIRJA_KEY` steht für den Schlüssel, er beginnt mit `kirja_`.',
      ),
    ],
  },
  {
    id: 'keys',
    title: { en: 'Keys', de: 'Schlüssel' },
    blocks: [
      text(
        'A key belongs to the person who created it and never reads more than this person sees in the app. Give every program a key of its own, with only what it needs. This can be set and changed later:',
        'Ein Schlüssel gehört der Person, die ihn angelegt hat, und liest nie mehr, als diese Person in der App sieht. Gib jedem Programm einen eigenen Schlüssel, mit nur dem, was es braucht. Das lässt sich einstellen und später ändern:',
      ),
      {
        kind: 'table',
        head: [
          { en: 'Setting', de: 'Einstellung' },
          { en: 'What it does', de: 'Was sie bewirkt' },
        ],
        rows: [
          [
            { en: 'Access', de: 'Zugriff' },
            {
              en: 'Which kinds of data the key reads, see Permissions.',
              de: 'Welche Arten von Daten der Schlüssel liest, siehe Rechte.',
            },
          ],
          [
            { en: 'Households', de: 'Haushalte' },
            {
              en: 'All, also those joined later, or only chosen ones. Applies to plan, shopping, pantry, ingredients, people and the libraries of the household.',
              de: 'Alle, auch später dazukommende, oder nur ausgewählte. Gilt für Plan, Einkauf, Vorrat, Zutaten, Personen und die Bibliotheken des Haushalts.',
            },
          ],
          [
            { en: 'Libraries', de: 'Bibliotheken' },
            {
              en: 'All, including private ones and the collection of the server, or only chosen ones. Applies to recipes, their photos and the cook log. Chosen libraries count even when their household was not chosen.',
              de: 'Alle, auch private und die Sammlung des Servers, oder nur ausgewählte. Gilt für Rezepte, ihre Fotos und den Kochverlauf. Ausgewählte Bibliotheken zählen auch, wenn ihr Haushalt nicht ausgewählt ist.',
            },
          ],
          [
            { en: 'Expires', de: 'Läuft ab' },
            {
              en: 'A day after which the key stops working, or never.',
              de: 'Ein Tag, nach dem der Schlüssel nicht mehr gilt, oder nie.',
            },
          ],
          [
            { en: 'Allowed IP addresses', de: 'Erlaubte IP-Adressen' },
            {
              en: 'IP addresses or ranges such as `192.168.1.0/24` that may use the key. Behind a reverse proxy this needs `TRUST_PROXY=true` on the server, otherwise every request seems to come from the proxy.',
              de: 'IP-Adressen oder Bereiche wie `192.168.1.0/24`, die den Schlüssel benutzen dürfen. Hinter einem Reverse Proxy braucht der Server dafür `TRUST_PROXY=true`, sonst scheint jede Anfrage vom Proxy zu kommen.',
            },
          ],
        ],
      },
      text(
        'A key can be paused, replaced and deleted. Replacing keeps all settings and gives it a new secret, the old one stops working at once. The list shows when each key was last used.',
        'Einen Schlüssel kannst du anhalten, ersetzen und löschen. Beim Ersetzen bleiben alle Einstellungen, nur das Geheimnis ist neu, das alte gilt sofort nicht mehr. Die Liste zeigt, wann jeder Schlüssel zuletzt benutzt wurde.',
      ),
      text(
        'Access ends by itself when the person leaves a household, is blocked or deletes the account. A new password does not end keys, delete them yourself if you no longer trust one.',
        'Der Zugriff endet von selbst, wenn die Person einen Haushalt verlässt, gesperrt wird oder ihr Konto löscht. Ein neues Passwort beendet Schlüssel nicht, lösch sie selbst, wenn du einem nicht mehr traust.',
      ),
      text(
        'Treat a key like a password: keep it out of source code, chats and web pages. Kirja itself stores only a fingerprint and cannot show it again.',
        'Behandle einen Schlüssel wie ein Passwort: Er gehört nicht in Quelltext, Chats oder Webseiten. Kirja selbst speichert nur einen Fingerabdruck und kann ihn nicht noch einmal zeigen.',
      ),
    ],
  },
  {
    id: 'permissions',
    title: { en: 'Permissions', de: 'Rechte' },
    blocks: [
      text(
        'Every address needs at most one permission. Without it the answer is `403` and names the missing one. Later there may be permissions to write. Keys from today never get them by themselves.',
        'Jede Adresse braucht höchstens ein Recht. Fehlt es, ist die Antwort `403` und nennt das fehlende. Später kommen vielleicht Rechte zum Schreiben dazu. Heutige Schlüssel bekommen sie nie von selbst.',
      ),
      { kind: 'permissions' },
    ],
  },
  {
    id: 'answers',
    title: { en: 'Answers', de: 'Antworten' },
    blocks: [
      text(
        'All answers except photos are JSON in UTF-8. What was asked for is in `data`.',
        'Alle Antworten außer Fotos sind JSON in UTF-8. Das Gefragte steht in `data`.',
      ),
      {
        kind: 'list',
        items: [
          {
            en: 'Ids are UUIDs and never change.',
            de: 'Kennungen sind UUIDs und ändern sich nie.',
          },
          {
            en: 'Moments are ISO 8601 in UTC, such as `2027-01-04T17:30:00.000Z`. Days are `2027-01-04`.',
            de: 'Zeitpunkte sind ISO 8601 in UTC, etwa `2027-01-04T17:30:00.000Z`. Tage sind `2027-01-04`.',
          },
          {
            en: 'Every field is always there. When something is unknown it is `null`.',
            de: 'Jedes Feld ist immer da. Ist etwas unbekannt, steht dort `null`.',
          },
          {
            en: 'Amounts are plain numbers in the unit next to them, as the author wrote them.',
            de: 'Mengen sind einfache Zahlen in der Einheit daneben, so wie der Autor sie angegeben hat.',
          },
          {
            en: 'New fields and new values can be added at any time. Programs should ignore what they do not know.',
            de: 'Neue Felder und neue Werte können jederzeit dazukommen. Programme sollten übergehen, was sie nicht kennen.',
          },
        ],
      },
    ],
  },
  {
    id: 'units',
    title: { en: 'Units', de: 'Einheiten' },
    blocks: [
      text(
        'Units are short codes that are the same in every language. Without a unit, `null`, things are simply counted.',
        'Einheiten sind kurze Kürzel, die in jeder Sprache gleich sind. Ohne Einheit, also bei `null`, wird einfach gezählt.',
      ),
      { kind: 'units' },
    ],
  },
  {
    id: 'pages',
    title: { en: 'Long lists', de: 'Lange Listen' },
    blocks: [
      text(
        'Lists have `nextCursor` next to `data`. When it is not `null` there is more: repeat the request with the same filters and `cursor` set to that value. Lists without `limit` always come whole.',
        'Listen haben neben `data` ein `nextCursor`. Ist es nicht `null`, geht es weiter: Wiederhol die Anfrage mit denselben Filtern und diesem Wert als `cursor`. Listen ohne `limit` kommen immer vollständig.',
      ),
      code(
        'python',
        `
import os, requests

session = requests.Session()
session.headers["Authorization"] = f"Bearer {os.environ['KIRJA_KEY']}"

recipes, cursor = [], None
while True:
    answer = session.get(
        "{base}/api/v1/recipes", params={"limit": 200, "cursor": cursor}
    )
    answer.raise_for_status()
    page = answer.json()
    recipes += page["data"]
    cursor = page["nextCursor"]
    if cursor is None:
        break

print(len(recipes))`,
      ),
    ],
  },
  {
    id: 'errors',
    title: { en: 'Errors', de: 'Fehler' },
    blocks: [
      text(
        'Errors have a fitting status and a body with `code`, `message` and sometimes `details`. Programs should look at `code`, the text of `message` can change.',
        'Fehler haben einen passenden Status und eine Antwort mit `code`, `message` und manchmal `details`. Programme sollten auf `code` achten, der Text in `message` kann sich ändern.',
      ),
      code(
        'json',
        `
{
  "code": "forbidden",
  "message": "The key may not do this, it lacks pantry:read",
  "details": { "permission": "pantry:read" }
}`,
      ),
      {
        kind: 'table',
        head: [
          { en: 'Status', de: 'Status' },
          { en: 'code', de: 'code' },
          { en: 'Meaning', de: 'Bedeutung' },
        ],
        rows: [
          [
            '401',
            '`unauthorized`',
            {
              en: 'The key is missing, wrong, paused, replaced or has ended.',
              de: 'Der Schlüssel fehlt, ist falsch, angehalten, ersetzt oder abgelaufen.',
            },
          ],
          [
            '403',
            '`forbidden`',
            {
              en: 'The key lacks the permission in `details.permission`, or the request comes from an address it is not meant for.',
              de: 'Dem Schlüssel fehlt das Recht in `details.permission`, oder die Anfrage kommt von einer Adresse, für die er nicht gilt.',
            },
          ],
          [
            '404',
            '`not_found`',
            {
              en: 'It does not exist, or the key may not see it.',
              de: 'Das gibt es nicht, oder der Schlüssel darf es nicht sehen.',
            },
          ],
          [
            '422',
            '`validation_failed`',
            {
              en: 'A parameter is unknown or has a wrong value, `details.fields` names it.',
              de: 'Ein Parameter ist unbekannt oder hat einen falschen Wert, `details.fields` nennt ihn.',
            },
          ],
          [
            '429',
            '`rate_limited`',
            {
              en: 'Too many requests. Wait as many seconds as the `Retry-After` header says.',
              de: 'Zu viele Anfragen. Warte so viele Sekunden, wie der Header `Retry-After` sagt.',
            },
          ],
          [
            '500',
            '`internal`',
            {
              en: 'Something went wrong in Kirja.',
              de: 'In Kirja ist etwas schiefgegangen.',
            },
          ],
        ],
      },
    ],
  },
  {
    id: 'limits',
    title: { en: 'Limits', de: 'Grenzen' },
    blocks: [
      text(
        `A key may make ${REQUESTS_PER_MINUTE} requests a minute, photos included. Addresses that keep sending wrong keys have to wait.`,
        `Ein Schlüssel darf ${REQUESTS_PER_MINUTE} Anfragen in der Minute stellen, Fotos eingeschlossen. Wer immer wieder falsche Schlüssel schickt, muss warten.`,
      ),
      text(
        'The API is for programs, not for scripts inside web pages: browsers are not allowed to call it from other sites, because every visitor could read the key. Let your own server ask instead.',
        'Die API ist für Programme gedacht, nicht für Skripte in Webseiten: Browser dürfen sie von anderen Seiten aus nicht aufrufen, weil sonst jeder Besucher den Schlüssel lesen könnte. Lass stattdessen deinen eigenen Server fragen.',
      ),
      text(
        'Things in the trash are never returned. The trash, timers, AI and the administration of the server are not part of the API.',
        'Was im Papierkorb liegt, kommt nie zurück. Papierkorb, Timer, KI und die Verwaltung des Servers gehören nicht zur API.',
      ),
    ],
  },
  {
    id: 'examples',
    title: { en: 'Examples', de: 'Beispiele' },
    blocks: [
      text('What is for dinner this week, with `jq`:', 'Was es diese Woche abends gibt, mit `jq`:'),
      code(
        'bash',
        `
curl -s -H "Authorization: Bearer $KIRJA_KEY" {base}/api/v1/meal-plan |
  jq -r '.data[] | select(.meal == "dinner") | "\\(.date) \\(.recipeTitle)"'`,
      ),
      text(
        'The number of things to buy as a sensor in Home Assistant:',
        'Wie viel noch einzukaufen ist, als Sensor in Home Assistant:',
      ),
      code(
        'yaml',
        `
rest:
  - resource: {base}/api/v1/shopping-lists/main?items=open
    headers:
      Authorization: !secret kirja_authorization
    scan_interval: 300
    sensor:
      - name: Shopping list
        value_template: "{{ value_json.data.openItems }}"
        json_attributes_path: $.data
        json_attributes:
          - items`,
      ),
      text(
        'In `secrets.yaml` the value of `kirja_authorization` is `Bearer`, a space and the key.',
        'In `secrets.yaml` steht bei `kirja_authorization` das Wort `Bearer`, ein Leerzeichen und der Schlüssel.',
      ),
      text('A recipe for six people in Node.js:', 'Ein Rezept für sechs Personen in Node.js:'),
      code(
        'js',
        `
const answer = await fetch(\`{base}/api/v1/recipes/\${id}?servings=6\`, {
  headers: { Authorization: \`Bearer \${process.env.KIRJA_KEY}\` },
});
if (!answer.ok) throw new Error((await answer.json()).message);
const { data: recipe } = await answer.json();
for (const group of recipe.ingredientGroups) {
  for (const { quantity, unit, name } of group.ingredients) {
    console.log(quantity ?? "", unit ?? "", name);
  }
}`,
      ),
    ],
  },
  {
    id: 'openapi',
    title: { en: 'OpenAPI and versions', de: 'OpenAPI und Versionen' },
    blocks: [
      text(
        'A description for tools such as Postman, Insomnia or code generators is at `{base}/api/v1/openapi.json`. It needs no key.',
        'Eine Beschreibung für Werkzeuge wie Postman, Insomnia oder Codegeneratoren liegt unter `{base}/api/v1/openapi.json`. Dafür braucht es keinen Schlüssel.',
      ),
      text(
        'The `v1` in the addresses stays as long as programs keep working. Fields are added, but not renamed or removed. Should that ever be necessary, it becomes `v2`. The other addresses under `/api` belong to the app and can change with every update.',
        'Das `v1` in den Adressen bleibt, solange Programme weiter funktionieren. Felder kommen dazu, werden aber nicht umbenannt oder entfernt. Sollte das einmal nötig sein, wird daraus `v2`. Die übrigen Adressen unter `/api` gehören zur App und können sich mit jedem Update ändern.',
      ),
    ],
  },
];

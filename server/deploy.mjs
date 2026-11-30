// Creates the D1 database if needed, applies the schema, deploys the Worker, and reports its URL.
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const config = "server/wrangler.deploy.json";
function wrangler(args, { input, quiet = false } = {}) {
  const result = spawnSync("npx", ["wrangler", ...args], {
    encoding: "utf8",
    input,
    stdio: ["pipe", "pipe", "inherit"],
    env: process.env,
  });
  if (!quiet || result.status !== 0) process.stdout.write(result.stdout || "");
  if (result.status !== 0) process.exit(result.status || 1);
  return result.stdout;
}
// Quiet because the repository logs are public and the list names every database in the account.
const databases = () => {
  const output = wrangler(["d1", "list", "--json"], { quiet: true });
  return JSON.parse(output.slice(output.indexOf("[")));
};

const settings = JSON.parse(readFileSync("server/wrangler.jsonc", "utf8"));
let database = databases().find((item) => item.name === "ain-class");
if (!database) {
  wrangler(["d1", "create", "ain-class"]);
  database = databases().find((item) => item.name === "ain-class");
}
if (!database) throw Error("Could not create the D1 database");
settings.d1_databases[0].database_id = database.uuid;
if (process.env.CLOUDFLARE_ACCOUNT_ID) settings.account_id = process.env.CLOUDFLARE_ACCOUNT_ID;
writeFileSync(config, JSON.stringify(settings, null, 2));

wrangler(["d1", "migrations", "apply", "ain-class", "--remote", "--config", config]);
const output = wrangler(["deploy", "--config", config]);
const url = output.match(/https:\/\/ain-class-api\.[a-z0-9-]+\.workers\.dev/)?.[0];
if (!url) throw Error("Could not find the Worker URL in the deploy output");

const key = process.env.ADMIN_KEY ?? "";
if (key.length >= 12) wrangler(["secret", "put", "ADMIN_KEY", "--config", config], { input: key });
else console.log("::warning::ADMIN_KEY is missing or shorter than 12 characters; supervisor review stays disabled.");

let healthy = false;
for (let attempt = 0; attempt < 6 && !healthy; attempt++) {
  try {
    const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(10000) });
    healthy = response.ok && (await response.json()).ok === true;
  } catch {}
  if (!healthy) await new Promise((resolve) => setTimeout(resolve, 5000));
}
if (!healthy) throw Error("The deployed Worker did not pass its health check");
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `api_url=${url}\n`);
